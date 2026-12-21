const fs = require('node:fs');
const path = require('node:path');

/**
 * Everything fixed is in app.json. This adds the Firebase file that Android push needs, once there is one: from the EAS
 * file variable GOOGLE_SERVICES_JSON, or a local google-services.json (git-ignored, because this repository is public).
 */
module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const file = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? local : undefined);
  return file ? { ...config, android: { ...config.android, googleServicesFile: file } } : config;
};
