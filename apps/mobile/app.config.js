const fs = require('node:fs');
const path = require('node:path');
const baseConfig = require('./app.json');

/** @type {() => import('expo/config').ExpoConfig} */
module.exports = () => {
  const expoConfig = {
    ...baseConfig.expo,
    android: {
      ...baseConfig.expo.android,
    },
  };

  const envGoogleServices = process.env.GOOGLE_SERVICES_JSON?.trim();
  const localGoogleServicesPath = path.join(__dirname, 'google-services.json');

  if (envGoogleServices) {
    expoConfig.android.googleServicesFile = envGoogleServices;
  } else if (fs.existsSync(localGoogleServicesPath)) {
    expoConfig.android.googleServicesFile = './google-services.json';
  }

  return expoConfig;
};
