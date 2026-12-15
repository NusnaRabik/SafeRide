const { Op } = require('sequelize');
const { sequelize, Device, DeviceReading, Incident, IncidentEvent, Ride } = require('../models');

const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const bool = (v) => (v === undefined || v === null ? null : Boolean(v));

// Accepts both the current Firebase shape { Latitude, Longitude, Status }
// and the planned one { type, ts, lat, lng, speedKmh, accelPeakG, ... }
function parsePayload(data) {
  const statusText = data.type ?? data.Status ?? data.status ?? null;
  const s = String(statusText || '').toUpperCase();

  let eventType = 'OTHER';
  if (s.includes('SOS')) eventType = 'SOS';
  else if (s.includes('CANCEL')) eventType = 'CANCEL';
  else if (s.includes('ACCIDENT')) eventType = 'ACCIDENT';

  const ts = num(data.ts);
  return {
    eventType,
    statusText: statusText ? String(statusText).slice(0, 100) : null,
    lat: num(data.lat ?? data.Latitude),
    lng: num(data.lng ?? data.Longitude),
    speedKmh: num(data.speedKmh),
    accelPeakG: num(data.accelPeakG),
    gyroPeakDps: num(data.gyroPeakDps),
    tiltChange: num(data.tiltChangeDeg ?? data.tiltChange),
    gripLeft: bool(data.gripLeft),
    gripRight: bool(data.gripRight),
    deviceTs: ts ? new Date(ts) : null,
  };
}

/**
 * Stores one helmet reading and, if it is an accident/SOS from a paired helmet,
 * creates (or joins) an incident. Called by the Firebase listener.
 * Returns { reading, incident, created }.
 *
 * - An accident starts the rider's response countdown (status AWAITING_RIDER);
 *   the incident timer alerts the contacts if the rider never answers.
 * - A helmet SOS skips the countdown and alerts the contacts immediately.
 * - A repeat reading during an open incident is attached to it (no new incident, no event spam).
 */
async function ingestReading({ deviceUid, data, firebaseKey = null }) {
  // required here (not at the top) to avoid a circular import
  const incidentService = require('./incidentService');
  const parsed = parsePayload(data);
  const dedupeMs = (Number(process.env.INCIDENT_DEDUPE_MINUTES) || 10) * 60 * 1000;

  const result = await sequelize.transaction(async (t) => {
    // 1) Always keep the raw reading
    const reading = await DeviceReading.create(
      { deviceUid, firebaseKey, payload: data, ...parsed },
      { transaction: t }
    );

    // 2) Is this helmet paired to a rider? Lock its row so two readings arriving at the
    //    same moment are handled one after the other (prevents duplicate incidents).
    const device = await Device.findOne({ where: { deviceUid }, lock: t.LOCK.UPDATE, transaction: t });
    if (device) await device.update({ lastSeenAt: new Date() }, { transaction: t });
    if (!device || !device.userId) return { reading, incident: null, created: false };

    const openWhere = {
      deviceId: device.id,
      status: { [Op.in]: Incident.OPEN_STATUSES },
      detectedAt: { [Op.gte]: new Date(Date.now() - dedupeMs) },
    };

    // 3a) Helmet cancel button -> rider is safe (only while still waiting for the rider)
    if (parsed.eventType === 'CANCEL') {
      const open = await Incident.findOne({
        where: { ...openWhere, status: { [Op.in]: ['DETECTED', 'AWAITING_RIDER'] } },
        order: [['detectedAt', 'DESC']],
        transaction: t,
      });
      if (open) {
        await open.update({ status: 'CANCELLED_SAFE', respondedAt: new Date() }, { transaction: t });
        await IncidentEvent.create(
          { incidentId: open.id, type: 'RIDER_CONFIRMED_SAFE', actor: 'DEVICE', meta: { via: 'helmet_button' } },
          { transaction: t }
        );
        await reading.update({ incidentId: open.id }, { transaction: t });
      }
      return { reading, incident: open, created: false };
    }

    // 3b) Accident or SOS
    if (parsed.eventType === 'ACCIDENT' || parsed.eventType === 'SOS') {
      const existing = await Incident.findOne({ where: openWhere, order: [['detectedAt', 'DESC']], transaction: t });
      if (existing) {
        // Same accident reported again: link the evidence, nothing else
        await reading.update({ incidentId: existing.id }, { transaction: t });
        return { reading, incident: existing, created: false };
      }

      const isSos = parsed.eventType === 'SOS';
      // If the rider is on a ride right now, record which one
      const ride = await Ride.findOne({
        where: { userId: device.userId, status: 'ACTIVE' },
        order: [['startedAt', 'DESC']],
        transaction: t,
      });
      const incident = await Incident.create(
        {
          userId: device.userId,
          rideId: ride ? ride.id : null,
          deviceId: device.id,
          firebaseEventId: firebaseKey,
          trigger: isSos ? 'MANUAL_SOS' : 'AUTO',
          status: 'DETECTED',
          detectedAt: new Date(), // server time: the helmet clock (millis since boot) cannot be trusted
          lat: parsed.lat,
          lng: parsed.lng,
          speedKmh: parsed.speedKmh,
        },
        { transaction: t }
      );
      await IncidentEvent.create(
        { incidentId: incident.id, type: 'DETECTED', actor: 'DEVICE', meta: { readingId: reading.id } },
        { transaction: t }
      );
      if (!isSos) {
        // Start the rider's response window
        await incident.update({ status: 'AWAITING_RIDER' }, { transaction: t });
        await IncidentEvent.create(
          {
            incidentId: incident.id,
            type: 'AWAITING_RIDER',
            actor: 'SYSTEM',
            meta: { responseWindowSeconds: incidentService.responseWindowSeconds() },
          },
          { transaction: t }
        );
        // NEXT STEP (FCM): send the rider the "Are you OK?" push here, after commit
      }
      await reading.update({ incidentId: incident.id }, { transaction: t });
      return { reading, incident, created: true };
    }

    return { reading, incident: null, created: false };
  });

  // After commit: a helmet SOS alerts the contacts straight away
  if (result.created && result.incident.trigger === 'MANUAL_SOS') {
    const escalated = await incidentService.escalate(result.incident.id, { reason: 'HELMET_SOS', actor: 'DEVICE' });
    if (escalated) result.incident = escalated;
  }
  return result;
}

module.exports = { ingestReading, parsePayload };
