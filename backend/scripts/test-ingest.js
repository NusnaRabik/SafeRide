// Pushes a fake helmet reading straight into the database (no Firebase needed).
// Usage:  npm run test:ingest            -> accident
//         node scripts/test-ingest.js cancel
require('dotenv').config({ quiet: true });
const { sequelize } = require('../src/models');
const { ingestReading } = require('../src/services/readingService');

const kind = (process.argv[2] || 'accident').toLowerCase();
const samples = {
  accident: { Latitude: 7.35143, Longitude: 80.57294, Status: 'ACCIDENT DETECTED' },
  sos: { lat: 7.3514, lng: 80.5729, type: 'SOS', speedKmh: 0 },
  cancel: { type: 'CANCEL' },
};

(async () => {
  const data = samples[kind];
  if (!data) throw new Error(`Unknown kind "${kind}". Use: ${Object.keys(samples).join(', ')}`);
  const result = await ingestReading({ deviceUid: process.env.DEFAULT_DEVICE_UID || 'SR-0001', data });
  console.log({
    reading: result.reading.id,
    type: result.reading.eventType,
    incident: result.incident ? `#${result.incident.id} (${result.incident.status})` : null,
    createdNewIncident: result.created,
  });
  await sequelize.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
