'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('incidents', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: false,
        references: { model: 'users', key: 'id' }, onDelete: 'CASCADE',
      },
      ride_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'rides', key: 'id' }, onDelete: 'SET NULL',
      },
      device_id: {
        type: Sequelize.INTEGER.UNSIGNED, allowNull: true,
        references: { model: 'devices', key: 'id' }, onDelete: 'SET NULL',
      },
      // Firebase push key of the event. UNIQUE so the same event is never processed twice.
      firebase_event_id: { type: Sequelize.STRING(100), allowNull: true, unique: true },
      trigger: { type: Sequelize.ENUM('AUTO', 'MANUAL_SOS'), allowNull: false, defaultValue: 'AUTO' },
      // DETECTED -> AWAITING_RIDER -> CANCELLED_SAFE | NOTIFIED -> RESOLVED
      status: {
        type: Sequelize.ENUM('DETECTED', 'AWAITING_RIDER', 'CANCELLED_SAFE', 'NOTIFIED', 'RESOLVED'),
        allowNull: false, defaultValue: 'DETECTED',
      },
      detected_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      responded_at: { type: Sequelize.DATE, allowNull: true },
      notified_at: { type: Sequelize.DATE, allowNull: true },
      lat: { type: Sequelize.DOUBLE, allowNull: true },
      lng: { type: Sequelize.DOUBLE, allowNull: true },
      accuracy: { type: Sequelize.FLOAT, allowNull: true },
      speed_kmh: { type: Sequelize.FLOAT, allowNull: true },
      address: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('incidents', ['user_id', 'detected_at']);
    await queryInterface.addIndex('incidents', ['device_id', 'status']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('incidents');
  },
};
