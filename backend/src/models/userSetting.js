const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'UserSetting',
    {
      userId: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true },
      emergencyAlerts: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      rideNotifications: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    { tableName: 'user_settings', underscored: true }
  );
