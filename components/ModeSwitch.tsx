import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Briefcase, User } from 'lucide-react-native';
import { Mode, switchMode } from '../utils/userMode';
import { useThemeRefresh, themedStyles, tc } from '../utils/theme';

interface Props {
  mode: Mode;
  /** Called after the profile has been updated, so the screen can reload. */
  onSwitched: (mode: Mode) => void;
  /** Smaller version that fits on the top row beside the notifications bell. */
  compact?: boolean;
}

/** Advice / Expert pill toggle for people who use both sides of the app (shown on the gradient header). */
export default function ModeSwitch({ mode, onSwitched, compact = false }: Props) {
  useThemeRefresh();
  const [busy, setBusy] = useState<Mode | null>(null);

  const choose = async (next: Mode) => {
    if (next === mode || busy) return;
    setBusy(next);
    try {
      await switchMode(next);
      onSwitched(next);
    } catch (e) {
      console.error('[ModeSwitch] switch failed:', e);
    } finally {
      setBusy(null);
    }
  };

  const item = (m: Mode, label: string, Icon: typeof User) => {
    const active = mode === m;
    return (
      <Pressable
        key={m}
        onPress={() => choose(m)}
        style={[styles.item, compact && styles.itemCompact, active && styles.itemActive]}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`Switch to ${label}`}
      >
        {busy === m ? (
          <ActivityIndicator size="small" color={active ? tc('#1E3A8A') : tc('#FFFFFF')} />
        ) : (
          <Icon size={compact ? 12 : 14} color={active ? tc('#1E3A8A') : tc('#FFFFFF')} />
        )}
        <Text style={[styles.text, compact && styles.textCompact, active && styles.textActive]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      {item('client', 'Advice', User)}
      {item('expert', 'Expert', Briefcase)}
    </View>
  );
}

const styles = themedStyles({
  wrap: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderColor: 'rgba(255,255,255,0.3)',
    borderWidth: 1,
    borderRadius: 999,
    padding: 3,
    marginTop: 10,
  },
  // Compact: only as tall as the text needs, centred beside the bell, no top margin.
  wrapCompact: { marginTop: 0, alignSelf: 'center', padding: 2 },
  itemCompact: { paddingHorizontal: 9, paddingVertical: 3, gap: 4 },
  textCompact: { fontSize: 12, lineHeight: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  itemActive: { backgroundColor: '#FFFFFF' },
  text: { fontSize: 13, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
  textActive: { color: '#1E3A8A' },
});
