import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { CalendarClock, RotateCcw } from 'lucide-react-native';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { signOutEverywhere } from '../../utils/authService';
import { daysLeft, formatDeletionDate, purgeDateOf, reactivateAccount } from '../../utils/accountDeletion';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

/** Shown when someone signs in while their account is scheduled for deletion. */
export default function ReactivateAccountScreen() {
  useThemeRefresh();
  const [profile, setProfile] = useState<any>(null);
  const [busy, setBusy] = useState<'reactivate' | 'leave' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      router.replace('/(auth)/login');
      return;
    }
    getDoc(doc(db, 'profiles', uid))
      .then((snap) => setProfile(snap.exists() ? snap.data() : {}))
      .catch(() => setProfile({}));
  }, []);

  const purgeDate = purgeDateOf(profile);
  const remaining = daysLeft(purgeDate);
  const firstName = profile?.name && profile.name !== 'Unknown' ? String(profile.name).split(' ')[0] : '';

  const handleReactivate = async () => {
    setBusy('reactivate');
    setError('');
    try {
      await reactivateAccount();
      router.replace('/(tabs)');
    } catch (e) {
      console.error('[Reactivate] failed:', e);
      setError('We couldn’t reactivate your account. Please check your connection and try again.');
      setBusy(null);
    }
  };

  const handleLeave = async () => {
    setBusy('leave');
    await signOutEverywhere().catch(() => {});
    router.replace('/(auth)/login');
  };

  return (
    <LinearGradient colors={[tc('#EBF4FF', 'bg'), tc('#FFFFFF', 'bg')]} style={styles.flex}>
      <SafeAreaView style={styles.content}>
        {!profile ? (
          <ActivityIndicator size="large" color={tc("#2563EB")} />
        ) : (
          <>
            <View style={styles.iconCircle}>
              <CalendarClock size={40} color={tc("#2563EB")} />
            </View>
            <Text style={styles.title}>Welcome back{firstName ? `, ${firstName}` : ''}</Text>
            <Text style={styles.subtitle}>
              Your account is scheduled for deletion
              {purgeDate ? (
                <>
                  {' '}on <Text style={styles.strong}>{formatDeletionDate(purgeDate)}</Text>
                </>
              ) : null}
              .
            </Text>

            <View style={styles.daysBox}>
              <Text style={styles.daysNumber}>{remaining}</Text>
              <Text style={styles.daysLabel}>{remaining === 1 ? 'day left' : 'days left'} to reactivate</Text>
            </View>

            <Text style={styles.body}>
              Reactivate now to keep your profile, chats, sessions and wallet exactly as they were.
            </Text>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <TouchableOpacity
              style={styles.primary}
              onPress={handleReactivate}
              disabled={!!busy}
              accessibilityRole="button"
            >
              {busy === 'reactivate' ? (
                <ActivityIndicator color={tc("#FFFFFF")} />
              ) : (
                <>
                  <RotateCcw size={18} color={tc("#FFFFFF")} />
                  <Text style={styles.primaryText}>Reactivate my account</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondary} onPress={handleLeave} disabled={!!busy} accessibilityRole="button">
              {busy === 'leave' ? (
                <ActivityIndicator color={tc("#64748B")} />
              ) : (
                <Text style={styles.secondaryText}>Continue with deletion and sign out</Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = themedStyles({
  flex: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: { fontSize: 26, fontFamily: 'Inter-Bold', color: '#1F2937', textAlign: 'center' },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Inter-Regular',
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
  strong: { fontFamily: 'Inter-SemiBold', color: '#1F2937' },
  daysBox: {
    marginTop: 24,
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
  },
  daysNumber: { fontSize: 40, fontFamily: 'Inter-Bold', color: '#1D4ED8' },
  daysLabel: { fontSize: 13.5, fontFamily: 'Inter-Medium', color: '#475569' },
  body: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#64748B',
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 21,
  },
  error: { fontSize: 13, fontFamily: 'Inter-Medium', color: '#DC2626', textAlign: 'center', marginTop: 12 },
  primary: {
    flexDirection: 'row',
    gap: 8,
    alignSelf: 'stretch',
    height: 52,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  primaryText: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
  secondary: { paddingVertical: 16, minHeight: 52, justifyContent: 'center' },
  secondaryText: { fontSize: 14.5, fontFamily: 'Inter-SemiBold', color: '#64748B' },
});
