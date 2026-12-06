import React, { useState } from 'react';
import {
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Briefcase, CheckCircle2, Circle, Repeat, User, Users } from 'lucide-react-native';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { Mode, roleFields } from '../../utils/userMode';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

type Choice = 'client' | 'expert' | 'both';

const OPTIONS: { id: Choice; title: string; description: string; icon: typeof User; tag?: string }[] = [
  {
    id: 'client',
    title: 'I need advice',
    description: 'Chat or call verified experts and get guidance',
    icon: User,
  },
  {
    id: 'expert',
    title: "I'm an expert",
    description: 'Share your expertise, set your price and earn',
    icon: Briefcase,
  },
  {
    id: 'both',
    title: 'Both',
    description: 'Get advice and offer your expertise with one account',
    icon: Users,
    tag: 'Flexible',
  },
];

const DEFAULT_VIEWS: { id: Mode; title: string; description: string }[] = [
  { id: 'client', title: 'Advice mode', description: 'Find & book experts' },
  { id: 'expert', title: 'Expert mode', description: 'Manage clients & earnings' },
];

export default function UserTypeSelection() {
  useThemeRefresh();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [defaultView, setDefaultView] = useState<Mode>('client');
  const [skipping, setSkipping] = useState(false);

  /** Explore first as someone seeking advice; the profile can be completed later from Home. */
  const handleSkip = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid || skipping) return;
    setSkipping(true);
    try {
      await setDoc(doc(db, 'profiles', uid), { ...roleFields(['client'], 'client'), onboardingDone: true }, { merge: true });
      router.replace('/(tabs)');
    } catch (e) {
      console.error('[UserTypeSelection] skip failed:', e);
      setSkipping(false);
    }
  };

  const select = (c: Choice) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setChoice(c);
  };

  const handleContinue = () => {
    if (!choice) return;
    const roles: Mode[] = choice === 'both' ? ['client', 'expert'] : [choice];
    const activeMode: Mode = choice === 'both' ? defaultView : choice;
    router.replace({
      pathname: '/(auth)/profile-setup',
      params: {
        userType: roles.includes('expert') ? 'expert' : 'client',
        roles: roles.join(','),
        activeMode,
      },
    });
  };

  return (
    <LinearGradient colors={[tc('#EBF4FF', 'bg'), tc('#FFFFFF', 'bg')]} style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text style={styles.title}>Welcome to ExpertMentor</Text>
            <Text style={styles.subtitle}>How would you like to use the app?</Text>
          </View>

          <View style={styles.options}>
            {OPTIONS.map(({ id, title, description, icon: Icon, tag }) => {
              const selected = choice === id;
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.card, selected && styles.cardSelected]}
                  onPress={() => select(id)}
                  activeOpacity={0.8}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <View style={[styles.iconWrap, selected && styles.iconWrapSelected]}>
                    <Icon size={26} color={selected ? tc('#FFFFFF') : tc('#2563EB')} />
                  </View>
                  <View style={styles.cardText}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.cardTitle, selected && styles.cardTitleSelected]}>{title}</Text>
                      {tag ? (
                        <View style={styles.tag}>
                          <Text style={styles.tagText}>{tag}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.cardDescription}>{description}</Text>
                  </View>
                  {selected ? (
                    <CheckCircle2 size={24} color={tc("#2563EB")} />
                  ) : (
                    <Circle size={24} color={tc("#CBD5E1")} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {choice === 'both' && (
            <View style={styles.defaultBox}>
              <Text style={styles.defaultTitle}>Which view should open first?</Text>
              <View style={styles.segment}>
                {DEFAULT_VIEWS.map((v) => {
                  const active = defaultView === v.id;
                  return (
                    <TouchableOpacity
                      key={v.id}
                      style={[styles.segmentItem, active && styles.segmentItemActive]}
                      onPress={() => setDefaultView(v.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.segmentTitle, active && styles.segmentTitleActive]}>{v.title}</Text>
                      <Text style={[styles.segmentDesc, active && styles.segmentDescActive]}>{v.description}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <View style={styles.hint}>
            <Repeat size={14} color={tc("#64748B")} />
            <Text style={styles.hintText}>
              {choice === 'both'
                ? 'Switch between Advice and Expert mode anytime from Home or Profile.'
                : 'Not sure? You can add the other role later from your Profile.'}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.continueButton, !choice && styles.continueButtonDisabled]}
            onPress={handleContinue}
            disabled={!choice}
          >
            <Text style={styles.continueButtonText}>Continue</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.skip} onPress={handleSkip} disabled={skipping} accessibilityRole="button">
            {skipping ? (
              <ActivityIndicator color={tc("#2563EB")} />
            ) : (
              <Text style={styles.skipText}>Skip for now, explore the app</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = themedStyles({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 32 },
  header: { alignItems: 'center', marginBottom: 28 },
  title: { fontSize: 28, fontFamily: 'Inter-Bold', color: '#1F2937', marginBottom: 10, textAlign: 'center' },
  subtitle: { fontSize: 16, fontFamily: 'Inter-Regular', color: '#6B7280', textAlign: 'center' },
  options: { gap: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#E5E7EB',
  },
  cardSelected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapSelected: { backgroundColor: '#2563EB' },
  cardText: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 17, fontFamily: 'Inter-Bold', color: '#1F2937' },
  cardTitleSelected: { color: '#1D4ED8' },
  tag: { backgroundColor: '#FEF3C7', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { fontSize: 11, fontFamily: 'Inter-SemiBold', color: '#92400E' },
  cardDescription: { fontSize: 13.5, fontFamily: 'Inter-Regular', color: '#6B7280', marginTop: 3, lineHeight: 19 },
  defaultBox: {
    marginTop: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  defaultTitle: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#1F2937', marginBottom: 12 },
  segment: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 12, padding: 4, gap: 4 },
  segmentItem: { flex: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center' },
  segmentItemActive: {
    backgroundColor: '#2563EB',
    shadowColor: '#2563EB',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  segmentTitle: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: '#334155' },
  segmentTitleActive: { color: '#FFFFFF' },
  segmentDesc: { fontSize: 11.5, fontFamily: 'Inter-Regular', color: '#64748B', marginTop: 2, textAlign: 'center' },
  segmentDescActive: { color: '#DBEAFE' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 18, paddingHorizontal: 4 },
  hintText: { flex: 1, fontSize: 13, fontFamily: 'Inter-Regular', color: '#64748B', lineHeight: 18 },
  continueButton: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  continueButtonDisabled: { backgroundColor: '#9CA3AF', shadowOpacity: 0, elevation: 0 },
  continueButtonText: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
  skip: { alignItems: 'center', paddingVertical: 16, minHeight: 52, justifyContent: 'center' },
  skipText: { fontSize: 14.5, fontFamily: 'Inter-SemiBold', color: '#2563EB' },
});
