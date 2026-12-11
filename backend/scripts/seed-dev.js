require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const { sequelize, User, UserSetting, Device, EmergencyContact } = require('../src/models');