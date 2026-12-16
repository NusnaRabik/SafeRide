// Needs the test database:  npm run db:migrate:test
process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, Device, Ride, Incident } = require('../src/models');
const { signToken } = require('../src/utils/token');

const stamp = Date.now();
let n = 0;
const created = [];
const uids = [];

async function makeUser(label) {
  n += 1;
  const u = await User.create({
    name: `${label} Owner`,
    email: `${label.toLowerCase()}_d${stamp}_${n}@saferide.test`,
    phone: `+9475${String(stamp).slice(-5)}${String(n).padStart(2, '0')}`,
    passwordHash: 'x',
  });
  created.push(u.id);
  return { user: u, auth: { Authorization: `Bearer ${signToken(u)}` } };
}
async function makeDevice(suffix, extra = {}) {
  const uid = `SR-DEV-${stamp}-${suffix}`;
  uids.push(uid);
  return Device.create({ deviceUid: uid, ...extra });
}
const call = (method, url, auth, body) => request(app)[method](url).set(auth).send(body);

let a; let b;
beforeAll(async () => {
  a = await makeUser('Alpha');
  b = await makeUser('Beta');
});
afterAll(async () => {
  await Device.destroy({ where: { deviceUid: uids } });
  await User.destroy({ where: { id: created } });
  await sequelize.close();
});

describe('helmet pairing', () => {
  it('requires login', async () => {
    expect((await request(app).get('/api/devices')).status).toBe(401);
    expect((await request(app).post('/api/devices/pair').send({})).status).toBe(401);
  });

  it('starts with no helmet', async () => {
    expect((await call('get', '/api/devices', a.auth)).body).toMatchObject({ count: 0, devices: [] });
  });

  it('rejects a missing or unknown helmet id', async () => {
    expect((await call('post', '/api/devices/pair', a.auth, {})).status).toBe(400);
    expect((await call('post', '/api/devices/pair', a.auth, { deviceUid: '   ' })).status).toBe(400);
    const unknown = await call('post', '/api/devices/pair', a.auth, { deviceUid: `NOPE-${stamp}` });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.message).toMatch(/not found/i);
  });

  it('pairs a helmet without a code; the response never contains the pairing code', async () => {
    const d = await makeDevice('plain');
    const res = await call('post', '/api/devices/pair', a.auth, { deviceUid: `  ${d.deviceUid}  ` });
    expect(res.status).toBe(200);
    expect(res.body.alreadyPaired).toBe(false);
    expect(res.body.device).toMatchObject({ deviceUid: d.deviceUid, online: false });
    expect(JSON.stringify(res.body)).not.toMatch(/pairingCode|userId/);
    expect((await d.reload()).userId).toBe(a.user.id);
  });

  it('pairing the same helmet again is harmless', async () => {
    const list = (await call('get', '/api/devices', a.auth)).body.devices;
    const again = await call('post', '/api/devices/pair', a.auth, { deviceUid: list[0].deviceUid });
    expect(again.status).toBe(200);
    expect(again.body.alreadyPaired).toBe(true);
  });

  it('a helmet paired to someone else cannot be taken', async () => {
    const list = (await call('get', '/api/devices', a.auth)).body.devices;
    const res = await call('post', '/api/devices/pair', b.auth, { deviceUid: list[0].deviceUid });
    expect(res.status).toBe(409);
    expect((await call('get', '/api/devices', b.auth)).body.count).toBe(0);
  });

  it('a helmet with a pairing code needs it (any letter case); the response never reveals it', async () => {
    const d = await makeDevice('coded', { pairingCode: 'K7M2QX' });
    const none = await call('post', '/api/devices/pair', b.auth, { deviceUid: d.deviceUid });
    expect(none.status).toBe(403);
    expect(none.body.error.message).toMatch(/pairing code/i);
    const wrong = await call('post', '/api/devices/pair', b.auth, { deviceUid: d.deviceUid, pairingCode: 'AAAAAA' });
    expect(wrong.status).toBe(403);
    expect(wrong.body.error.message).toMatch(/wrong/i);
    expect(JSON.stringify([none.body, wrong.body])).not.toMatch(/K7M2QX/i);
    expect((await d.reload()).userId).toBeNull();

    const ok = await call('post', '/api/devices/pair', b.auth, { deviceUid: d.deviceUid, pairingCode: ' k7m2qx ' });
    expect(ok.status).toBe(200);
    expect(JSON.stringify(ok.body)).not.toMatch(/K7M2QX/i);
  });

  it('reports a helmet as online only if it was heard from recently', async () => {
    const list = (await call('get', '/api/devices', b.auth)).body.devices;
    await Device.update({ lastSeenAt: new Date() }, { where: { id: list[0].id } });
    expect((await call('get', '/api/devices', b.auth)).body.devices[0].online).toBe(true);
    await Device.update({ lastSeenAt: new Date(Date.now() - 3600 * 1000) }, { where: { id: list[0].id } });
    expect((await call('get', '/api/devices', b.auth)).body.devices[0].online).toBe(false);
  });

  it('unpairing: only the owner can, and the helmet can then be paired by someone else', async () => {
    const mine = (await call('get', '/api/devices', a.auth)).body.devices[0];
    expect((await call('delete', `/api/devices/${mine.id}`, b.auth)).status).toBe(404); // not b's helmet
    expect((await call('delete', `/api/devices/${mine.id}`, a.auth)).status).toBe(200);
    expect((await call('get', '/api/devices', a.auth)).body.count).toBe(0);
    expect((await call('post', '/api/devices/pair', b.auth, { deviceUid: mine.deviceUid })).status).toBe(200);
    expect((await call('delete', '/api/devices/abc', a.auth)).status).toBe(400);
  });

  describe('unpairing is blocked while the rider depends on the helmet', () => {
    let c; let helmet;
    beforeAll(async () => {
      c = await makeUser('Gamma');
      helmet = await makeDevice('guarded', { userId: c.user.id, pairedAt: new Date() });
    });
    const unpair = () => call('delete', `/api/devices/${helmet.id}`, c.auth);

    it('refuses during an active ride, and allows it once the ride has ended', async () => {
      const ride = await Ride.create({ userId: c.user.id, deviceId: helmet.id, status: 'ACTIVE', startedAt: new Date() });
      const blocked = await unpair();
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.message).toMatch(/during a ride/i);
      expect((await helmet.reload()).userId).toBe(c.user.id); // still paired
      await ride.update({ status: 'COMPLETED', endedAt: new Date() });
    });

    it('refuses while an accident alert is waiting for the rider\u2019s answer', async () => {
      const inc = await Incident.create({ userId: c.user.id, deviceId: helmet.id, status: 'AWAITING_RIDER', detectedAt: new Date() });
      const blocked = await unpair();
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.message).toMatch(/alert is waiting/i);
      await inc.update({ status: 'CANCELLED_SAFE' });
    });

    it('an abandoned ride (older than 12 hours) does not block it', async () => {
      await Ride.create({ userId: c.user.id, status: 'ACTIVE', startedAt: new Date(Date.now() - 13 * 3600 * 1000) });
      expect((await unpair()).status).toBe(200);
      expect((await helmet.reload()).userId).toBeNull();
    });
  });
});
