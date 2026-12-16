process.env.NODE_ENV = 'test';
const request = require('supertest');
const app = require('../src/app');
const { sequelize, User, Device, DeviceReading, EmergencyContact, IncidentEvent, Notification } = require('../src/models');
const { signToken } = require('../src/utils/token');
const { ingestReading } = require('../src/services/readingService');

const uid = 'ACK-' + Date.now();
const users = [];
const call = (method, path, user) => request(app)[method]('/api/incidents' + path)
  .set('Authorization', 'Bearer ' + signToken(user)).send();

beforeAll(async () => {
  for (let i = 0; i < 7; i++) {
    const user = await User.create({ name: 'Test ' + i, phone: '+9477' + uid.slice(-6) + i, passwordHash: 'x' });
    users.push(user);
    if (i > 0 && i < 6) await EmergencyContact.create({
      userId: users[0].id, name: user.name, phone: user.phone, linkedUserId: user.id, priority: i,
    });
  }
  await Device.create({ deviceUid: uid, userId: users[0].id });
});
afterAll(async () => {
  await DeviceReading.destroy({ where: { deviceUid: uid } });
  await Device.destroy({ where: { deviceUid: uid } });
  await User.destroy({ where: { id: users.map(u => u.id) } });
  await sequelize.close();
});

it('waits 20 seconds before alerting five contacts and accepts one anonymous acknowledgement under contention', async () => {
  const { incident } = await ingestReading({ deviceUid: uid, data: { Status: 'ACCIDENT DETECTED', Latitude: 7, Longitude: 80 } });
  const { sweep } = require('../src/workers/incidentTimer');
  expect(incident.status).toBe('AWAITING_RIDER');
  const pending = (await call('get', '/pending', users[0])).body.incident;
  expect(Date.parse(pending.respondBy) - Date.parse(pending.detectedAt)).toBe(20000);
  await incident.update({ detectedAt: new Date(Date.now() - 18000) });
  await sweep();
  expect(await Notification.count({ where: { incidentId: incident.id } })).toBe(0);
  await incident.update({ detectedAt: new Date(Date.now() - 21000) });
  await sweep();
  expect((await incident.reload()).status).toBe('NOTIFIED');
  const path = '/' + incident.id;
  const ack = user => call('post', path + '/acknowledge', user);
  const contacts = users.slice(1, 6);
  expect(await Notification.count({ where: { incidentId: incident.id } })).toBe(5);
  expect((await call('get', '/pending', users[0])).body.activeAlertId).toBe(incident.id);
  for (const user of contacts) {
    expect((await call('get', '/received', user)).body.incidents[0].id).toBe(incident.id);
  }
  expect((await ack(users[0])).status).toBe(404);
  expect((await ack(users[6])).status).toBe(404);
  const results = await Promise.all(contacts.map(ack));
  expect(results.map(r => r.status)).toEqual([200,200,200,200,200]);
  expect(results.filter(r => r.body.acknowledgedByMe)).toHaveLength(1);
  const winner = contacts[results.findIndex(r => r.body.acknowledgedByMe)];
  expect((await ack(winner)).body.acknowledgedByMe).toBe(true);
  const other = contacts.find(u => u !== winner);
  const detail = (await call('get', path, other)).body;
  expect(detail.acknowledgedAt).toBeTruthy();
  expect(detail.acknowledgedByMe).toBe(false);
  expect(JSON.stringify(detail)).not.toContain(winner.name);
  expect(detail.incident.status).toBe('NOTIFIED');
  expect((await call('get', '', other)).body.incidents[0].acknowledgedAt).toBeTruthy();
  const own = (await call('get', path, users[0])).body;
  expect(own.notifiedContacts.filter(c => c.acknowledgedAt)).toHaveLength(1);
  expect(await IncidentEvent.count({where:{incidentId:incident.id,type:'ACKNOWLEDGED'}})).toBe(1);
  expect((await call('post', path + '/resolve', other)).status).toBe(404);
  expect((await call('post', path + '/resolve', users[0])).status).toBe(200);
  expect((await ack(other)).status).toBe(409);
  expect((await call('get', path, other)).body.incident.status).toBe('RESOLVED');
});
