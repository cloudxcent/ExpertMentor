import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { AlertTriangle, ArrowLeft, Bell, CheckSquare, Clock, EyeOff, RotateCcw, Square, Trash2, Wallet } from 'lucide-react-native';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import GradientHeader from '../components/GradientHeader';
import PageBackground from '../components/PageBackground';
import { signOutEverywhere } from '../utils/authService';
import { DELETION_GRACE_DAYS, DELETION_REASONS, requestAccountDeletion } from '../utils/accountDeletion';
import { useThemeRefresh, themedStyles, tc } from '../utils/theme';

/** Masks contact details for display, e.g. "+91 ••••• 43210" or "ra•••@gmail.com". */
function mask(value?: string) {
  if (!value) return '';
  if (value.includes('@')) {
    const [user, domain] = value.split('@');
    return `${user.slice(0, 2)}•••@${domain}`;
  }
  return `${value.slice(0, 3)} ••••• ${value.slice(-5)}`;
}

export default function DeleteAccountScreen() {
  useThemeRefresh();
  const [profile, setProfile] = useState<any>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    getDoc(doc(db, 'profiles', uid))
      .then((snap) => setProfile(snap.exists() ? snap.data() : {}))
      .catch(() => setProfile({}));
  }, []);

  const balance = Number(profile?.walletBalance || 0);
  const contacts = [mask(profile?.phoneNumber), mask(profile?.email)].filter(Boolean);

  const handleDelete = async () => {
    if (!confirmed || deleting) return;
    setDeleting(true);
    setError('');
    try {
      const scheduledFor = await requestAccountDeletion(reason || undefined);
      await signOutEverywhere();
      router.replace({
        pathname: '/(auth)/login',
        params: { notice: 'deletion-scheduled', until: scheduledFor.toISOString() },
      });
    } catch (e) {
      console.error('[DeleteAccount] request failed:', e);
      setError('We couldn’t delete your account right now. Please check your connection and try again.');
      setDeleting(false);
    }
  };

  const Step = ({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) => (
    <View style={styles.step}>
      <View style={styles.stepIcon}>{icon}</View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepText}>{text}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <SafeAreaView edges={['top']} style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
            <ArrowLeft size={22} color={tc("#FFFFFF")} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Delete account</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </GradientHeader>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>What happens when you delete</Text>
          <Step
            icon={<EyeOff size={18} color={tc("#2563EB")} />}
            title="Deactivated right away"
            text="You’ll be signed out and your profile will be hidden from search and chats."
          />
          <Step
            icon={<RotateCcw size={18} color={tc("#059669")} />}
            title={`${DELETION_GRACE_DAYS} days to change your mind`}
            text="Just log in again with the same mobile number or email and choose Reactivate. Everything will be as you left it."
          />
          <Step
            icon={<Trash2 size={18} color={tc("#DC2626")} />}
            title={`Permanently deleted after ${DELETION_GRACE_DAYS} days`}
            text="Your profile, chats, session history, reviews and wallet are erased and can’t be recovered."
          />
          <Step
            icon={<Bell size={18} color={tc("#F59E0B")} />}
            title="We’ll keep you informed"
            text={`You’ll get an app notification, email and SMS${contacts.length ? ` (${contacts.join(', ')})` : ''} when deletion is scheduled, if you reactivate, and when it’s complete.`}
          />
        </View>

        {balance > 0 && (
          <View style={[styles.card, styles.warningCard]}>
            <View style={styles.warningRow}>
              <Wallet size={20} color={tc("#B45309")} />
              <Text style={styles.warningTitle}>You have ₹{balance.toLocaleString('en-IN')} in your wallet</Text>
            </View>
            <Text style={styles.warningText}>
              Use or withdraw it before your account is permanently deleted. It can’t be refunded afterwards.
            </Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Why are you leaving? (optional)</Text>
          <View style={styles.reasons}>
            {DELETION_REASONS.map((r) => {
              const active = reason === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setReason(active ? null : r)}
                  style={[styles.reason, active && styles.reasonActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.reasonText, active && styles.reasonTextActive]}>{r}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Pressable
          onPress={() => setConfirmed((c) => !c)}
          style={styles.confirmRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: confirmed }}
        >
          {confirmed ? <CheckSquare size={22} color={tc("#DC2626")} /> : <Square size={22} color={tc("#94A3B8")} />}
          <Text style={styles.confirmText}>
            I understand my account will be permanently deleted after {DELETION_GRACE_DAYS} days unless I log in and
            reactivate it.
          </Text>
        </Pressable>

        {error ? (
          <View style={styles.errorRow}>
            <AlertTriangle size={16} color={tc("#DC2626")} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.deleteButton, (!confirmed || deleting) && styles.deleteButtonDisabled]}
          onPress={handleDelete}
          disabled={!confirmed || deleting}
          accessibilityRole="button"
        >
          {deleting ? (
            <ActivityIndicator color={tc("#FFFFFF")} />
          ) : (
            <>
              <Trash2 size={18} color={tc("#FFFFFF")} />
              <Text style={styles.deleteText}>Delete my account</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.keepButton} onPress={() => router.back()} accessibilityRole="button">
          <Clock size={16} color={tc("#2563EB")} />
          <Text style={styles.keepText}>Keep my account</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { paddingBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12 },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 20, fontFamily: 'Inter-Bold', color: '#FFFFFF' },
  content: { padding: 20, paddingTop: 28, paddingBottom: 40, gap: 16 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTitle: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#1F2937', marginBottom: 12 },
  step: { flexDirection: 'row', gap: 12, paddingVertical: 8 },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBody: { flex: 1 },
  stepTitle: { fontSize: 14.5, fontFamily: 'Inter-SemiBold', color: '#1F2937' },
  stepText: { fontSize: 13, fontFamily: 'Inter-Regular', color: '#64748B', marginTop: 2, lineHeight: 19 },
  warningCard: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  warningRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  warningTitle: { flex: 1, fontSize: 14.5, fontFamily: 'Inter-SemiBold', color: '#92400E' },
  warningText: { fontSize: 13, fontFamily: 'Inter-Regular', color: '#92400E', marginTop: 6, lineHeight: 19 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reason: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  reasonActive: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  reasonText: { fontSize: 13, fontFamily: 'Inter-Medium', color: '#334155' },
  reasonTextActive: { color: '#1D4ED8', fontFamily: 'Inter-SemiBold' },
  confirmRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4 },
  confirmText: { flex: 1, fontSize: 13.5, fontFamily: 'Inter-Regular', color: '#334155', lineHeight: 20 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  errorText: { flex: 1, fontSize: 13, fontFamily: 'Inter-Medium', color: '#DC2626' },
  deleteButton: {
    flexDirection: 'row',
    gap: 8,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonDisabled: { backgroundColor: '#FCA5A5' },
  deleteText: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
  keepButton: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  keepText: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#2563EB' },
});
