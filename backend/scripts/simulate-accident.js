// Writes a fake accident to the REAL Firebase node, to test the whole listener path.
// Needs serviceAccountKey.json. Usage: npm run simulate:accident
require('dotenv').config({ quiet: true });
const { getFirebase } = require('../src/config/firebase');

(async () => {
  const db = getFirebase().database();
  const path = process.env.FIREBASE_ACCIDENT_PATH || 'SafeRide/AccidentAlert';
  // Small random change so Firebase always sees a new value
  const jitter = () => (Math.random() - 0.5) * 0.001;
  await db.ref(path).set({
    Latitude: Number((7.35143 + jitter()).toFixed(5)),
    Longitude: Number((80.57294 + jitter()).toFixed(5)),
    Status: 'ACCIDENT DETECTED',
  });
  console.log(`Wrote a fake accident to ${path}`);
  process.exit(0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
