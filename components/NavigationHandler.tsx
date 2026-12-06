import { useEffect, useState, useRef } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from './AuthWrapper';
import { db } from '../config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { canUseApp } from '../utils/authService';
import { useThemeRefresh } from '../utils/theme';

/**
 * This component listens to auth state changes and handles navigation
 * It runs at the app level and redirects whenever auth state changes
 */
const PUBLIC_ROUTES = ['terms-conditions', 'privacy-policy'];

export default function NavigationHandler() {
  useThemeRefresh();
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  // null = not checked yet; don't redirect on a guess.
  const [profileComplete, setProfileComplete] = useState<boolean | null>(null);
  const profileCheckIntervalRef = useRef<any>(null);

  // Set up periodic profile check when user is logged in
  useEffect(() => {
    if (!user) {
      // User logged out, clear interval
      if (profileCheckIntervalRef.current) {
        clearInterval(profileCheckIntervalRef.current);
        profileCheckIntervalRef.current = null;
      }
      setProfileComplete(null);
      return;
    }

    // User is logged in, set up periodic check
    const checkProfile = async () => {
      try {
        const profileRef = doc(db, 'profiles', user.uid);
        const profileSnap = await getDoc(profileRef);
        if (profileSnap.exists()) {
          // "Complete" here means allowed into the app: onboarding finished or skipped.
          const isComplete = canUseApp(profileSnap.data());
          if (isComplete !== profileComplete) {
            console.log('[NavigationHandler] Profile status changed: profileComplete =', isComplete);
            setProfileComplete(isComplete);
          }
        } else {
          if (profileComplete !== false) {
            console.log('[NavigationHandler] Profile no longer exists');
            setProfileComplete(false);
          }
        }
      } catch (error) {
        console.error('[NavigationHandler] Error checking profile:', error);
      }
    };

    // Check immediately
    checkProfile();

    // Then check every 500ms while in auth group (to catch profile completion)
    const inAuthGroup = segments[0] === '(auth)';
    if (inAuthGroup) {
      profileCheckIntervalRef.current = setInterval(checkProfile, 500);
    }

    return () => {
      if (profileCheckIntervalRef.current) {
        clearInterval(profileCheckIntervalRef.current);
        profileCheckIntervalRef.current = null;
      }
    };
  }, [user, segments, profileComplete]);

  useEffect(() => {
    console.log('[NavigationHandler] useEffect triggered - user:', user?.email || 'null', 'loading:', isLoading, 'profileComplete:', profileComplete);

    if (isLoading) {
      console.log('[NavigationHandler] Still loading, skipping navigation');
      return;
    }

    const checkAuthAndNavigate = async () => {
      const inAuthGroup = segments[0] === '(auth)';
      // app/index.tsx decides the first screen itself; legal pages are readable while signed out.
      const atRoot = (segments as string[]).length === 0;
      const isPublic = PUBLIC_ROUTES.includes(segments[0] as string);
      console.log('[NavigationHandler] ✓ Loading complete - Current segment:', segments[0], 'inAuthGroup:', inAuthGroup);
      console.log('[NavigationHandler] ✓ Current user:', user?.email || 'null', 'profileComplete:', profileComplete);

      if (!user) {
        // User is logged out
        console.log('[NavigationHandler] ✓ User logged out, should redirect to login');
        if (!inAuthGroup && !atRoot && !isPublic) {
          console.log('[NavigationHandler] Calling router.replace("/(auth)/login")');
          try {
            router.replace('/(auth)/login');
            console.log('[NavigationHandler] ✓ Navigation to login initiated');
          } catch (err) {
            console.error('[NavigationHandler] Navigation failed:', err);
          }
        }
        return;
      }

      // User is logged in
      console.log('[NavigationHandler] ✓ User logged in');
      
      if (inAuthGroup) {
        // In auth group, need to check if profile is complete
        // profile-setup is also used by signed-in users adding the expert role, so let them stay.
        if (profileComplete && (segments as string[])[1] !== 'profile-setup') {
          console.log('[NavigationHandler] User in auth with complete profile, navigating to /(tabs)');
          try {
            router.replace('/(tabs)');
            console.log('[NavigationHandler] ✓ Navigation to tabs initiated');
          } catch (err) {
            console.error('[NavigationHandler] Navigation to tabs failed:', err);
          }
        } else {
          console.log('[NavigationHandler] User in auth with incomplete profile, should stay in user-type-selection');
        }
      } else if (!atRoot && !isPublic && profileComplete === false) {
        // In main app but profile is not complete - shouldn't happen but redirect to user-type-selection
        console.log('[NavigationHandler] User in tabs but profile incomplete, redirecting to user-type-selection');
        router.replace('/(auth)/user-type-selection');
      }
    };

    checkAuthAndNavigate();
  }, [user, isLoading, profileComplete, segments, router]);

  return null;
}
