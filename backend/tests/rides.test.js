// Needs the test database:  npm run db:migrate:test
process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, Device, Ride, Incident, DeviceReading } = require('../src/models');
const { signToken } = require('../src/utils/token');
const { ingestReading } = require('../src/services/readingService');

const stamp = Date.now();
let n = 0;
const created = [];
const deviceUids = [];

async function makeUser(label) {
  n += 1;
  const u = await User.create({
    name: `${label} Rider`,
    email: `${label.toLowerCase()}_r${stamp}_${n}@saferide.test`,
    phone: `+9473${String(stamp).slice(-5)}${String(n).padStart(2, '0')}`,
    passwordHash: 'x',
  });
  created.push(u.id);
  return { user: u, auth: { Authorization: `Bearer ${signToken(u)}` } };
}
const call = (method, url, auth, body) => request(app)[method](url).set(auth).send(body);

let rider; let other; let device; let rideId;

beforeAll(async () => {
  rider = await makeUser('Rider');
  other = await makeUser('Other');
  const uid = `SR-RIDE-${stamp}`;
  deviceUids.push(uid);
  device = await Device.create({ deviceUid: uid, userId: rider.user.id, pairedAt: new Date() });
});

afterAll(async () => {
  await DeviceReading.destroy({ where: { deviceUid: deviceUids } });
  await Device.destroy({ where: { deviceUid: deviceUids } });
  await User.destroy({ where: { id: created } });
  await sequelize.close();
});

describe('rides', () => {
  it('requires login', async () => {
    expect((await request(app).get('/api/rides')).status).toBe(401);
    expect((await request(app).post('/api/rides/start')).status).toBe(401);
  });

  it('starts a ride and links the rider\u2019s paired helmet automatically', async () => {
    const res = await call('post', '/api/rides/start', rider.auth, { startLat: 6.9271, startLng: 79.8612, startLabel: 'Home' });
    expect(res.status).toBe(201);
    expect(res.body.resumed).toBe(false);
    expect(res.body.ride).toMatchObject({ status: 'ACTIVE', deviceId: device.id, startLabel: 'Home', hasGps: false });
    rideId = res.body.ride.id;
  });

  it('starting again resumes the same ride instead of failing', async () => {
    const res = await call('post', '/api/rides/start', rider.auth, {});
    expect(res.status).toBe(200);
    expect(res.body.resumed).toBe(true);
    expect(res.body.ride.id).toBe(rideId);
    expect(await Ride.count({ where: { userId: rider.user.id } })).toBe(1);
  });

  it('shows the active ride', async () => {
    const res = await call('get', '/api/rides/active', rider.auth);
    expect(res.body.ride.id).toBe(rideId);
    expect((await call('get', '/api/rides/active', other.auth)).body.ride).toBeNull();
  });

  it('an accident during the ride is linked to it', async () => {
    const { incident } = await ingestReading({
      deviceUid: device.deviceUid, data: { Latitude: 6.93, Longitude: 79.86, Status: 'ACCIDENT DETECTED' },
    });
    expect(incident.rideId).toBe(rideId);
    await Incident.update({ status: 'RESOLVED' }, { where: { id: incident.id } });
  });

  it('nobody else can end your ride', async () => {
    expect((await call('post', `/api/rides/${rideId}/end`, other.auth, {})).status).toBe(404);
  });

  it('validates what the app sends when ending', async () => {
    expect((await call('post', `/api/rides/${rideId}/end`, rider.auth, { distanceKm: -3 })).status).toBe(400);
    expect((await call('post', `/api/rides/${rideId}/end`, rider.auth, { endLat: 999 })).status).toBe(400);
    expect((await call('post', `/api/rides/${rideId}/end`, rider.auth, { distanceKm: '12' })).status).toBe(400);
    expect((await call('post', '/api/rides/abc/end', rider.auth, {})).status).toBe(400);
  });

  it('ends a ride with distance and end point; distance is a number, not text', async () => {
    await Ride.update({ startedAt: new Date(Date.now() - 125 * 1000), startLat: 6.9271, startLng: 79.8612 }, { where: { id: rideId } });
    const res = await call('post', `/api/rides/${rideId}/end`, rider.auth, {
      distanceKm: 14.2, endLat: 6.9, endLng: 79.9, endLabel: 'University Campus',
    });
    expect(res.status).toBe(200);
    expect(res.body.ride.status).toBe('COMPLETED');
    expect(res.body.ride.distanceKm).toBe(14.2);
    expect(typeof res.body.ride.distanceKm).toBe('number');
    expect(res.body.ride.durationS).toBeGreaterThanOrEqual(125);
    expect(res.body.ride).toMatchObject({ endLabel: 'University Campus', hasGps: true });
  });

  it('cannot end the same ride twice', async () => {
    expect((await call('post', `/api/rides/${rideId}/end`, rider.auth, {})).status).toBe(404);
  });

  it('a ride ended without extras has no distance and no GPS', async () => {
    const started = await call('post', '/api/rides/start', rider.auth, {});
    expect(started.status).toBe(201); // the previous ride is finished, so this is a new one
    const ended = await call('post', `/api/rides/${started.body.ride.id}/end`, rider.auth, {});
    expect(ended.body.ride).toMatchObject({ distanceKm: null, hasGps: false, status: 'COMPLETED' });
  });

  it('lists history newest first, only your own', async () => {
    const res = await call('get', '/api/rides', rider.auth);
    expect(res.body.count).toBe(2);
    expect(new Date(res.body.rides[0].startedAt) >= new Date(res.body.rides[1].startedAt)).toBe(true);
    expect(res.body.rides.every((r) => r.distanceKm === null || typeof r.distanceKm === 'number')).toBe(true);
    expect((await call('get', '/api/rides', other.auth)).body.count).toBe(0);
  });

  it('reports elapsed seconds for the active ride using the server clock', async () => {
    const started = await call('post', '/api/rides/start', rider.auth, {});
    expect(started.body.ride.elapsedS).toBeGreaterThanOrEqual(0);
    await Ride.update({ startedAt: new Date(Date.now() - 300 * 1000) }, { where: { id: started.body.ride.id } });
    const resumed = await call('post', '/api/rides/start', rider.auth, {});
    expect(resumed.body.resumed).toBe(true);
    expect(resumed.body.ride.elapsedS).toBeGreaterThanOrEqual(300);
    expect(resumed.body.ride.elapsedS).toBeLessThan(310);

    // the start point can arrive when the ride ends (first GPS fix comes after the ride began)
    const ended = await call('post', `/api/rides/${started.body.ride.id}/end`, rider.auth, {
      startLat: 6.9, startLng: 79.8, startLabel: 'Fort', endLat: 6.95, endLng: 79.9, endLabel: 'Kollupitiya', distanceKm: 5.5,
    });
    expect(ended.body.ride).toMatchObject({ startLabel: 'Fort', endLabel: 'Kollupitiya', hasGps: true, elapsedS: null });
  });

  it('does not overwrite a start point that was already recorded', async () => {
    const started = await call('post', '/api/rides/start', rider.auth, { startLat: 1, startLng: 2, startLabel: 'Original' });
    const ended = await call('post', `/api/rides/${started.body.ride.id}/end`, rider.auth, { startLat: 5, startLng: 6, startLabel: 'Late' });
    expect(ended.body.ride).toMatchObject({ startLat: 1, startLng: 2, startLabel: 'Original' });
  });

  it('closes an abandoned ride (older than 12 hours) and starts a fresh one', async () => {
    const stale = await call('post', '/api/rides/start', rider.auth, {});
    await Ride.update({ startedAt: new Date(Date.now() - 13 * 3600 * 1000) }, { where: { id: stale.body.ride.id } });
    const fresh = await call('post', '/api/rides/start', rider.auth, {});
    expect(fresh.status).toBe(201);
    expect(fresh.body.resumed).toBe(false);
    expect(fresh.body.ride.id).not.toBe(stale.body.ride.id);
    const old = await Ride.findByPk(stale.body.ride.id);
    expect(old.status).toBe('COMPLETED');
    expect(old.durationS).toBe(0);
    await call('post', `/api/rides/${fresh.body.ride.id}/end`, rider.auth, {});
  });
});
