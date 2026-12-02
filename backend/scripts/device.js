// Manage helmets from the command line (there is no admin screen).
//   npm run device -- add SR-0002          create a helmet; prints the pairing code for its label
//   npm run device -- add SR-0002 --no-code  create without a pairing code
//   npm run device -- list                 show every helmet and who owns it
//   npm run device -- release SR-0001      unpair a helmet (so someone else can pair it)
require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const { sequelize, Device, User } = require('../src/models');

// no 0/O/1/I: easy to read off a label
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join('');

(async () => {
  const [cmd, uid, flag] = process.argv.slice(2);

  if (cmd === 'add' && uid) {
    const existing = await Device.findOne({ where: { deviceUid: uid } });
    if (existing) {
      console.log(`${uid} already exists (id ${existing.id}). Use "list" to see it.`);
    } else {
      const code = flag === '--no-code' ? null : newCode();
      await Device.create({ deviceUid: uid, pairingCode: code, name: 'SafeRide Helmet' });
      console.log(`Created ${uid}.` + (code ? ` Pairing code: ${code}   (print it on the helmet label)` : ' No pairing code.'));
    }
  } else if (cmd === 'list') {
    const devices = await Device.findAll({ include: [{ model: User, as: 'owner', attributes: ['name'] }], order: [['id', 'ASC']] });
    devices.forEach((d) =>
      console.log(`${String(d.id).padEnd(3)} ${d.deviceUid.padEnd(14)} owner: ${d.owner ? d.owner.name : '(unpaired)'}   code: ${d.pairingCode || '(none)'}   last seen: ${d.lastSeenAt || 'never'}`)
    );
    if (!devices.length) console.log('No helmets yet. Create one with: npm run device -- add SR-0001');
  } else if (cmd === 'release' && uid) {
    const d = await Device.findOne({ where: { deviceUid: uid } });
    if (!d) console.log(`${uid} not found.`);
    else {
      await d.update({ userId: null, pairedAt: null });
      console.log(`${uid} is now unpaired.`);
    }
  } else {
    console.log('Usage: npm run device -- add <UID> [--no-code] | list | release <UID>');
  }
  await sequelize.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
