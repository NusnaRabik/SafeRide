'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('device_readings', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      device_uid: { type: Sequelize.STRING(50), allowNull: false },
      // Firebase push key (null for the current single-node structure)
      firebase_key: { type: Sequelize.STRING(100), allowNull: true },
      event_type: { type: Sequelize.ENUM('ACCIDENT', 'SOS', 'CANCEL', 'OTHER'), allowNull: false, defaultValue: 'OTHER' },
      status_text: { type: Sequelize.STRING(100), allowNull: true },
      lat: { type: Sequelize.DOUBLE, allowNull: true },
      lng: { type: Sequelize.DOUBLE, allowNull: true },
      speed_kmh: { type: Sequelize.FLOAT, allowNull: true },
      accel_peak_g: { type: Sequelize.FLOAT, allowNull: true },
      gyro_peak_dps: { type: Sequelize.FLOAT, allowNull: true },
      tilt_change: { type: Sequelize.FLOAT, allowNull: true },
      grip_left: { type: Sequelize.BOOLEAN, allowNull: true },
      grip_right: { type: Sequelize.BOOLEAN, allowNull: true },
      // The full original Firebase object, so nothing the helmet sends is ever lost
      payload: { type: Sequelize.JSON, allowNull: false },
      device_ts: { type: Sequelize.DATE, allowNull: true },
      received_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      incident_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'incidents', key: 'id' }, onDelete: 'SET NULL',
      },
    });
    await queryInterface.addConstraint('device_readings', {
      fields: ['device_uid', 'firebase_key'], type: 'unique', name: 'uq_readings_device_key',
    });
    await queryInterface.addIndex('device_readings', ['device_uid', 'received_at']);
    await queryInterface.addIndex('device_readings', ['incident_id']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('device_readings');
  },
};
