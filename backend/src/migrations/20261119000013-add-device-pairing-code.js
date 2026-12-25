'use strict';

// A short secret printed on the helmet's label. Helmet ids like SR-0001 are guessable, so when a
// helmet has a pairing code, pairing needs it too (physical access to the helmet).
// NULL = no code needed (e.g. the seeded demo helmet).
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('devices', 'pairing_code', { type: Sequelize.STRING(20), allowNull: true });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn('devices', 'pairing_code');
  },
};
