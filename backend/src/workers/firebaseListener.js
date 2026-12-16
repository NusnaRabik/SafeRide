
const { getFirebase } = require('../config/firebase');
const { getDatabase } = require('firebase-admin/database');
const { ingestReading } = require('../services/readingService');

// Watches the helmet's Firebase node and stores every change in MySQL.
function start() {
  const admin = getFirebase();
  const db = getDatabase(admin.getApp());

  const path = process.env.FIREBASE_ACCIDENT_PATH || 'SafeRide/AccidentAlert';
  const deviceUid = process.env.DEFAULT_DEVICE_UID || 'SR-0001';
  let first = true;

  db.ref(path).on(
    'value',
    async (snap) => {
      // Skip data already present when the server starts.
      if (first) {
        first = false;
        return;
      }

      const data = snap.val();
      if (!data) return;

      try {
        const { reading, incident, created } = await ingestReading({
          deviceUid,
          data,
        });

        console.log(
          `[firebase] reading #${reading.id} stored (${reading.eventType})` +
            (incident ? ` -> incident #${incident.id}${created ? ' CREATED' : ''}` : '')
        );
      } catch (err) {
        console.error('[firebase] failed to ingest reading:', err.message);
      }
    },
    (err) => console.error('[firebase] listener error:', err.message)
  );

  console.log(`Firebase listener watching "${path}" as device ${deviceUid}`);
}

module.exports = { start };
