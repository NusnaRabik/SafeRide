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
});