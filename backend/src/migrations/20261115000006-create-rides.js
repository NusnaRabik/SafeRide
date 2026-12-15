'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('rides', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: false,
        references: { model: 'users', key: 'id' }, onDelete: 'CASCADE',
      },
      device_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'devices', key: 'id' }, onDelete: 'SET NULL',
      },
      status: { type: Sequelize.ENUM('ACTIVE', 'COMPLETED'), allowNull: false, defaultValue: 'ACTIVE' },
      started_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      ended_at: { type: Sequelize.DATE, allowNull: true },
      duration_s: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
      distance_km: { type: Sequelize.DECIMAL(8, 2), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('rides', ['user_id', 'started_at']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('rides');
  },
};
