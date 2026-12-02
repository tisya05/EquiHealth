// Extends app.json with EAS Update settings.
//
// Updates are matched to app binaries by "runtimeVersion":
// - Installed builds (dev, preview, production) use the app version, so a new
//   native build is needed whenever "version" in app.json changes.
// - Expo Go only loads updates whose runtime is "exposdk:<SDK version>".
//   `npm run update:expo-go` sets EXPO_GO_UPDATE=1 to publish one of those.
//   Those updates go to their own branch, so installed builds never get them.
const { version: expoVersion } = require('expo/package.json');

module.exports = ({ config }) => {
  const sdkMajor = expoVersion.split('.')[0];
  return {
    ...config,
    runtimeVersion: process.env.EXPO_GO_UPDATE ? `exposdk:${sdkMajor}.0.0` : { policy: 'appVersion' },
    updates: {
      url: `https://u.expo.dev/${config.extra.eas.projectId}`
    }
  };
};
