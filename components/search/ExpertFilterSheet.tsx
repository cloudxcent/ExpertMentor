import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Check, X } from 'lucide-react-native';
import {
  DEFAULT_FILTERS,
  EXPERIENCE_OPTIONS,
  ExpertFilters,
  PRICE_RANGES,
  RATING_OPTIONS,
  SORT_OPTIONS,
} from '../../utils/expertFilters';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

interface Props {
  visible: boolean;
  filters: ExpertFilters;
  /** Number of experts the draft filters would show, for the "Show N experts" button. */
  countFor: (draft: ExpertFilters) => number;
  onApply: (filters: ExpertFilters) => void;
  onClose: () => void;
}

/** "Sort & filter" bottom sheet for the Find Experts screen. Changes apply when the user taps Show. */
export default function ExpertFilterSheet({ visible, filters, countFor, onApply, onClose }: Props) {
  useThemeRefresh();
  const [draft, setDraft] = useState<ExpertFilters>(filters);

  // Start from the applied filters every time the sheet opens.
  useEffect(() => {
    if (visible) setDraft(filters);
  }, [visible, filters]);

  const set = <K extends keyof ExpertFilters>(key: K, value: ExpertFilters[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const count = countFor(draft);

  const chip = (label: string, active: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close filters" />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.titleRow}>
            <Text style={styles.title}>Sort & filter</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <X size={22} color={tc("#64748B")} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <Text style={styles.section}>Sort by</Text>
            {SORT_OPTIONS.map((o) => {
              const active = draft.sort === o.key;
              return (
                <Pressable
                  key={o.key}
                  onPress={() => set('sort', o.key)}
                  style={styles.sortRow}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.sortText, active && styles.sortTextActive]}>{o.label}</Text>
                  {active && <Check size={18} color={tc("#2563EB")} />}
                </Pressable>
              );
            })}

            <Text style={styles.section}>Availability</Text>
            <View style={styles.switchRow}>
              <View style={styles.switchLabel}>
                <Text style={styles.switchTitle}>Online now</Text>
                <Text style={styles.switchHint}>Experts you can talk to right away</Text>
              </View>
              <Switch
                value={draft.onlineOnly}
                onValueChange={(v) => set('onlineOnly', v)}
                trackColor={{ true: tc('#93C5FD', 'bg'), false: tc('#E2E8F0', 'bg') }}
                thumbColor={draft.onlineOnly ? tc('#2563EB') : tc('#FFFFFF')}
              />
            </View>
            <View style={styles.switchRow}>
              <View style={styles.switchLabel}>
                <Text style={styles.switchTitle}>Available on call</Text>
                <Text style={styles.switchHint}>Offers audio / video calls, not just chat</Text>
              </View>
              <Switch
                value={draft.callAvailable}
                onValueChange={(v) => set('callAvailable', v)}
                trackColor={{ true: tc('#93C5FD', 'bg'), false: tc('#E2E8F0', 'bg') }}
                thumbColor={draft.callAvailable ? tc('#2563EB') : tc('#FFFFFF')}
              />
            </View>

            <Text style={styles.section}>Rating</Text>
            <View style={styles.chips}>
              {RATING_OPTIONS.map((o) => chip(`${o.value ? '★ ' : ''}${o.label}`, draft.minRating === o.value, () => set('minRating', o.value)))}
            </View>

            <Text style={styles.section}>Chat price (per minute)</Text>
            <View style={styles.chips}>
              {chip('Any', draft.priceRange === null, () => set('priceRange', null))}
              {PRICE_RANGES.map((r, i) => chip(r.label, draft.priceRange === i, () => set('priceRange', i)))}
            </View>

            <Text style={styles.section}>Experience</Text>
            <View style={styles.chips}>
              {EXPERIENCE_OPTIONS.map((o) => chip(o.label, draft.minExperience === o.value, () => set('minExperience', o.value)))}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => setDraft({ ...DEFAULT_FILTERS, category: draft.category })}
              style={styles.reset}
              accessibilityRole="button"
            >
              <Text style={styles.resetText}>Reset</Text>
            </Pressable>
            <Pressable
              onPress={() => onApply(draft)}
              style={[styles.apply, count === 0 && styles.applyEmpty]}
              accessibilityRole="button"
            >
              <Text style={styles.applyText}>
                {count === 0 ? 'No experts match' : `Show ${count} ${count === 1 ? 'expert' : 'experts'}`}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 23, 42, 0.5)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#E2E8F0', marginTop: 10 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  title: { fontSize: 18, fontFamily: 'Inter-Bold', color: '#0F172A' },
  body: { paddingHorizontal: 20 },
  section: {
    fontSize: 13,
    fontFamily: 'Inter-SemiBold',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 20,
    marginBottom: 8,
  },
  sortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
  },
  sortText: { fontSize: 15, fontFamily: 'Inter-Regular', color: '#334155' },
  sortTextActive: { fontFamily: 'Inter-SemiBold', color: '#1D4ED8' },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 12 },
  switchLabel: { flex: 1 },
  switchTitle: { fontSize: 15, fontFamily: 'Inter-Medium', color: '#1F2937' },
  switchHint: { fontSize: 12.5, fontFamily: 'Inter-Regular', color: '#64748B', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: '#EFF6FF', borderColor: '#2563EB' },
  chipText: { fontSize: 13.5, fontFamily: 'Inter-Medium', color: '#334155' },
  chipTextActive: { color: '#1D4ED8', fontFamily: 'Inter-SemiBold' },
  footer: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 12,
  },
  reset: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#334155' },
  apply: { flex: 2, height: 50, borderRadius: 12, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  applyEmpty: { backgroundColor: '#94A3B8' },
  applyText: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
});
