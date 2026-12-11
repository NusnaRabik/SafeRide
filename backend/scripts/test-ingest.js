require('dotenv').config({ quiet: true });
const { sequelize } = require('../src/models');
const { ingestReading } = require('../src/services/readingService');