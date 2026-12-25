const { Sequelize } = require('sequelize');
const config = require('../config/config')[process.env.NODE_ENV || 'development'];

const sequelize = new Sequelize(config.database, config.username, config.password, config);

const User = require('./user')(sequelize);
const UserSetting = require('./userSetting')(sequelize);
const Device = require('./device')(sequelize);
const EmergencyContact = require('./emergencyContact')(sequelize);
const DeviceToken = require('./deviceToken')(sequelize);
const Ride = require('./ride')(sequelize);
const Incident = require('./incident')(sequelize);
const DeviceReading = require('./deviceReading')(sequelize);
const IncidentEvent = require('./incidentEvent')(sequelize);
const Notification = require('./notification')(sequelize);

// ---- Associations (foreign keys are created by the migrations, not by sync()) ----
User.hasOne(UserSetting, { foreignKey: 'userId', as: 'settings' });
UserSetting.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(Device, { foreignKey: 'userId', as: 'devices' });
Device.belongsTo(User, { foreignKey: 'userId', as: 'owner' });

User.hasMany(EmergencyContact, { foreignKey: 'userId', as: 'contacts' });
EmergencyContact.belongsTo(User, { foreignKey: 'userId', as: 'owner' });
EmergencyContact.belongsTo(User, { foreignKey: 'linkedUserId', as: 'linkedUser' });

User.hasMany(DeviceToken, { foreignKey: 'userId', as: 'tokens' });
DeviceToken.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(Ride, { foreignKey: 'userId', as: 'rides' });
Ride.belongsTo(User, { foreignKey: 'userId' });
Device.hasMany(Ride, { foreignKey: 'deviceId', as: 'rides' });
Ride.belongsTo(Device, { foreignKey: 'deviceId', as: 'device' });

User.hasMany(Incident, { foreignKey: 'userId', as: 'incidents' });
Incident.belongsTo(User, { foreignKey: 'userId', as: 'rider' });
Device.hasMany(Incident, { foreignKey: 'deviceId', as: 'incidents' });
Incident.belongsTo(Device, { foreignKey: 'deviceId', as: 'device' });
Ride.hasMany(Incident, { foreignKey: 'rideId', as: 'incidents' });
Incident.belongsTo(Ride, { foreignKey: 'rideId', as: 'ride' });

Incident.hasMany(DeviceReading, { foreignKey: 'incidentId', as: 'readings' });
DeviceReading.belongsTo(Incident, { foreignKey: 'incidentId', as: 'incident' });

Incident.hasMany(IncidentEvent, { foreignKey: 'incidentId', as: 'events' });
IncidentEvent.belongsTo(Incident, { foreignKey: 'incidentId' });

Incident.hasMany(Notification, { foreignKey: 'incidentId', as: 'notifications' });
Notification.belongsTo(Incident, { foreignKey: 'incidentId' });
Notification.belongsTo(User, { foreignKey: 'recipientUserId', as: 'recipient' });
Notification.belongsTo(EmergencyContact, { foreignKey: 'contactId', as: 'contact' });

module.exports = {
  sequelize,
  Sequelize,
  User,
  UserSetting,
  Device,
  EmergencyContact,
  DeviceToken,
  Ride,
  Incident,
  DeviceReading,
  IncidentEvent,
  Notification,
};
