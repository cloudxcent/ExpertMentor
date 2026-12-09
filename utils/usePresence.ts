import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';

/**
 * Live online status of a user (the `isOnline` flag an expert sets with the
 * dashboard switch). Updates the moment it changes, so clients never see a
 * stale "Online".
 */
export function useIsOnline(userId: string | null | undefined, initial = false): boolean {
  const [online, setOnline] = useState(initial);

  useEffect(() => {
    if (!userId) {
      setOnline(false);
      return;
    }
    return onSnapshot(
      doc(db, 'profiles', userId),
      (snap) => setOnline(!!snap.data()?.isOnline),
      () => setOnline(false)
    );
  }, [userId]);

  return online;
}
