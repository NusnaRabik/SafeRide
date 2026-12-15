'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('incident_events', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      incident_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: false,
        references: { model: 'incidents', key: 'id' }, onDelete: 'CASCADE',
      },
      type: { type: Sequelize.STRING(50), allowNull: false }, // e.g. DETECTED, RIDER_CONFIRMED_SAFE, CONTACTS_NOTIFIED
      actor: { type: Sequelize.ENUM('SYSTEM', 'DEVICE', 'RIDER', 'CONTACT'), allowNull: false, defaultValue: 'SYSTEM' },
      meta: { type: Sequelize.JSON, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('incident_events', ['incident_id', 'created_at']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('incident_events');
  },
};
