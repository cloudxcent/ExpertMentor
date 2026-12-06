import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { auth, db } from '../config/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { INTRO_SEEN_KEY } from '../utils/introStorage';
import { canUseApp } from '../utils/authService';
import { isPendingDeletion } from '../utils/accountDeletion';
import { useThemeRefresh, themedStyles, tc } from '../utils/theme';

export default function IndexScreen() {
  useThemeRefresh();
  const [redirectTo, setRedirectTo] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    console.log('[Index] ===== INDEX SCREEN MOUNTED =====');

    // Listen to Firebase auth state
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!mounted) {
        console.log('[Index] Component unmounted, skipping redirect');
        return;
      }

      try {
        console.log('[Index] Checking authentication status...');
        console.log('[Index] Firebase user:', user ? user.email : null);

        if (!user) {
          // First launch shows the intro slides; afterwards go straight to login.
          const seenIntro = await AsyncStorage.getItem(INTRO_SEEN_KEY);
          console.log('[Index] ✗ No Firebase user, seenIntro:', !!seenIntro);
          setRedirectTo(seenIntro ? '/(auth)/login' : '/(auth)/welcome');
          return;
        }

        // Check if profile exists in Firestore
        const profileRef = doc(db, 'profiles', user.uid);
        const profileSnap = await getDoc(profileRef);
        console.log('[Index] Profile exists in Firestore:', profileSnap.exists());

        // A profile document is created at sign-in; it can use the app once onboarding is done or skipped.
        if (profileSnap.exists() && isPendingDeletion(profileSnap.data())) {
          setRedirectTo('/(auth)/reactivate-account');
        } else if (profileSnap.exists() && canUseApp(profileSnap.data())) {
          console.log('[Index] ✓ User authenticated + profile, redirecting to tabs');
          setRedirectTo('/(tabs)');
        } else {
          console.log('[Index] ✗ User authenticated but no profile, redirecting to user-type-selection');
          setRedirectTo('/(auth)/user-type-selection');
        }
      } catch (error) {
        console.error('[Index] Exception checking auth:', error);
        if (mounted) {
          console.log('[Index] Redirecting to login due to error');
          setRedirectTo('/(auth)/login');
        }
      }
    });

    return () => {
      console.log('[Index] ===== INDEX SCREEN UNMOUNTING =====');
      mounted = false;
      unsubscribe();
    };
  }, []);

  if (!redirectTo) {
    console.log('[Index] Still loading, showing spinner');
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={tc("#2563EB")} />
      </View>
    );
  }

  console.log('[Index] ===== REDIRECTING TO:', redirectTo, '=====');
  return <Redirect href={redirectTo as any} />;
}

const styles = themedStyles({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
