const { Op } = require('sequelize');
const {
  sequelize, User, Device, Ride, EmergencyContact, Incident, IncidentEvent, DeviceReading, Notification,
} = require('../models');
const ApiError = require('../utils/ApiError');

const responseWindowSeconds = () => Number(process.env.RESPONSE_WINDOW_SECONDS) || 20;
const dedupeMs = () => (Number(process.env.INCIDENT_DEDUPE_MINUTES) || 10) * 60 * 1000;

// ---- helpers -------------------------------------------------------------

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
  const remainingMs = waiting ? Math.max(0, respondBy - Date.now()) : null;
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
    remainingMs,
    secondsRemaining: waiting ? Math.ceil(remainingMs / 1000) : null,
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
 */
async function escalate(incidentId, { reason, actor = 'SYSTEM' }, transaction) {
  const notify = async (t) => {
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
      order: [['id', 'ASC']],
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
    if (rows.length && process.env.NODE_ENV !== 'test' && process.env.FIREBASE_LISTENER_ENABLED === 'true') {
      t.afterCommit(() => {
        require('./contactPush').sendContactPush(incidentId)
          .catch(e => console.error('[push] delivery failed', e.code || e.name));
      });
    }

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
  };
  return transaction ? notify(transaction) : sequelize.transaction(notify);
}

// Lock the incident before checking the winner. Resolution takes the same row lock.
async function acknowledge(userId, incidentId) {
  return sequelize.transaction(async (t) => {
    const incident = await Incident.findByPk(incidentId, { transaction: t, lock: t.LOCK.UPDATE });
    const mine = await Notification.findOne({
      where: { incidentId, recipientUserId: userId }, transaction: t, lock: t.LOCK.UPDATE,
    });
    if (!mine || !incident || incident.userId === userId) throw new ApiError(404, 'Alert not found');
    if (incident.status !== 'NOTIFIED') throw new ApiError(409, 'This emergency is closed');
    const first = await Notification.findOne({
      where: { incidentId, acknowledgedAt: { [Op.ne]: null } }, transaction: t, lock: t.LOCK.UPDATE,
    });
    if (first) return { acknowledgedAt: first.acknowledgedAt, acknowledgedByMe: first.recipientUserId === userId };
    const now = new Date();
    await mine.update({ acknowledgedAt: now, readAt: mine.readAt || now }, { transaction: t });
    await IncidentEvent.create({
      incidentId, type: 'ACKNOWLEDGED', actor: 'CONTACT', meta: { notificationId: mine.id },
    }, { transaction: t });
    return { acknowledgedAt: now, acknowledgedByMe: true };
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
  if (reason === 'APP_TIMEOUT' && toJson(incident).secondsRemaining > 0) {
    throw new ApiError(425, 'The rider response window is still open');
  }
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
  let received;
  if (!isRider) {
    received = await Notification.findOne({ where: { incidentId: id, recipientUserId: userId } });
    if (!received) throw new ApiError(404, 'Incident not found'); // don't reveal that it exists
  }

  const fix = await DeviceReading.findOne({
    where: { incidentId: id, lat: { [Op.ne]: null }, lng: { [Op.ne]: null } },
    attributes: ['receivedAt', 'payload'], order: [['id', 'DESC']],
  });
  const base = {
    isRider,
    incident: { ...toJson(incident), locationAt: fix?.payload?.Timestamp || fix?.receivedAt || incident.updatedAt },
    rider: { name: incident.rider.name, phone: incident.rider.phone },
  };
  if (!isRider) {
    const first = await Notification.findOne({
      where: { incidentId: id, acknowledgedAt: { [Op.ne]: null } },
      attributes: ['recipientUserId', 'acknowledgedAt'],
    });
    return {
      ...base, notificationId: received.id, readAt: received.readAt,
      acknowledgedAt: first?.acknowledgedAt || null, acknowledgedByMe: first?.recipientUserId === userId,
    };
  }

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
      registered: n.recipientUserId != null,
      readAt: n.readAt,
      acknowledgedAt: n.acknowledgedAt,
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
  acknowledge,
  escalate, cancelByRider, escalateByRider, resolveByRider, startManualSos, getDetailFor, toJson, responseWindowSeconds,
};
