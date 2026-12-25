const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'DeviceToken',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      fcmToken: { type: DataTypes.STRING(255), allowNull: false, unique: true },
      platform: { type: DataTypes.ENUM('android', 'ios'), allowNull: false, defaultValue: 'android' },
      lastUsedAt: { type: DataTypes.DATE },
    },
    { tableName: 'device_tokens', underscored: true }
  );
