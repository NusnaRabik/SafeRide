// Needs the test database:  npm run db:migrate:test
process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, Device, EmergencyContact, DeviceReading } = require('../src/models');
const { signToken } = require('../src/utils/token');
const { ingestReading } = require('../src/services/readingService');

const stamp = Date.now();
let n = 0;
const created = [];
const deviceUids = [];

async function makeUser(label) {
  n += 1;
  const u = await User.create({
    name: `${label} Person`,
    email: `${label.toLowerCase()}_l${stamp}_${n}@saferide.test`,
    phone: `+9474${String(stamp).slice(-5)}${String(n).padStart(2, '0')}`,
    passwordHash: 'x',
  });
  created.push(u.id);
  return { user: u, auth: { Authorization: `Bearer ${signToken(u)}` } };
}
const call = (method, url, auth, body) => request(app)[method](url).set(auth).send(body);

let rider; let contact; let stranger; let device; let incidentId;

beforeAll(async () => {
  rider = await makeUser('Kasun');
  contact = await makeUser('Mom');
  stranger = await makeUser('Stranger');
  const uid = `SR-LIST-${stamp}`;
  deviceUids.push(uid);
  device = await Device.create({ deviceUid: uid, userId: rider.user.id, pairedAt: new Date() });
  await EmergencyContact.create({ userId: rider.user.id, name: 'Mom', phone: contact.user.phone, linkedUserId: contact.user.id });
});

afterAll(async () => {
  await DeviceReading.destroy({ where: { deviceUid: deviceUids } });
  await Device.destroy({ where: { deviceUid: deviceUids } });
  await User.destroy({ where: { id: created } });
  await sequelize.close();
});

describe('incident list', () => {
  it('the rider sees their own incident with their name and role RIDER', async () => {
    const { incident } = await ingestReading({ deviceUid: device.deviceUid, data: { Latitude: 7.1, Longitude: 80.1, Status: 'ACCIDENT DETECTED' } });
    incidentId = incident.id;
    const res = await call('get', '/api/incidents', rider.auth);
    expect(res.status).toBe(200);
    expect(res.body.incidents).toHaveLength(1);
    expect(res.body.incidents[0]).toMatchObject({ id: incidentId, riderName: 'Kasun Person', role: 'RIDER', status: 'AWAITING_RIDER' });
    expect(res.body.incidents[0].rider).toBeUndefined();
  });

  it('an emergency contact sees nothing until the alert is actually sent', async () => {
    expect((await call('get', '/api/incidents', contact.auth)).body.count).toBe(0);
  });

  it('once alerted, the contact sees it with the rider\u2019s name and role CONTACT', async () => {
    await call('post', `/api/incidents/${incidentId}/escalate`, rider.auth, {});
    const res = await call('get', '/api/incidents', contact.auth);
    expect(res.body.count).toBe(1);
    expect(res.body.incidents[0]).toMatchObject({ id: incidentId, riderName: 'Kasun Person', role: 'CONTACT', status: 'NOTIFIED' });
  });

  it('the rider still sees it once, not twice', async () => {
    expect((await call('get', '/api/incidents', rider.auth)).body.count).toBe(1);
  });

  it('a stranger sees nothing', async () => {
    expect((await call('get', '/api/incidents', stranger.auth)).body.count).toBe(0);
  });

  it('lists newest first: a later helmet SOS also reaches the contact', async () => {
    await call('post', `/api/incidents/${incidentId}/resolve`, rider.auth);
    const sos = await ingestReading({ deviceUid: device.deviceUid, data: { type: 'SOS', lat: 7, lng: 80 } });
    expect(sos.incident.status).toBe('NOTIFIED'); // helmet SOS skips the countdown

    const forContact = await call('get', '/api/incidents', contact.auth);
    expect(forContact.body.incidents.map((i) => [i.id, i.role])).toEqual([
      [sos.incident.id, 'CONTACT'], // newest first
      [incidentId, 'CONTACT'],
    ]);

    const forRider = await call('get', '/api/incidents', rider.auth);
    expect(forRider.body.incidents.map((i) => i.id)).toEqual([sos.incident.id, incidentId]);
    expect(forRider.body.incidents.every((i) => i.role === 'RIDER')).toBe(true);
  });
});

describe('pending alert (what the phone polls)', () => {
  const { Incident } = require('../src/models');
  let p; let pd;
  beforeAll(async () => {
    p = await makeUser('Pending');
    const uid = `SR-PEND-${stamp}`;
    deviceUids.push(uid);
    pd = await Device.create({ deviceUid: uid, userId: p.user.id, pairedAt: new Date() });
  });

  it('is null when nothing is waiting', async () => {
    expect((await call('get', '/api/incidents/pending', p.auth)).body.incident).toBeNull();
  });

  it('requires login', async () => {
    expect((await request(app).get('/api/incidents/pending')).status).toBe(401);
  });

  it('returns the waiting alert with the seconds left', async () => {
    const { incident } = await ingestReading({ deviceUid: pd.deviceUid, data: { Latitude: 7.1, Longitude: 80.1, Status: 'ACCIDENT DETECTED' } });
    const res = await call('get', '/api/incidents/pending', p.auth);
    expect(res.body.incident).toMatchObject({ id: incident.id, status: 'AWAITING_RIDER' });
    expect(res.body.incident.secondsRemaining).toBeGreaterThan(0);
    expect(res.body.incident.secondsRemaining).toBeLessThanOrEqual(20);
  });

  it('only the rider sees it', async () => {
    expect((await call('get', '/api/incidents/pending', stranger.auth)).body.incident).toBeNull();
    expect((await call('get', '/api/incidents/pending', contact.auth)).body.incident).toBeNull();
  });

  it('is null once the window is over (the server timer takes it from there)', async () => {
    await Incident.update({ detectedAt: new Date(Date.now() - 60000) }, { where: { userId: p.user.id, status: 'AWAITING_RIDER' } });
    expect((await call('get', '/api/incidents/pending', p.auth)).body.incident).toBeNull();
  });

  it('is null after the rider answers', async () => {
    await Incident.update({ status: 'RESOLVED' }, { where: { userId: p.user.id } });
    const { incident } = await ingestReading({ deviceUid: pd.deviceUid, data: { Latitude: 7.2, Longitude: 80.2, Status: 'ACCIDENT DETECTED' } });
    expect((await call('get', '/api/incidents/pending', p.auth)).body.incident.id).toBe(incident.id);
    await call('post', `/api/incidents/${incident.id}/cancel`, p.auth);
    expect((await call('get', '/api/incidents/pending', p.auth)).body.incident).toBeNull();
  });
});

describe('alerts received as a contact (what a contact\u2019s phone polls)', () => {
  let r; let c; let other; let rd; let incidentId;
  beforeAll(async () => {
    r = await makeUser('Rec_Rider');
    c = await makeUser('Rec_Contact');
    other = await makeUser('Rec_Other');
    const uid = `SR-RECV-${stamp}`;
    deviceUids.push(uid);
    rd = await Device.create({ deviceUid: uid, userId: r.user.id, pairedAt: new Date() });
    await EmergencyContact.create({ userId: r.user.id, name: 'Contact', phone: c.user.phone, linkedUserId: c.user.id });
  });

  it('requires login', async () => {
    expect((await request(app).get('/api/incidents/received')).status).toBe(401);
  });

  it('is empty while the rider has not been alerted (still counting down)', async () => {
    const { incident } = await ingestReading({ deviceUid: rd.deviceUid, data: { Latitude: 7.1, Longitude: 80.1, Status: 'ACCIDENT DETECTED' } });
    incidentId = incident.id;
    expect((await call('get', '/api/incidents/received', c.auth)).body.incidents).toEqual([]);
  });

  it('shows the alert to the contact once it has been sent, with the rider\u2019s name', async () => {
    await call('post', `/api/incidents/${incidentId}/escalate`, r.auth, {});
    const res = await call('get', '/api/incidents/received', c.auth);
    expect(res.body.incidents).toHaveLength(1);
    expect(res.body.incidents[0]).toMatchObject({ id: incidentId, riderName: 'Rec_Rider Person', status: 'NOTIFIED' });
  });

  it('does not show it to the rider or to a stranger', async () => {
    expect((await call('get', '/api/incidents/received', r.auth)).body.incidents).toEqual([]);
    expect((await call('get', '/api/incidents/received', other.auth)).body.incidents).toEqual([]);
  });

  it('stops showing it once the rider marks themselves safe, and the contact sees RESOLVED', async () => {
    await call('post', `/api/incidents/${incidentId}/resolve`, r.auth);
    expect((await call('get', '/api/incidents/received', c.auth)).body.incidents).toEqual([]);
    const detail = await call('get', `/api/incidents/${incidentId}`, c.auth);
    expect(detail.body.incident.status).toBe('RESOLVED');
  });
});

it('streams GPS to the alerted account only and freezes the pin after resolution', async () => {
  const { consume } = require('../src/workers/firebaseListener');
  const uid = 'SR-GPS-' + stamp;
  deviceUids.push(uid);
  await Device.create({ deviceUid: uid, userId: rider.user.id, pairedAt: new Date() });
  const packet = { EventId: 'helmet-1', Timestamp: Date.now() - 5000, Status: 'ACCIDENT DETECTED' };
  expect(await consume(uid, { ...packet, Timestamp: Date.now() - 90000 }, true)).toBeUndefined();
  const { incident } = await consume(uid, packet);
  const path = '/api/incidents/' + incident.id;
  expect(incident.lat).toBeNull();
  expect((await consume(uid, packet)).created).toBe(false);
  expect((await call('get', path, contact.auth)).status).toBe(404);
  await call('post', path + '/escalate', rider.auth, {});
  const fix = { ...packet, Status: 'LOCATION', Timestamp: Date.now(), Latitude: 7.12, Longitude: 80.24 };
  await consume(uid, fix);
  await consume(uid, { ...fix, Latitude: 55, Timestamp: fix.Timestamp - 1 });
  await consume(uid, { ...fix, Latitude: 100, Timestamp: fix.Timestamp + 1 });
  expect((await call('get', path, contact.auth)).body.incident).toMatchObject({
    lat: 7.12, lng: 80.24, locationAt: fix.Timestamp, status: 'NOTIFIED',
  });
  expect((await call('get', path, stranger.auth)).status).toBe(404);
  await call('post', path + '/resolve', rider.auth);
  await consume(uid, { ...fix, Latitude: 8, Timestamp: fix.Timestamp + 2 });
  expect((await call('get', path, contact.auth)).body.incident.lat).toBe(7.12);
});

it('routes a new Firebase accident to the rider and automatically alerts the saved contact after timeout', async () => {
  const { consume } = require('../src/workers/firebaseListener');
  const { sweep } = require('../src/workers/incidentTimer');
  const { responseWindowSeconds } = require('../src/services/incidentService');
  const uid = 'SR-AUTO-' + stamp;
  deviceUids.push(uid);
  const owner = await makeUser('AutoRider');
  const recipient = await makeUser('AutoContact');
  await Device.create({ deviceUid: uid, userId: owner.user.id, pairedAt: new Date() });
  await EmergencyContact.create({ userId: owner.user.id, name: 'Contact', phone: recipient.user.phone });
  const packet = { Status: 'ACCIDENT DETECTED', Latitude: 7.1, Longitude: 80.1 };
  expect(await consume(uid, packet, true)).toBeUndefined();
  const { incident } = await consume(uid, packet);
  const received = () => call('get', '/api/incidents/received', recipient.auth);
  const pending = await call('get', '/api/incidents/pending', owner.auth);
  expect(pending.body.incident).toMatchObject({ id: incident.id, trigger: 'AUTO', status: 'AWAITING_RIDER' });
  expect((await received()).body.incidents).toHaveLength(0);
  await incident.update({ detectedAt: new Date(Date.now() - (responseWindowSeconds() + 1) * 1000) });
  await sweep();
  expect((await received()).body.incidents).toMatchObject([{ id: incident.id, status: 'NOTIFIED' }]);
  const detail = await call('get', '/api/incidents/' + incident.id, recipient.auth);
  expect(detail.body.incident).toMatchObject({ lat: 7.1, lng: 80.1 });
  expect(detail.body.notificationId).toBeTruthy();
  expect((await received()).body.incidents[0].notificationId).toBe(detail.body.notificationId);
  const ack = '/api/notifications/' + detail.body.notificationId + '/read';
  expect((await call('patch', ack, owner.auth, {})).status).toBe(404);
  expect((await call('patch', ack, recipient.auth, {})).body.notification.readAt).toBeTruthy();

  const { Ride } = require('../src/models');
  const ride = await Ride.create({ userId: owner.user.id });
  const next = await consume(uid, packet);
  expect(next.incident.id).not.toBe(incident.id);
  expect(next.incident.rideId).toBe(ride.id);
  expect(next.incident.status).toBe('AWAITING_RIDER');
  const repeat = await consume(uid, { ...packet, Latitude: 7.25 });
  expect(repeat.incident.id).toBe(next.incident.id);
  expect(repeat.incident.lat).toBeCloseTo(7.25);
  await next.incident.update({ detectedAt: new Date(Date.now() - (responseWindowSeconds() + 1) * 1000) });
  await sweep();
  expect((await received()).body.incidents.map(i => i.id)).toContain(next.incident.id);
});
