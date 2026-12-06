import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { FlaskConical } from 'lucide-react-native';
import { authFonts } from './theme';
import { isTestOtpMode, TEST_OTP_CODE } from '../../utils/authService';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

/** Shown only in development builds, where OTP sign-in accepts a fixed code. */
export default function TestOtpHint({ style }: { style?: ViewStyle }) {
  useThemeRefresh();
  if (!isTestOtpMode) return null;
  return (
    <View style={[styles.box, style]}>
      <FlaskConical size={15} color={tc("#92400E")} />
      <Text style={styles.text}>
        Test mode: no SMS or email is sent. Use code <Text style={styles.code}>{TEST_OTP_CODE}</Text>
      </Text>
    </View>
  );
}

const styles = themedStyles({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  text: { flex: 1, fontFamily: authFonts.medium, fontSize: 12.5, color: '#92400E' },
  code: { fontFamily: authFonts.bold, letterSpacing: 1 },
});
