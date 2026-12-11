require('dotenv').config({ quiet: true });
const { sequelize } = require('../src/models');
const { ingestReading } = require('../src/services/readingService');

const kind = (process.argv[2] || 'accident').toLowerCase();
const samples = {
  accident: { Latitude: 7.35143, Longitude: 80.57294, Status: 'ACCIDENT DETECTED' },
  sos: { lat: 7.3514, lng: 80.5729, type: 'SOS', speedKmh: 0 },
  cancel: { type: 'CANCEL' },
};