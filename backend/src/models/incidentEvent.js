const { DataTypes } = require('sequelize');

// Audit trail of an incident's lifecycle
module.exports = (sequelize) =>
  sequelize.define(
    'IncidentEvent',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      incidentId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      type: { type: DataTypes.STRING(50), allowNull: false },
      actor: { type: DataTypes.ENUM('SYSTEM', 'DEVICE', 'RIDER', 'CONTACT'), allowNull: false, defaultValue: 'SYSTEM' },
      meta: { type: DataTypes.JSON },
    },
    { tableName: 'incident_events', underscored: true, updatedAt: false }
  );
