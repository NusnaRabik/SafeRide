// Creates a test rider, a paired helmet (SR-0001) and two emergency contacts.
// Safe to run more than once.  Usage: npm run seed:dev
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const { sequelize, User, UserSetting, Device, EmergencyContact } = require('../src/models');

(async () => {
  const [user] = await User.findOrCreate({
    where: { email: 'rider@saferide.test' },
    defaults: {
      name: 'Test Rider',
      phone: '+94771234567',
      passwordHash: await bcrypt.hash('Password123!', 12),
    },
  });
  await UserSetting.findOrCreate({ where: { userId: user.id } });

  const [device] = await Device.findOrCreate({
    where: { deviceUid: process.env.DEFAULT_DEVICE_UID || 'SR-0001' },
    defaults: { name: 'SafeRide Helmet', pairedAt: new Date() },
  });
  await device.update({ userId: user.id, pairedAt: device.pairedAt || new Date() });

  await EmergencyContact.findOrCreate({
    where: { userId: user.id, phone: '+94711111111' },
    defaults: { name: 'Mom', relationship: 'Mother', priority: 1 },
  });
  await EmergencyContact.findOrCreate({
    where: { userId: user.id, phone: '+94722222222' },
    defaults: { name: 'Emergency Contact 2', relationship: 'Friend', priority: 2 },
  });

  console.log('Seeded. Login: rider@saferide.test / Password123!   Helmet:', device.deviceUid);
  await sequelize.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
