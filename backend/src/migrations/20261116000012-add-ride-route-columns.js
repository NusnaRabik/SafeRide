'use strict';

// The ride history shows where a ride started and ended. Only the two end points are stored
// (no continuous tracking): coordinates for the map link, and a readable place name.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('rides', 'start_lat', { type: Sequelize.DOUBLE, allowNull: true });
    await queryInterface.addColumn('rides', 'start_lng', { type: Sequelize.DOUBLE, allowNull: true });
    await queryInterface.addColumn('rides', 'end_lat', { type: Sequelize.DOUBLE, allowNull: true });
    await queryInterface.addColumn('rides', 'end_lng', { type: Sequelize.DOUBLE, allowNull: true });
    await queryInterface.addColumn('rides', 'start_label', { type: Sequelize.STRING(150), allowNull: true });
    await queryInterface.addColumn('rides', 'end_label', { type: Sequelize.STRING(150), allowNull: true });
  },
  async down(queryInterface) {
    for (const c of ['start_lat', 'start_lng', 'end_lat', 'end_lng', 'start_label', 'end_label']) {
      await queryInterface.removeColumn('rides', c);
    }
  },
};
