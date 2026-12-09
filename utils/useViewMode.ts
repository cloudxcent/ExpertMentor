import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { isDualRole, Mode, viewModeOf } from './userMode';

/**
 * Which side of the app the signed-in user is on right now ("client" = Advice
 * mode, "expert" = Expert mode). Follows the profile live, so switching mode
 * on any screen updates the tab bar and screens straight away.
 * `mode` is null until the profile has loaded.
 */
export function useViewMode(): { mode: Mode | null; dualRole: boolean } {
  const [state, setState] = useState<{ mode: Mode | null; dualRole: boolean }>({ mode: null, dualRole: false });

  useEffect(() => {
    let stopProfile: (() => void) | null = null;
    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopProfile?.();
      stopProfile = null;
      if (!user) {
        setState({ mode: null, dualRole: false });
        return;
      }
      stopProfile = onSnapshot(
        doc(db, 'profiles', user.uid),
        (snap) => {
          const data = snap.exists() ? snap.data() : null;
          setState({ mode: viewModeOf(data), dualRole: isDualRole(data) });
        },
        () => setState((s) => ({ ...s, mode: s.mode ?? 'client' }))
      );
    });
    return () => {
      stopProfile?.();
      stopAuth();
    };
  }, []);

  return state;
}
