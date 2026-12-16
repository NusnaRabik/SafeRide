const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Notification',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      incidentId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      recipientUserId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      contactId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      channel: { type: DataTypes.ENUM('PUSH'), allowNull: false, defaultValue: 'PUSH' },
      status: { type: DataTypes.ENUM('QUEUED', 'SENT', 'FAILED'), allowNull: false, defaultValue: 'QUEUED' },
      fcmMessageId: { type: DataTypes.STRING(255) },
      error: { type: DataTypes.STRING(500) },
      sentAt: { type: DataTypes.DATE },
      readAt: { type: DataTypes.DATE },
      acknowledgedAt: { type: DataTypes.DATE },
    },
    { tableName: 'notifications', underscored: true }
  );
