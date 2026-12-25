require('dotenv').config({ quiet: true });
const app = require('./app');
const { sequelize } = require('./models');

const PORT = process.env.PORT || 4000;

async function start() {
  await sequelize.authenticate();
  console.log('MySQL connected');

  // Always on: alerts contacts if a rider never answers an accident warning
  require('./workers/incidentTimer').start();

  if (process.env.FIREBASE_LISTENER_ENABLED === 'true') {
    const startListener = () => {
      try {
        require('./workers/firebaseListener').start();
      } catch (error) {
        console.error('[firebase] listener unavailable, retrying in 30s:', error.message);
        setTimeout(startListener, 30000).unref();
      }
    };
    startListener();
  } else {
    console.log('Firebase listener disabled (set FIREBASE_LISTENER_ENABLED=true to enable)');
  }

  app.listen(PORT, () => console.log(`SafeRide API listening on port ${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
