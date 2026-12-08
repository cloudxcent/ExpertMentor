import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { themedStyles } from '../../utils/theme';

/**
 * Country flag for the phone field and picker. Phones draw flag emoji, but
 * browsers on Windows can't (they show the letters "IN" with odd alignment),
 * so on web the country code is shown as a small centred badge instead.
 */
export default function CountryFlag({ flag, code, size = 20 }: { flag: string; code: string; size?: number }) {
  if (Platform.OS !== 'web') {
    return <Text style={[raw.emoji, { fontSize: size, lineHeight: Math.round(size * 1.25) }]}>{flag}</Text>;
  }
  return (
    <View style={[styles.badge, { height: Math.round(size * 1.1), minWidth: Math.round(size * 1.5) }]}>
      <Text style={[styles.badgeText, { fontSize: Math.round(size * 0.55), lineHeight: Math.round(size * 0.7) }]}>{code}</Text>
    </View>
  );
}

// No custom font for emoji: let the system emoji font draw it.
const raw = StyleSheet.create({
  emoji: { textAlignVertical: 'center', includeFontPadding: false },
});

const styles = themedStyles({
  badge: {
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontWeight: '700',
    color: '#334155',
    letterSpacing: 0.5,
  },
});
