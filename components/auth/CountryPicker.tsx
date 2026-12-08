import React from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { COUNTRIES, Country } from '../../utils/countries';
import CountryFlag from './CountryFlag';
import { authColors, authFonts } from './theme';
import { useThemeRefresh, themedStyles } from '../../utils/theme';

interface Props {
  visible: boolean;
  selected: Country;
  onSelect: (country: Country) => void;
  onClose: () => void;
}

/** Bottom sheet for choosing the dialling code. */
export default function CountryPicker({ visible, selected, onSelect, onClose }: Props) {
  useThemeRefresh();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close country list" />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>Select country</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <X size={22} color={authColors.textMuted} />
          </Pressable>
        </View>
        <FlatList
          data={COUNTRIES}
          keyExtractor={(item) => item.code}
          renderItem={({ item }) => {
            const isSelected = item.code === selected.code;
            return (
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <View style={styles.flag}>
                  <CountryFlag flag={item.flag} code={item.code} size={22} />
                </View>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.dial}>{item.dial}</Text>
                {isSelected && <Check size={18} color={authColors.primary} style={{ marginLeft: 8 }} />}
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}

const styles = themedStyles({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  sheet: {
    backgroundColor: authColors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '70%',
    paddingBottom: 24,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: authColors.border,
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  title: { fontFamily: authFonts.semibold, fontSize: 17, color: authColors.text },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
  rowPressed: { backgroundColor: authColors.background },
  flag: { width: 34, alignItems: 'center', marginRight: 12 },
  name: { flex: 1, fontFamily: authFonts.medium, fontSize: 15, color: authColors.text },
  dial: { fontFamily: authFonts.medium, fontSize: 15, color: authColors.textMuted },
});
