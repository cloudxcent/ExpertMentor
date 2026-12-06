import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { EXPERT_CATEGORIES } from '../../utils/expertCategories';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

const PLACEHOLDERS = ['astrologers', 'career coaches', 'lawyers', 'doctors', 'tech mentors', 'financial advisors'];

export { EXPERT_CATEGORIES };

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  /** Label of the selected expert type, or null. */
  category: string | null;
  onCategoryChange: (category: string | null) => void;
}

/** Search box + expert-type chips for the home header. Filtering happens on the home screen itself. */
export default function HomeSearchBar({ value, onChangeText, category, onCategoryChange }: Props) {
  useThemeRefresh();
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  // Rotate the example in the placeholder while the box is empty.
  useEffect(() => {
    if (value) return;
    const t = setInterval(() => setPlaceholderIndex((i) => (i + 1) % PLACEHOLDERS.length), 2500);
    return () => clearInterval(t);
  }, [value]);

  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        <Search size={20} color={tc("#64748B")} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={`Search ${PLACEHOLDERS[placeholderIndex]}…`}
          placeholderTextColor={tc("#94A3B8")}
          returnKeyType="search"
          style={styles.input}
          accessibilityLabel="Search experts"
        />
        {value ? (
          <Pressable onPress={() => onChangeText('')} hitSlop={10} style={styles.clear} accessibilityRole="button" accessibilityLabel="Clear search">
            <X size={16} color={tc("#475569")} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Pressable
          onPress={() => onCategoryChange(null)}
          style={[styles.chip, category === null && styles.chipActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: category === null }}
        >
          <Text style={[styles.chipText, category === null && styles.chipTextActive]}>All</Text>
        </Pressable>
        {EXPERT_CATEGORIES.map(({ label }) => {
          const active = category === label;
          return (
            <Pressable
              key={label}
              onPress={() => onCategoryChange(active ? null : label)}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles({
  wrap: { marginTop: 18 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    gap: 10,
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  input: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 15, color: '#0F172A', paddingVertical: 0, outlineStyle: 'none' } as any,
  clear: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { gap: 8, paddingTop: 12, paddingRight: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
  },
  chipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
  chipText: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#1E40AF' },
  chipTextActive: { color: '#FFFFFF' },
});
