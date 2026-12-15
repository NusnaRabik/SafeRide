'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('devices', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      // null until a rider pairs the helmet
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'users', key: 'id' }, onDelete: 'SET NULL',
      },
      // Same id the helmet uses in Firebase, e.g. 'SR-0001'
      device_uid: { type: Sequelize.STRING(50), allowNull: false, unique: true },
      name: { type: Sequelize.STRING(100), allowNull: true },
      firmware_version: { type: Sequelize.STRING(30), allowNull: true },
      battery_percent: { type: Sequelize.TINYINT.UNSIGNED, allowNull: true },
      last_seen_at: { type: Sequelize.DATE, allowNull: true },
      paired_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('devices', ['user_id']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('devices');
  },
};
