'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('notifications', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      incident_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: false,
        references: { model: 'incidents', key: 'id' }, onDelete: 'CASCADE',
      },
      recipient_user_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'users', key: 'id' }, onDelete: 'SET NULL',
      },
      contact_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'emergency_contacts', key: 'id' }, onDelete: 'SET NULL',
      },
      channel: { type: Sequelize.ENUM('PUSH'), allowNull: false, defaultValue: 'PUSH' },
      status: { type: Sequelize.ENUM('QUEUED', 'SENT', 'FAILED'), allowNull: false, defaultValue: 'QUEUED' },
      fcm_message_id: { type: Sequelize.STRING(255), allowNull: true },
      error: { type: Sequelize.STRING(500), allowNull: true },
      sent_at: { type: Sequelize.DATE, allowNull: true },
      read_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('notifications', ['incident_id']);
    await queryInterface.addIndex('notifications', ['recipient_user_id', 'read_at']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('notifications');
  },
};
