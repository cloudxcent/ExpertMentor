import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, UserPen } from 'lucide-react-native';
import { Mode, rolesOf, viewModeOf } from '../../utils/userMode';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

/** Nudge for people who skipped onboarding or signed in with just a phone/email ("Unknown" name). */
export default function CompleteProfileBanner({ profile }: { profile: any }) {
  useThemeRefresh();
  const roles: Mode[] = rolesOf(profile);
  const open = () =>
    router.push({
      pathname: '/(auth)/profile-setup',
      params: {
        userType: roles.includes('expert') ? 'expert' : 'client',
        roles: roles.join(','),
        activeMode: viewModeOf(profile),
        upgrade: '1',
      },
    });

  return (
    <Pressable onPress={open} style={styles.card} accessibilityRole="button">
      <View style={styles.icon}>
        <UserPen size={22} color={tc("#FFFFFF")} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>Complete your profile</Text>
        <Text style={styles.subtitle}>Add your name and a short bio so experts know who they’re helping.</Text>
      </View>
      <ChevronRight size={20} color={tc("#2563EB")} />
    </Pressable>
  );
}

const styles = themedStyles({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 24,
    marginTop: 24,
    marginBottom: 4,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F97316',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1 },
  title: { fontSize: 15.5, fontFamily: 'Inter-SemiBold', color: '#1F2937' },
  subtitle: { fontSize: 13, fontFamily: 'Inter-Regular', color: '#6B7280', marginTop: 2, lineHeight: 18 },
});
