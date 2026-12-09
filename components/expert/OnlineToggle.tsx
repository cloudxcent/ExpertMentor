import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { themedStyles, tc } from '../../utils/theme';

/**
 * Expert availability switch. Online experts are shown as available to clients
 * (green dot in listings and chat); offline experts still keep their profile.
 */
export default function OnlineToggle() {
  const uid = auth.currentUser?.uid;
  const [online, setOnline] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => setOnline(!!snap.data()?.isOnline),
      () => setOnline(false)
    );
  }, [uid]);

  const change = async (next: boolean) => {
    if (!uid || saving) return;
    setSaving(true);
    setError('');
    setOnline(next); // feels instant; the listener confirms it
    try {
      await setDoc(doc(db, 'profiles', uid), { isOnline: next, lastSeenAt: new Date().toISOString() }, { merge: true });
    } catch (e) {
      console.error('[OnlineToggle] Could not update status:', e);
      setOnline(!next);
      setError('Couldn’t update your status. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, online && styles.cardOnline]}>
      <View style={[styles.dot, online ? styles.dotOnline : styles.dotOffline]} />
      <View style={styles.body}>
        <Text style={styles.title}>{online ? 'You’re online' : 'You’re offline'}</Text>
        <Text style={styles.subtitle}>
          {online ? 'Clients can see you’re available for chats and calls.' : 'Go online when you’re ready to take clients.'}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      {online === null ? (
        <ActivityIndicator color={tc('#2563EB')} />
      ) : (
        <Switch
          value={online}
          onValueChange={change}
          disabled={saving}
          trackColor={{ false: tc('#CBD5E1'), true: '#86EFAC' }}
          thumbColor={online ? '#16A34A' : '#F8FAFC'}
          accessibilityLabel="Available for clients"
        />
      )}
    </View>
  );
}

const styles = themedStyles({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  cardOnline: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotOnline: { backgroundColor: '#22C55E' },
  dotOffline: { backgroundColor: '#94A3B8' },
  body: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  subtitle: { fontSize: 12.5, color: '#64748B', marginTop: 2, lineHeight: 18 },
  error: { fontSize: 12.5, color: '#B91C1C', marginTop: 4 },
});
