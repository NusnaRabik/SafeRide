// Needs the test database:  npm run db:migrate:test
process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, UserSetting, EmergencyContact } = require('../src/models');

const stamp = Date.now();
const email = `jest_${stamp}@saferide.test`;
const phoneLocal = `07${String(stamp).slice(-8)}`;          // e.g. 0712345678
const phoneIntl = `+94${phoneLocal.slice(1)}`;
const body = { name: 'Jest Rider', email, phone: `07${String(stamp + 1).slice(-8)}`, password: 'Password123!' };
let token;
const created = [];

afterAll(async () => {
  await EmergencyContact.destroy({ where: { phone: phoneIntl } });
  await User.destroy({ where: { id: created } }); // cascades to settings
  await sequelize.close();
});

describe('auth: email + phone (explicit fields)', () => {
  it('registers a rider, normalises the phone and creates default settings', async () => {
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.phone).toBe(`+94${body.phone.slice(1)}`);
    expect(res.body.user.passwordHash).toBeUndefined();
    token = res.body.token;
    created.push(res.body.user.id);
    expect(await UserSetting.findByPk(res.body.user.id)).not.toBeNull();
  });

  it('rejects a duplicate email', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...body, phone: undefined });
    expect(res.status).toBe(409);
  });

  it('validates input', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...body, email: 'bad', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('logs in with the right password only', async () => {
    const ok = await request(app).post('/api/auth/login').send({ email, password: body.password });
    expect(ok.status).toBe(200);
    const bad = await request(app).post('/api/auth/login').send({ email, password: 'wrong-password' });
    expect(bad.status).toBe(401);
  });

  it('protects /me', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect(res.body.settings.emergencyAlerts).toBe(true);
  });
});

describe('auth: single "identifier" like the mobile app sends', () => {
  const idEmail = `ident_${stamp}@saferide.test`;

  it('registers with an email as the identifier (no phone)', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Email Only', identifier: idEmail.toUpperCase(), password: 'Password123!' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe(idEmail); // lower-cased
    expect(res.body.user.phone).toBeNull();
    created.push(res.body.user.id);
  });

  it('registers with a mobile number as the identifier (no email)', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Phone Only', identifier: phoneLocal, password: 'Password123!' });
    expect(res.status).toBe(201);
    expect(res.body.user.phone).toBe(phoneIntl);
    expect(res.body.user.email).toBeNull();
    created.push(res.body.user.id);
  });

  it('a second phone-only account does not clash on the empty email', async () => {
    const other = `07${String(stamp + 7).slice(-8)}`;
    const res = await request(app).post('/api/auth/register').send({ name: 'Phone Two', identifier: other, password: 'Password123!' });
    expect(res.status).toBe(201);
    created.push(res.body.user.id);
  });

  it('logs in with the identifier in any common format', async () => {
    for (const identifier of [idEmail, phoneLocal, phoneIntl, `${phoneLocal.slice(0, 4)} ${phoneLocal.slice(4)}`, phoneLocal.slice(1)]) {
      const res = await request(app).post('/api/auth/login').send({ identifier, password: 'Password123!' });
      expect([identifier, res.status]).toEqual([identifier, 200]);
    }
    const bad = await request(app).post('/api/auth/login').send({ identifier: phoneLocal, password: 'nope-nope' });
    expect(bad.status).toBe(401);
    const unknown = await request(app).post('/api/auth/login').send({ identifier: '0700000001', password: 'Password123!' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe(bad.body.error.message); // accounts can't be probed
  });

  it('rejects a duplicate phone, junk identifiers and short passwords', async () => {
    const dup = await request(app).post('/api/auth/register').send({ name: 'Dup', identifier: phoneIntl, password: 'Password123!' });
    expect(dup.status).toBe(409);
    const junk = await request(app).post('/api/auth/register').send({ name: 'Junk', identifier: 'abc', password: 'Password123!' });
    expect(junk.status).toBe(400);
    const none = await request(app).post('/api/auth/register').send({ name: 'None', password: 'Password123!' });
    expect(none.status).toBe(400);
    const short = await request(app).post('/api/auth/register').send({ name: 'Short', identifier: '0700000002', password: '1234567' });
    expect(short.status).toBe(400);
    expect(short.body.error.details[0].message).toMatch(/at least 8/);
  });

  it('links an existing emergency contact when that person registers by phone', async () => {
    const owner = await User.create({ name: 'Owner', email: `owner_${stamp}@saferide.test`, passwordHash: 'x' });
    created.push(owner.id);
    const linkPhone = `07${String(stamp + 3).slice(-8)}`;
    const contact = await EmergencyContact.create({ userId: owner.id, name: 'Later', phone: `+94${linkPhone.slice(1)}` });
    const res = await request(app).post('/api/auth/register').send({ name: 'Later User', identifier: linkPhone, password: 'Password123!' });
    expect(res.status).toBe(201);
    created.push(res.body.user.id);
    expect((await contact.reload()).linkedUserId).toBe(res.body.user.id);
  });
});
