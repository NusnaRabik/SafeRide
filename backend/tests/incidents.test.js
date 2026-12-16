// Needs the test database:  npm run db:migrate:test
process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const {
  sequelize, User, Device, EmergencyContact, Incident, IncidentEvent, DeviceReading, Notification,
} = require('../src/models');
const { signToken } = require('../src/utils/token');
const { ingestReading } = require('../src/services/readingService');
const { sweep } = require('../src/workers/incidentTimer');

const stamp = Date.now();
const deviceUids = [];
let n = 0;

async function makeUser(label) {
  n += 1;
  const u = await User.create({
    name: label,
    email: `${label.toLowerCase()}_${stamp}_${n}@saferide.test`,
    phone: `+9470${String(stamp).slice(-5)}${String(n).padStart(2, '0')}`,
    passwordHash: 'x',
  });
  return { user: u, auth: { Authorization: `Bearer ${signToken(u)}` } };
}

async function makeDevice(user) {
  n += 1;
  const uid = `SR-JEST-${stamp}-${n}`;
  deviceUids.push(uid);
  return Device.create({ deviceUid: uid, userId: user.id, pairedAt: new Date() });
}

const accident = { Latitude: 7.35143, Longitude: 80.57294, Status: 'ACCIDENT DETECTED' };
const api = (method, url, auth, body) => request(app)[method](url).set(auth).send(body);

let rider; let contact; let stranger; let device;

beforeAll(async () => {
  rider = await makeUser('Rider');
  contact = await makeUser('ContactUser');
  stranger = await makeUser('Stranger');
  device = await makeDevice(rider.user);
  await EmergencyContact.create({ userId: rider.user.id, name: 'Mom', phone: contact.user.phone, priority: 1, linkedUserId: contact.user.id });
  await EmergencyContact.create({ userId: rider.user.id, name: 'No App Friend', phone: '+94700000000', priority: 2 });
});

afterAll(async () => {
  await DeviceReading.destroy({ where: { deviceUid: deviceUids } });
  await Device.destroy({ where: { deviceUid: deviceUids } });
  await User.destroy({ where: { id: [rider.user.id, contact.user.id, stranger.user.id] } });
  await sequelize.close();
});

describe('incident lifecycle', () => {
  let incidentId;

  it('a helmet accident starts the rider response window', async () => {
    const { incident, created } = await ingestReading({ deviceUid: device.deviceUid, data: accident });
    expect(created).toBe(true);
    incidentId = incident.id;

    const res = await api('get', `/api/incidents/${incidentId}`, rider.auth);
    expect(res.status).toBe(200);
    expect(res.body.incident.status).toBe('AWAITING_RIDER');
    expect(res.body.incident.secondsRemaining).toBeGreaterThan(0);
    expect(res.body.incident.secondsRemaining).toBeLessThanOrEqual(20);
    expect(res.body.events.map((e) => e.type)).toEqual(['DETECTED', 'AWAITING_RIDER']);
  });

  it('a repeated reading joins the open incident without duplicating or spamming events', async () => {
    const again = await ingestReading({ deviceUid: device.deviceUid, data: accident });
    expect(again.created).toBe(false);
    expect(again.incident.id).toBe(incidentId);
    expect(await Incident.count({ where: { deviceId: device.id } })).toBe(1);
    expect(await IncidentEvent.count({ where: { incidentId } })).toBe(2);
    expect(await DeviceReading.count({ where: { incidentId } })).toBe(2); // both readings kept as evidence
  });

  it("I'M OK cancels; repeating it is harmless; escalating afterwards is refused", async () => {
    const ok = await api('post', `/api/incidents/${incidentId}/cancel`, rider.auth);
    expect(ok.status).toBe(200);
    expect(ok.body.incident.status).toBe('CANCELLED_SAFE');
    expect((await api('post', `/api/incidents/${incidentId}/cancel`, rider.auth)).status).toBe(200);
    expect((await api('post', `/api/incidents/${incidentId}/escalate`, rider.auth)).status).toBe(409);
    expect(await Notification.count({ where: { incidentId } })).toBe(0); // nobody was alerted
  });

  it('only the rider can act on an incident', async () => {
    expect((await api('post', `/api/incidents/${incidentId}/cancel`, stranger.auth)).status).toBe(404);
    expect((await api('get', `/api/incidents/${incidentId}`, stranger.auth)).status).toBe(404);
  });

  describe('SEND SOS NOW', () => {
    let id2;
    it('alerts the contacts; unregistered contacts are recorded as failed', async () => {
      const { incident } = await ingestReading({ deviceUid: device.deviceUid, data: accident });
      id2 = incident.id;
      expect(id2).not.toBe(incidentId); // a cancelled incident does not block a new one

      const early = await api('post', `/api/incidents/${id2}/escalate`, rider.auth, { reason: 'APP_TIMEOUT' });
      expect(early.status).toBe(425);
      expect(await Notification.count({ where: { incidentId: id2 } })).toBe(0);
      const res = await api('post', `/api/incidents/${id2}/escalate`, rider.auth, { reason: 'RIDER_REQUESTED_HELP' });
      expect(res.status).toBe(200);
      expect(res.body.incident.status).toBe('NOTIFIED');

      const rows = await Notification.findAll({ where: { incidentId: id2 }, order: [['id', 'ASC']] });
      expect(rows.map((r) => r.status)).toEqual(['QUEUED', 'FAILED']);
      expect(rows[0].recipientUserId).toBe(contact.user.id);
      expect(rows[1].error).toMatch(/no SafeRide account/i);
    });

    it('is idempotent, and cancel is refused once the alert is sent', async () => {
      const again = await api('post', `/api/incidents/${id2}/escalate`, rider.auth);
      expect(again.status).toBe(200);
      expect(await Notification.count({ where: { incidentId: id2 } })).toBe(2); // no second batch
      expect((await api('post', `/api/incidents/${id2}/cancel`, rider.auth)).status).toBe(409);
    });

    it('rider sees who was notified; the contact sees only their alert', async () => {
      const r = await api('get', `/api/incidents/${id2}`, rider.auth);
      expect(r.body.isRider).toBe(true);
      expect(r.body.notifiedContacts).toHaveLength(2);

      const c = await api('get', `/api/incidents/${id2}`, contact.auth);
      expect(c.status).toBe(200);
      expect(c.body.isRider).toBe(false);
      expect(c.body.rider.name).toBe('Rider');
      expect(c.body.incident.lat).toBeCloseTo(7.35143);
      expect(c.body.notifiedContacts).toBeUndefined();
      expect(c.body.sensors).toBeUndefined();
      expect(c.body.events).toBeUndefined();
    });

    it('resolve works only after the alert was sent', async () => {
      const res = await api('post', `/api/incidents/${id2}/resolve`, rider.auth);
      expect(res.status).toBe(200);
      expect(res.body.incident.status).toBe('RESOLVED');
    });
  });

  describe('timeout, helmet SOS and app SOS', () => {
    it('resolve before the alert is sent is refused', async () => {
      const { incident } = await ingestReading({ deviceUid: device.deviceUid, data: accident });
      expect((await api('post', `/api/incidents/${incident.id}/resolve`, rider.auth)).status).toBe(409);

      // ---- the rider never answers: the server timer alerts the contacts ----
      await Incident.update({ detectedAt: new Date(Date.now() - 60 * 1000) }, { where: { id: incident.id } });
      await sweep();
      const after = await Incident.findByPk(incident.id);
      expect(after.status).toBe('NOTIFIED');
      const ev = await IncidentEvent.findOne({ where: { incidentId: incident.id, type: 'CONTACTS_NOTIFIED' } });
      expect(ev.actor).toBe('SYSTEM');
      expect(ev.meta.reason).toBe('RESPONSE_TIMEOUT');
      await api('post', `/api/incidents/${incident.id}/resolve`, rider.auth);
    });

    it('a helmet SOS skips the countdown', async () => {
      const { incident } = await ingestReading({
        deviceUid: device.deviceUid, data: { type: 'SOS', lat: 7.3, lng: 80.5 },
      });
      expect(incident.trigger).toBe('MANUAL_SOS');
      expect(incident.status).toBe('NOTIFIED');
      await api('post', `/api/incidents/${incident.id}/resolve`, rider.auth);
    });

    it('accepts a late GPS fix only from the rider and only once', async () => {
      const sos = await api('post', '/api/incidents/sos', rider.auth, {});
      const path = '/api/incidents/' + sos.body.incident.id;
      const point = { lat: 7.22, lng: 80.33 };
      expect((await api('patch', path + '/location', contact.auth, point)).status).toBe(409);
      expect((await api('patch', path + '/location', rider.auth, { lat: 7 })).status).toBe(400);
      expect((await api('patch', path + '/location', rider.auth, point)).status).toBe(200);
      expect((await api('get', path, contact.auth)).body.incident).toMatchObject(point);
      expect((await api('patch', path + '/location', rider.auth, point)).status).toBe(409);
      await api('post', path + '/resolve', rider.auth);
    });

    it('POST /incidents/sos creates and alerts once, then reuses the open incident', async () => {
      const bad = await api('post', '/api/incidents/sos', rider.auth, { lat: 999 });
      expect(bad.status).toBe(400);

      const first = await api('post', '/api/incidents/sos', rider.auth, { lat: 7.35, lng: 80.57 });
      expect(first.status).toBe(201);
      expect(first.body.incident.status).toBe('NOTIFIED');
      expect(first.body.incident.trigger).toBe('MANUAL_SOS');

      const second = await api('post', '/api/incidents/sos', rider.auth, { lat: 7.35, lng: 80.57 });
      expect(second.status).toBe(200);
      expect(second.body.incident.id).toBe(first.body.incident.id);
      expect(await Notification.count({ where: { incidentId: first.body.incident.id } })).toBe(2);
    });
  });
});

describe('concurrency', () => {
  it('two readings at the same instant create only one incident', async () => {
    const other = await makeUser('Racer');
    const dev = await makeDevice(other.user);
    await Promise.all([
      ingestReading({ deviceUid: dev.deviceUid, data: accident }),
      ingestReading({ deviceUid: dev.deviceUid, data: accident }),
    ]);
    expect(await Incident.count({ where: { deviceId: dev.id } })).toBe(1);
    expect(await DeviceReading.count({ where: { deviceUid: dev.deviceUid } })).toBe(2);
    await User.destroy({ where: { id: other.user.id } });
  });
});
