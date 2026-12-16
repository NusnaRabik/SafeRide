const { getFirebase } = require('../config/firebase');
const { getDatabase } = require('firebase-admin/database');
const { ingestReading } = require('../services/readingService');
const { DeviceReading, Device } = require('../models');
const { Op } = require('sequelize');
const helmetOnline = require('../utils/helmetOnline');

async function consume(deviceUid, data, initial = false) {
  if (!data || typeof data !== 'object') return;
  // Older firmware writes three fields separately and has no timestamp.
  if (!data.EventId) {
    if (initial || !data.Status || data.Status === 'LOCATION') return;
    return ingestReading({ deviceUid, data });
  }
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(data.EventId) ||
      !Number.isSafeInteger(data.Timestamp) || Math.abs(Date.now() - data.Timestamp) > 60000) return;
  const firebaseKey = deviceUid + ':' + data.EventId;
  // Recover a missed initial packet from a recent, timestamped emergency stream.
  if (data.Status === 'LOCATION' && Number.isInteger(data.ElapsedMs) &&
      data.ElapsedMs >= 0 && data.ElapsedMs < 60000 &&
      !(await DeviceReading.count({ where: { deviceUid, firebaseKey } }))) {
    data = { ...data, Status: 'ACCIDENT DETECTED' };
  }
  return ingestReading({ deviceUid, data, firebaseKey });
}

function start() {
  const db = getDatabase(getFirebase().getApp());
  const path = process.env.FIREBASE_ACCIDENT_PATH || 'SafeRide/AccidentAlert';
  const deviceUid = process.env.DEFAULT_DEVICE_UID || 'SR-0001';
  // Same single helmet as AccidentAlert. Never replay a saved timestamp as a fresh ping.
  db.ref('SafeRide/Heartbeat').on('value', snap => {
    const timestamp = snap.val();
    if (!Number.isSafeInteger(timestamp) || !helmetOnline(timestamp)) return;
    const lastSeenAt = new Date(timestamp);
    Device.update({ lastSeenAt }, {
      where: { deviceUid, [Op.or]: [{ lastSeenAt: null }, { lastSeenAt: { [Op.lt]: lastSeenAt } }] },
    }).catch(e => console.error('[firebase] heartbeat failed', e.message));
  }, e => console.error('[firebase] heartbeat subscription failed', e.message));
  let first = true;
  let queue = Promise.resolve();
  let legacyTimer;
  db.ref(path).on('value', (snap) => {
    const initial = first;
    first = false;
    if (initial) console.log('[firebase] subscribed to ' + path);
    const data = snap.val();
    clearTimeout(legacyTimer);
    const enqueue = () => {
      queue = queue.then(async () => {
        const result = await consume(deviceUid, data, initial);
        if (result?.reading) console.log('[firebase] stored reading #' + result.reading.id);
      }).catch(e => console.error('[firebase] ingestion failed', e.message));
    };
    if (data && !data.EventId && !initial) legacyTimer = setTimeout(enqueue, 650);
    else enqueue();
  }, e => console.error('[firebase] subscription failed', e.message));
}

module.exports = { start, consume };
