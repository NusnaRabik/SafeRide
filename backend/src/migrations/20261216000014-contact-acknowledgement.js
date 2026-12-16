'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('notifications', 'acknowledged_at', {
      type: Sequelize.DATE, allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn('notifications', 'acknowledged_at');
  },
};
