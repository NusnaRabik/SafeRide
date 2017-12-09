'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('emergency_contacts', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: false,
        references: { model: 'users', key: 'id' }, onDelete: 'CASCADE',
      },
      name: { type: Sequelize.STRING(100), allowNull: false },
      phone: { type: Sequelize.STRING(20), allowNull: false },
      relationship: { type: Sequelize.STRING(50), allowNull: true },
      priority: { type: Sequelize.TINYINT.UNSIGNED, allowNull: false, defaultValue: 1 },
      // The contact's own SafeRide account (found by phone number). Needed to send them a push.
      linked_user_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'users', key: 'id' }, onDelete: 'SET NULL',
      },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('emergency_contacts', ['user_id', 'priority']);
    await queryInterface.addIndex('emergency_contacts', ['phone']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('emergency_contacts');
  },
};
