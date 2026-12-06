// Extends app.json. Adds the native sign-in plugins, and only turns on the
// Firebase native plugins once their config files are in the project root,
// so builds keep working until those files are added.
const fs = require('fs');
const path = require('path');

const exists = (file) => fs.existsSync(path.join(__dirname, file));

module.exports = ({ config }) => {
  const androidFirebase = exists('google-services.json');
  const iosFirebase = exists('GoogleService-Info.plist');
  const plugins = [...(config.plugins || [])];

  // Sign in with Apple (iOS).
  plugins.push('expo-apple-authentication');

  // Native Firebase Auth: used for SMS OTP on Android/iOS.
  if (androidFirebase || iosFirebase) {
    plugins.push('@react-native-firebase/app', '@react-native-firebase/auth');
    plugins.push(['expo-build-properties', { ios: { useFrameworks: 'static' } }]);
  }

  // Native Google Sign-In. On iOS it needs the reversed client ID as a URL scheme,
  // read from GoogleService-Info.plist or given explicitly.
  if (iosFirebase) {
    plugins.push('@react-native-google-signin/google-signin');
  } else if (process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME) {
    plugins.push([
      '@react-native-google-signin/google-signin',
      { iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME },
    ]);
  }

  return {
    ...config,
    plugins,
    android: {
      ...config.android,
      ...(androidFirebase ? { googleServicesFile: './google-services.json' } : {}),
    },
    ios: {
      ...config.ios,
      usesAppleSignIn: true,
      ...(iosFirebase ? { googleServicesFile: './GoogleService-Info.plist' } : {}),
    },
  };
};
