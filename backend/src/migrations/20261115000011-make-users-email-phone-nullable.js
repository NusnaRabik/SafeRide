'use strict';

// The app signs people up with EITHER an email OR a mobile number, so each may be empty
// (but not both: the API enforces that). The UNIQUE indexes stay; MySQL allows many NULLs.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('users', 'email', { type: Sequelize.STRING(150), allowNull: true });
    await queryInterface.changeColumn('users', 'phone', { type: Sequelize.STRING(20), allowNull: true });
  },
  async down(queryInterface, Sequelize) {
    // Fails if any user has no email or no phone: fill those in first
    await queryInterface.changeColumn('users', 'email', { type: Sequelize.STRING(150), allowNull: false });
    await queryInterface.changeColumn('users', 'phone', { type: Sequelize.STRING(20), allowNull: false });
  },
};
