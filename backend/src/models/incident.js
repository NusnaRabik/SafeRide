const { DataTypes } = require('sequelize');

// Lifecycle: DETECTED -> AWAITING_RIDER -> CANCELLED_SAFE | NOTIFIED -> RESOLVED
const STATUSES = ['DETECTED', 'AWAITING_RIDER', 'CANCELLED_SAFE', 'NOTIFIED', 'RESOLVED'];
const OPEN_STATUSES = ['DETECTED', 'AWAITING_RIDER', 'NOTIFIED'];

module.exports = (sequelize) => {
  const Incident = sequelize.define(
    'Incident',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      rideId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      deviceId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      firebaseEventId: { type: DataTypes.STRING(100), allowNull: true, unique: true },
      trigger: { type: DataTypes.ENUM('AUTO', 'MANUAL_SOS'), allowNull: false, defaultValue: 'AUTO' },
      status: { type: DataTypes.ENUM(...STATUSES), allowNull: false, defaultValue: 'DETECTED' },
      detectedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      respondedAt: { type: DataTypes.DATE },
      notifiedAt: { type: DataTypes.DATE },
      lat: { type: DataTypes.DOUBLE },
      lng: { type: DataTypes.DOUBLE },
      accuracy: { type: DataTypes.FLOAT },
      speedKmh: { type: DataTypes.FLOAT },
      address: { type: DataTypes.STRING(255) },
    },
    { tableName: 'incidents', underscored: true }
  );
  Incident.STATUSES = STATUSES;
  Incident.OPEN_STATUSES = OPEN_STATUSES;
  return Incident;
};
