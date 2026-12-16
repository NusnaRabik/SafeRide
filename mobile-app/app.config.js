const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const file = path.join(__dirname, 'google-services.json');
  if (!fs.existsSync(file)) return config;
  const services = JSON.parse(fs.readFileSync(file, 'utf8'));
  const packageName = process.env.SAFERIDE_ANDROID_PACKAGE || services.client?.[0]?.client_info?.android_client_info?.package_name;
  if (!packageName || services.project_info?.project_id !== 'saferide-60b37') {
    throw new Error('Check the SafeRide Android Firebase configuration.');
  }
  return {
    ...config,
    android: { ...config.android, package: packageName, googleServicesFile: './google-services.json' },
  };
};
