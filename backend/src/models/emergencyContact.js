const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'EmergencyContact',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      name: { type: DataTypes.STRING(100), allowNull: false },
      phone: { type: DataTypes.STRING(20), allowNull: false },
      relationship: { type: DataTypes.STRING(50) },
      priority: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 1 },
      linkedUserId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    },
    { tableName: 'emergency_contacts', underscored: true }
  );
