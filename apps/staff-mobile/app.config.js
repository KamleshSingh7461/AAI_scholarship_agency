const fs = require('node:fs');
const path = require('node:path');

/**
 * Everything fixed is in app.json. This adds the Firebase file that Android push needs, once there is one: from the EAS
 * file variable GOOGLE_SERVICES_JSON, or a local google-services.json (git-ignored, because this repository is public).
 * A build that talks to a test server on the office network (http) also asks iOS for that; the live build never does.
 */
module.exports = ({ config: base }) => {
  const config = /^http:/.test(process.env.EXPO_PUBLIC_API_URL ?? '')
    ? { ...base, ios: { ...base.ios, infoPlist: { ...base.ios.infoPlist, NSAppTransportSecurity: { NSAllowsLocalNetworking: true }, NSLocalNetworkUsageDescription: 'Connects to the test server on your office network.' } } }
    : base;
  const local = path.join(__dirname, 'google-services.json');
  const file = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? local : undefined);
  return file ? { ...config, android: { ...config.android, googleServicesFile: file } } : config;
};
