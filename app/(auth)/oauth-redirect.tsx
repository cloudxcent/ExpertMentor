import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { authColors } from '../../components/auth/theme';
import { useThemeRefresh, themedStyles } from '../../utils/theme';

// Where Microsoft sends the browser back to (expertmentor://oauth-redirect, or
// /oauth-redirect on web). On web this hands the result to the login page and
// closes the popup; on a phone the sign-in code has already picked up the
// result, so we just step back to the screen underneath.
export default function OAuthRedirectScreen() {
  useThemeRefresh();
  useEffect(() => {
    // Runs in the browser only (never during server rendering).
    WebBrowser.maybeCompleteAuthSession();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }, 800);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={styles.container}>
      <ActivityIndicator color={authColors.primary} />
    </View>
  );
}

const styles = themedStyles({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: authColors.background },
});
