const { DataTypes } = require('sequelize');

module.exports = (sequelize) =>
  sequelize.define(
    'User',
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(100), allowNull: false },
      email: { type: DataTypes.STRING(150), allowNull: true, unique: true },
      phone: { type: DataTypes.STRING(20), allowNull: true, unique: true },
      passwordHash: { type: DataTypes.STRING(255), allowNull: false },
    },
    {
      tableName: 'users',
      underscored: true,
      defaultScope: { attributes: { exclude: ['passwordHash'] } }, // never returned by accident
      scopes: { withPassword: { attributes: { include: ['passwordHash'] } } },
    }
  );
