// Native Firebase (@react-native-firebase) needs google-services.json (Android)
// / GoogleService-Info.plist (iOS) in the project root. Without it the native
// SDK can stop the app at launch, so it is only linked once the file is added
// (app.config.js adds its config plugins under the same condition).
const fs = require('fs');
const path = require('path');

const has = (file) => fs.existsSync(path.join(__dirname, file));
const android = has('google-services.json');
const ios = has('GoogleService-Info.plist');

const firebase = () => ({
  platforms: {
    ...(android ? {} : { android: null }),
    ...(ios ? {} : { ios: null }),
  },
});

module.exports = {
  dependencies: android && ios
    ? {}
    : {
        '@react-native-firebase/app': firebase(),
        '@react-native-firebase/auth': firebase(),
      },
};
