const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'Ride',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      deviceId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      status: { type: DataTypes.ENUM('ACTIVE', 'COMPLETED'), allowNull: false, defaultValue: 'ACTIVE' },
      startedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      endedAt: { type: DataTypes.DATE },
      durationS: { type: DataTypes.INTEGER.UNSIGNED },
      distanceKm: { type: DataTypes.DECIMAL(8, 2) },
      startLat: { type: DataTypes.DOUBLE },
      startLng: { type: DataTypes.DOUBLE },
      endLat: { type: DataTypes.DOUBLE },
      endLng: { type: DataTypes.DOUBLE },
      startLabel: { type: DataTypes.STRING(150) },
      endLabel: { type: DataTypes.STRING(150) },
    },
    { tableName: 'rides', underscored: true }
  );
