require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const { sequelize, Device, User } = require('../src/models');

// no 0/O/1/I: easy to read off a label
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join('');
