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
  const lat = num(data.lat ?? data.Latitude);
  const lng = num(data.lng ?? data.Longitude);
  const valid = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return {
    eventType,
    statusText: statusText ? String(statusText).slice(0, 100) : null,
    lat: valid ? lat : null,
    lng: valid ? lng : null,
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
    // A fix cannot open an alert, follow a reassigned device or reopen a closed incident.
    if (data.Status === 'LOCATION') {
      const ignored = { reading: null, incident: null, created: false };
      if (!firebaseKey || parsed.lat == null) return ignored;
      const device = await Device.findOne({ where: { deviceUid }, lock: t.LOCK.UPDATE, transaction: t });
      if (!device?.userId) return ignored;
      const active = await Incident.findOne({
        where: {
          deviceId: device.id, userId: device.userId, firebaseEventId: firebaseKey,
          status: { [Op.in]: Incident.OPEN_STATUSES }, detectedAt: { [Op.gte]: new Date(Date.now() - 600000) },
        },
        lock: t.LOCK.UPDATE, transaction: t,
      });
      if (!active) return ignored;
      const latest = await DeviceReading.findOne({
        where: { incidentId: active.id }, order: [['id','DESC']], transaction: t,
      });
      if (latest?.payload?.Timestamp >= data.Timestamp) return ignored;
      const reading = await DeviceReading.create({
        deviceUid, incidentId: active.id, payload: data, ...parsed,
      }, { transaction: t });
      await active.update({ lat: parsed.lat, lng: parsed.lng }, { transaction: t });
      await device.update({ lastSeenAt: new Date() }, { transaction: t });
      return { reading, incident: active, created: false };
    }

    if (firebaseKey && await DeviceReading.count({ where: { deviceUid, firebaseKey }, transaction: t })) {
      return { reading: null, incident: null, created: false };
    }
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
      userId: device.userId,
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
      if (firebaseKey && await Incident.count({ where: { firebaseEventId: firebaseKey }, transaction: t })) {
        return { reading, incident: null, created: false };
      }
      const ride = await Ride.findOne({
        where: { userId: device.userId, status: 'ACTIVE' },
        order: [['startedAt', 'DESC']],
        transaction: t,
      });
      // A pre-ride warning must not swallow the first alarm of a new ride.
      const existing = await Incident.findOne({
        where: ride ? { ...openWhere, rideId: ride.id } : openWhere,
        order: [['detectedAt', 'DESC']], transaction: t, lock: t.LOCK.UPDATE,
      });
      if (existing) {
        // Continue tracking after a second impact or a device reboot without alerting twice.
        if (firebaseKey || parsed.lat != null) {
          const point = parsed.lat == null ? {} : { lat: parsed.lat, lng: parsed.lng };
          await existing.update({ ...(firebaseKey ? { firebaseEventId: firebaseKey } : {}), ...point }, { transaction: t });
        }
        await reading.update({ incidentId: existing.id }, { transaction: t });
        return { reading, incident: existing, created: false };
      }

      const isSos = parsed.eventType === 'SOS';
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
        t.afterCommit(() => {
          require('../workers/incidentTimer').scheduleDeadline(incident);
        });
        await IncidentEvent.create(
          {
            incidentId: incident.id,
            type: 'AWAITING_RIDER',
            actor: 'SYSTEM',
            meta: { responseWindowSeconds: incidentService.responseWindowSeconds() },
          },
          { transaction: t }
        );
      } else {
        // All inbox rows and the incident commit together, even if the app is offline.
        await incidentService.escalate(incident.id, {
          reason: 'HELMET_SOS', actor: 'DEVICE',
        }, t);
        await incident.reload({ transaction: t });
      }
      await reading.update({ incidentId: incident.id }, { transaction: t });
      return { reading, incident, created: true };
    }

    return { reading, incident: null, created: false };
  });

  return result;
}

module.exports = { ingestReading, parsePayload };
