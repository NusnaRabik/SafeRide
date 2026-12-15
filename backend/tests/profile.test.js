// Needs the test database:  npm run db:migrate:test
process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, EmergencyContact, Device, DeviceReading } = require('../src/models');
const { signToken } = require('../src/utils/token');

const stamp = Date.now();
let n = 0;
const created = [];
const deviceUids = [];

async function makeUser(label, extra = {}) {
  n += 1;
  const u = await User.create({
    name: `${label} User`,
    email: `${label.toLowerCase()}_p${stamp}_${n}@saferide.test`,
    phone: `+9472${String(stamp).slice(-5)}${String(n).padStart(2, '0')}`,
    passwordHash: 'x',
    ...extra,
  });
  created.push(u.id);
  return { user: u, auth: { Authorization: `Bearer ${signToken(u)}` } };
}
const call = (method, url, auth, body) => request(app)[method](url).set(auth).send(body);
const nat = (n9) => `07${n9}`;

let me; let owner;

beforeAll(async () => {
  me = await makeUser('Me');
  owner = await makeUser('Owner');
});

afterAll(async () => {
  await DeviceReading.destroy({ where: { deviceUid: deviceUids } });
  await Device.destroy({ where: { deviceUid: deviceUids } });
  await User.destroy({ where: { id: created } });
  await sequelize.close();
});

describe('profile', () => {
  it('requires login', async () => {
    expect((await request(app).get('/api/profile')).status).toBe(401);
    expect((await request(app).get('/api/settings')).status).toBe(401);
  });

  it('returns the profile; verified is not claimed and no helmet means not connected', async () => {
    const res = await call('get', '/api/profile', me.auth);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'Me User', accountType: 'Rider Account', verified: false, connected: false });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('connected is true only while a paired helmet has been heard from recently', async () => {
    const uid = `SR-PROF-${stamp}`;
    deviceUids.push(uid);
    const dev = await Device.create({ deviceUid: uid, userId: me.user.id, lastSeenAt: new Date() });
    expect((await call('get', '/api/profile', me.auth)).body.user.connected).toBe(true);
    await dev.update({ lastSeenAt: new Date(Date.now() - 60 * 60 * 1000) });
    expect((await call('get', '/api/profile', me.auth)).body.user.connected).toBe(false);
  });

  it('updates name, email and phone (national format like the app form)', async () => {
    const res = await call('put', '/api/profile', me.auth, {
      name: 'New Name', email: `NEW_${stamp}@Saferide.Test`, phone: '77 123 4567',
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.user).toMatchObject({ name: 'New Name', email: `new_${stamp}@saferide.test`, phone: '+94771234567' });
  });

  it('can remove the email while a phone remains, but never both', async () => {
    const gone = await call('put', '/api/profile', me.auth, { name: 'New Name', email: '' });
    expect(gone.status).toBe(200);
    expect(gone.body.user.email).toBeNull();
    const both = await call('put', '/api/profile', me.auth, { name: 'New Name', email: '', phone: '' });
    expect(both.status).toBe(400);
    expect(both.body.error.message).toMatch(/at least/i);
    expect((await call('get', '/api/profile', me.auth)).body.user.phone).toBe('+94771234567'); // unchanged
  });

  it('rejects duplicates, bad input and an empty name', async () => {
    expect((await call('put', '/api/profile', me.auth, { name: 'X Y', phone: owner.user.phone })).status).toBe(409);
    expect((await call('put', '/api/profile', me.auth, { name: 'X Y', email: owner.user.email })).status).toBe(409);
    expect((await call('put', '/api/profile', me.auth, { name: 'X Y', email: 'nope' })).status).toBe(400);
    expect((await call('put', '/api/profile', me.auth, { name: 'X Y', phone: 'abc' })).status).toBe(400);
    expect((await call('put', '/api/profile', me.auth, { name: '' })).status).toBe(400);
  });

  it('keeps your own number without a false duplicate error', async () => {
    const res = await call('put', '/api/profile', me.auth, { name: 'Same Number', phone: '0771234567' });
    expect(res.status).toBe(200);
  });

  it('changing your phone moves the link on other riders\u2019 emergency contacts', async () => {
    const before = await EmergencyContact.create({
      userId: owner.user.id, name: 'Me, old number', phone: '+94771234567', linkedUserId: me.user.id,
    });
    const target = await EmergencyContact.create({ userId: owner.user.id, name: 'Me, new number', phone: '+94765550001' });

    const res = await call('put', '/api/profile', me.auth, { name: 'Same Number', phone: '0765550001' });
    expect(res.status).toBe(200);
    expect((await before.reload()).linkedUserId).toBeNull();           // old number no longer reaches me
    expect((await target.reload()).linkedUserId).toBe(me.user.id);     // new number does
  });
});

describe('settings', () => {
  it('defaults to both on', async () => {
    const res = await call('get', '/api/settings', me.auth);
    expect(res.body.settings).toEqual({ emergencyAlerts: true, rideNotifications: true });
  });

  it('saves one toggle at a time and remembers it', async () => {
    const res = await call('put', '/api/settings', me.auth, { rideNotifications: false });
    expect(res.body.settings).toEqual({ emergencyAlerts: true, rideNotifications: false });
    expect((await call('get', '/api/settings', me.auth)).body.settings.rideNotifications).toBe(false);
  });

  it('rejects unknown keys, non-booleans and empty updates', async () => {
    expect((await call('put', '/api/settings', me.auth, { hacker: true })).status).toBe(400);
    expect((await call('put', '/api/settings', me.auth, { emergencyAlerts: 'yes' })).status).toBe(400);
    expect((await call('put', '/api/settings', me.auth, {})).status).toBe(400);
  });

  it("settings are per rider", async () => {
    expect((await call('get', '/api/settings', owner.auth)).body.settings.rideNotifications).toBe(true);
  });
});
