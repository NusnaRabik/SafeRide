const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Device',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      deviceUid: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      name: { type: DataTypes.STRING(100) },
      firmwareVersion: { type: DataTypes.STRING(30) },
      batteryPercent: { type: DataTypes.TINYINT.UNSIGNED },
      lastSeenAt: { type: DataTypes.DATE },
      pairedAt: { type: DataTypes.DATE },
      pairingCode: { type: DataTypes.STRING(20), allowNull: true },
    },
    { tableName: 'devices', underscored: true }
  );
