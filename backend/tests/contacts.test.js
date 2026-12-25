// Needs the test database:  npm run db:migrate:test
process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, EmergencyContact } = require('../src/models');
const { signToken } = require('../src/utils/token');

const stamp = Date.now();
let n = 0;
const created = [];

async function makeUser(label) {
  n += 1;
  const u = await User.create({
    name: label,
    email: `${label.toLowerCase()}_c${stamp}_${n}@saferide.test`,
    phone: `+9471${String(stamp).slice(-5)}${String(n).padStart(2, '0')}`,
    passwordHash: 'x',
  });
  created.push(u.id);
  return { user: u, auth: { Authorization: `Bearer ${signToken(u)}` } };
}
const call = (method, url, auth, body) => request(app)[method](url).set(auth).send(body);
const local = (u) => `0${u.phone.slice(3)}`; // +94712345601 -> 0712345601

let rider; let friend; let other;

beforeAll(async () => {
  rider = await makeUser('Rider');
  friend = await makeUser('Friend'); // has a SafeRide account
  other = await makeUser('Other');
});

afterAll(async () => {
  await User.destroy({ where: { id: created } }); // cascades to contacts
  await sequelize.close();
});

describe('emergency contacts', () => {
  let momId;

  it('requires login', async () => {
    expect((await request(app).get('/api/contacts')).status).toBe(401);
  });

  it('adds a contact, normalising the number; no account yet -> hasApp false', async () => {
    const res = await call('post', '/api/contacts', rider.auth, { name: 'Mom', phone: '071 999 8877', priority: 1 });
    expect(res.status).toBe(201);
    expect(res.body.contact).toMatchObject({ name: 'Mom', phone: '+94719998877', priority: 1, hasApp: false });
    expect(res.body.contact.userId).toBeUndefined();
    expect(res.body.contact.linkedUserId).toBeUndefined(); // other people's ids never leak
    momId = res.body.contact.id;
  });

  it('links a contact who already has an account -> hasApp true', async () => {
    const res = await call('post', '/api/contacts', rider.auth, { name: 'Friend', phone: local(friend.user), priority: 2 });
    expect(res.status).toBe(201);
    expect(res.body.contact.hasApp).toBe(true);
    expect(res.body.contact.phone).toBe(friend.user.phone);
  });

  it('lists primary first', async () => {
    const res = await call('get', '/api/contacts', rider.auth);
    expect(res.body.count).toBe(2);
    expect(res.body.contacts.map((c) => c.name)).toEqual(['Mom', 'Friend']);
  });

  it('rejects an extra digit after the Sri Lankan number on add and edit', async () => {
    const data = { name: 'Too Long', phone: '+947199988770' };
    expect((await call('post', '/api/contacts', rider.auth, data)).status).toBe(400);
    expect((await call('put', '/api/contacts/' + momId, rider.auth, data)).status).toBe(400);
  });

  it('rejects duplicates in any phone format, your own number, and junk numbers', async () => {
    const dup = await call('post', '/api/contacts', rider.auth, { name: 'Mom Again', phone: '+94 71 999 8877' });
    expect(dup.status).toBe(409);
    const own = await call('post', '/api/contacts', rider.auth, { name: 'Me', phone: local(rider.user) });
    expect(own.status).toBe(400);
    expect(own.body.error.message).toMatch(/own number/i);
    const junk = await call('post', '/api/contacts', rider.auth, { name: 'Junk', phone: '12345abc9' });
    expect(junk.status).toBe(400);
    const noName = await call('post', '/api/contacts', rider.auth, { phone: '0712223344' });
    expect(noName.status).toBe(400);
  });

  it('changing the number re-links the account; priority can be changed alone', async () => {
    const toFriend = await call('put', `/api/contacts/${momId}`, rider.auth, { phone: local(other.user) });
    expect(toFriend.status).toBe(200);
    expect(toFriend.body.contact.hasApp).toBe(true);

    const toStranger = await call('put', `/api/contacts/${momId}`, rider.auth, { phone: '0711112233' });
    expect(toStranger.body.contact.hasApp).toBe(false);

    const prio = await call('put', `/api/contacts/${momId}`, rider.auth, { priority: 2 });
    expect(prio.body.contact.priority).toBe(2);
    expect(prio.body.contact.phone).toBe('+94711112233'); // untouched

    const clash = await call('put', `/api/contacts/${momId}`, rider.auth, { phone: friend.user.phone });
    expect(clash.status).toBe(409);
    expect((await call('put', `/api/contacts/${momId}`, rider.auth, {})).status).toBe(400);
  });

  it("nobody else can read, change or delete someone's contacts", async () => {
    expect((await call('get', '/api/contacts', other.auth)).body.count).toBe(0);
    expect((await call('put', `/api/contacts/${momId}`, other.auth, { name: 'Hacked' })).status).toBe(404);
    expect((await call('delete', `/api/contacts/${momId}`, other.auth)).status).toBe(404);
    expect((await EmergencyContact.findByPk(momId)).name).toBe('Mom');
  });

  it('allows at most 5 contacts', async () => {
    for (let i = 0; i < 3; i += 1) {
      const r = await call('post', '/api/contacts', rider.auth, { name: `Extra ${i}`, phone: `07100000${i}1` });
      expect(r.status).toBe(201);
    }
    const sixth = await call('post', '/api/contacts', rider.auth, { name: 'Sixth', phone: '0710000099' });
    expect(sixth.status).toBe(400);
    expect(sixth.body.error.message).toMatch(/up to 5/);
  });

  it('deletes a contact', async () => {
    expect((await call('delete', `/api/contacts/${momId}`, rider.auth)).status).toBe(200);
    expect((await call('delete', `/api/contacts/${momId}`, rider.auth)).status).toBe(404);
    expect((await call('get', '/api/contacts', rider.auth)).body.count).toBe(4);
  });
});
