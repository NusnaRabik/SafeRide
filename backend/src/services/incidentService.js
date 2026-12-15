const { Op } = require('sequelize');
const {
  sequelize, User, Device, Ride, EmergencyContact, Incident, IncidentEvent, DeviceReading, Notification,
} = require('../models');
const ApiError = require('../utils/ApiError');

const responseWindowSeconds = () => Number(process.env.RESPONSE_WINDOW_SECONDS) || 20;
const dedupeMs = () => (Number(process.env.INCIDENT_DEDUPE_MINUTES) || 10) * 60 * 1000;

// ---- helpers -------------------------------------------------------------

// Conditional status change: only succeeds if the incident is still in one of the
// expected states. This is what stops "I'M OK" and the countdown timer from both winning.
async function transition(id, from, values, event, t) {
  const [changed] = await Incident.update(values, {
    where: { id, status: { [Op.in]: from } },
    transaction: t,
  });
  if (changed && event) await IncidentEvent.create({ incidentId: id, ...event }, { transaction: t });
  return changed > 0;
}

function toJson(incident) {
  const respondBy = new Date(new Date(incident.detectedAt).getTime() + responseWindowSeconds() * 1000);
  const waiting = incident.status === 'AWAITING_RIDER';
  return {
    id: incident.id,
    rideId: incident.rideId,
    deviceId: incident.deviceId,
    trigger: incident.trigger,
    status: incident.status,
    detectedAt: incident.detectedAt,
    respondedAt: incident.respondedAt,
    notifiedAt: incident.notifiedAt,
    lat: incident.lat,
    lng: incident.lng,
    accuracy: incident.accuracy,
    speedKmh: incident.speedKmh,
    address: incident.address,
    // Only meaningful while waiting for the rider to answer
    respondBy: waiting ? respondBy : null,
    secondsRemaining: waiting ? Math.max(0, Math.ceil((respondBy - Date.now()) / 1000)) : null,
  };
}

async function findOwned(userId, id, t) {
  const incident = await Incident.findOne({ where: { id, userId }, transaction: t });
  if (!incident) throw new ApiError(404, 'Incident not found');
  return incident;
}

// ---- lifecycle -----------------------------------------------------------

/**
 * Sends the alert to the rider's emergency contacts. Idempotent and race-safe:
 * only the first caller moves the incident to NOTIFIED; everyone else gets null.
 * (Actual FCM sending is the next step: rows are created as QUEUED for a sender to pick up.)
 */
async function escalate(incidentId, { reason, actor = 'SYSTEM' }) {
  return sequelize.transaction(async (t) => {
    const won = await transition(
      incidentId,
      ['DETECTED', 'AWAITING_RIDER'],
      { status: 'NOTIFIED', notifiedAt: new Date() },
      null,
      t
    );
    if (!won) return null;

    const incident = await Incident.findByPk(incidentId, { transaction: t });
    const contacts = await EmergencyContact.findAll({
      where: { userId: incident.userId },
      order: [['priority', 'ASC'], ['id', 'ASC']],
      transaction: t,
    });

    // A contact may have registered after being added: link them now if their phone matches
    const unlinked = contacts.filter((c) => !c.linkedUserId);
    if (unlinked.length) {
      const users = await User.findAll({ where: { phone: { [Op.in]: unlinked.map((c) => c.phone) } }, transaction: t });
      const byPhone = new Map(users.map((u) => [u.phone, u.id]));
      for (const c of unlinked) {
        if (byPhone.has(c.phone)) {
          c.linkedUserId = byPhone.get(c.phone);
          await c.save({ transaction: t });
        }
      }
    }

    const rows = contacts.map((c) =>
      c.linkedUserId
        ? { incidentId, contactId: c.id, recipientUserId: c.linkedUserId, status: 'QUEUED' }
        : { incidentId, contactId: c.id, recipientUserId: null, status: 'FAILED', error: 'Contact has no SafeRide account' }
    );
    if (rows.length) await Notification.bulkCreate(rows, { transaction: t });

    await IncidentEvent.create(
      {
        incidentId,
        type: contacts.length ? 'CONTACTS_NOTIFIED' : 'NO_CONTACTS',
        actor,
        meta: { reason, contacts: contacts.length, queued: rows.filter((r) => r.status === 'QUEUED').length },
      },
      { transaction: t }
    );
    return incident.reload({ transaction: t });
  });
}

// "I'M OK"
async function cancelByRider(userId, id) {
  return sequelize.transaction(async (t) => {
    const incident = await findOwned(userId, id, t);
    if (incident.status === 'CANCELLED_SAFE') return incident; // double tap: already done
    if (!['DETECTED', 'AWAITING_RIDER'].includes(incident.status)) {
      throw new ApiError(409, 'The emergency alert was already sent');
    }
    const ok = await transition(
      id, ['DETECTED', 'AWAITING_RIDER'],
      { status: 'CANCELLED_SAFE', respondedAt: new Date() },
      { type: 'RIDER_CONFIRMED_SAFE', actor: 'RIDER', meta: { via: 'app' } },
      t
    );
    if (!ok) throw new ApiError(409, 'The emergency alert was already sent'); // timer won the race
    return incident.reload({ transaction: t });
  });
}

// "SEND SOS NOW" or the app's own countdown reaching zero
async function escalateByRider(userId, id, reason = 'RIDER_REQUESTED_HELP') {
  const incident = await findOwned(userId, id);
  if (['NOTIFIED', 'RESOLVED'].includes(incident.status)) return incident; // idempotent
  if (incident.status === 'CANCELLED_SAFE') throw new ApiError(409, 'This incident was already cancelled');
  const result = await escalate(id, { reason, actor: 'RIDER' });
  return result || incident.reload();
}

// Rider marks the situation as over
async function resolveByRider(userId, id) {
  return sequelize.transaction(async (t) => {
    const incident = await findOwned(userId, id, t);
    if (incident.status === 'RESOLVED') return incident;
    const ok = await transition(
      id, ['NOTIFIED'], { status: 'RESOLVED' },
      { type: 'RESOLVED', actor: 'RIDER' }, t
    );
    if (!ok) throw new ApiError(409, 'Only an incident whose alert was sent can be resolved');
    return incident.reload({ transaction: t });
  });
}

// Manual SOS from the app (hold-to-send button, Home SOS card)
async function startManualSos(userId, { lat, lng, accuracy, rideId }) {
  // Already an open incident? Use it instead of creating a second one (double tap, or SOS during a countdown)
  const open = await Incident.findOne({
    where: {
      userId,
      status: { [Op.in]: Incident.OPEN_STATUSES },
      detectedAt: { [Op.gte]: new Date(Date.now() - dedupeMs()) },
    },
    order: [['detectedAt', 'DESC']],
  });
  if (open) {
    if (open.status === 'NOTIFIED') return { incident: open, created: false };
    const escalated = await escalate(open.id, { reason: 'MANUAL_SOS', actor: 'RIDER' });
    return { incident: escalated || (await open.reload()), created: false };
  }

  if (rideId) {
    const ride = await Ride.findOne({ where: { id: rideId, userId } });
    if (!ride) throw new ApiError(400, 'Invalid rideId');
  }
  const device = await Device.findOne({ where: { userId }, order: [['pairedAt', 'DESC']] });

  const created = await sequelize.transaction(async (t) => {
    const incident = await Incident.create(
      {
        userId, rideId: rideId || null, deviceId: device ? device.id : null,
        trigger: 'MANUAL_SOS', status: 'DETECTED', detectedAt: new Date(),
        lat: lat ?? null, lng: lng ?? null, accuracy: accuracy ?? null,
      },
      { transaction: t }
    );
    await IncidentEvent.create(
      { incidentId: incident.id, type: 'MANUAL_SOS', actor: 'RIDER' },
      { transaction: t }
    );
    return incident;
  });

  const escalated = await escalate(created.id, { reason: 'MANUAL_SOS', actor: 'RIDER' });
  return { incident: escalated || (await created.reload()), created: true };
}

// ---- reading --------------------------------------------------------------

// Detail for one incident. The rider sees everything; an emergency contact sees only
// the alert they were sent (no other contacts, no sensor data, no history).
async function getDetailFor(userId, id) {
  const incident = await Incident.findByPk(id, {
    include: [{ model: User, as: 'rider', attributes: ['id', 'name', 'phone'] }],
  });
  if (!incident) throw new ApiError(404, 'Incident not found');

  const isRider = incident.userId === userId;
  if (!isRider) {
    const received = await Notification.findOne({ where: { incidentId: id, recipientUserId: userId } });
    if (!received) throw new ApiError(404, 'Incident not found'); // don't reveal that it exists
  }

  const base = {
    isRider,
    incident: toJson(incident),
    rider: { name: incident.rider.name, phone: incident.rider.phone },
  };
  if (!isRider) return base;

  const [events, notifications, reading] = await Promise.all([
    IncidentEvent.findAll({ where: { incidentId: id }, order: [['createdAt', 'ASC'], ['id', 'ASC']] }),
    Notification.findAll({
      where: { incidentId: id },
      include: [{ model: EmergencyContact, as: 'contact', attributes: ['name', 'relationship', 'priority'] }],
      order: [['id', 'ASC']],
    }),
    DeviceReading.findOne({
      where: { incidentId: id, eventType: { [Op.in]: ['ACCIDENT', 'SOS'] } },
      order: [['id', 'ASC']],
    }),
  ]);

  return {
    ...base,
    events: events.map((e) => ({ type: e.type, actor: e.actor, at: e.createdAt, meta: e.meta })),
    // Feeds the "Emergency notifications sent to" card
    notifiedContacts: notifications.map((n) => ({
      name: n.contact ? n.contact.name : null,
      relationship: n.contact ? n.contact.relationship : null,
      priority: n.contact ? n.contact.priority : null,
      status: n.status,
      error: n.error,
    })),
    sensors: reading
      ? {
          accelPeakG: reading.accelPeakG,
          gyroPeakDps: reading.gyroPeakDps,
          tiltChange: reading.tiltChange,
          gripLeft: reading.gripLeft,
          gripRight: reading.gripRight,
        }
      : null,
  };
}

module.exports = {
  escalate, cancelByRider, escalateByRider, resolveByRider, startManualSos, getDetailFor, toJson, responseWindowSeconds,
};
