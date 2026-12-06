import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { authColors, authFonts } from './theme';
import { themedStyles } from '../../utils/theme';

interface Props {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  hasError?: boolean;
  disabled?: boolean;
}

export interface OtpInputHandle {
  focus: () => void;
}

/**
 * Boxes for a one-time code, backed by one hidden TextInput so paste and the
 * keyboard's SMS-code suggestion (iOS) / autofill (Android) work.
 */
const OtpInput = forwardRef<OtpInputHandle, Props>(function OtpInput(
  { value, onChange, length = 6, hasError, disabled },
  ref
) {
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }));

  const digits = value.split('');
  const activeIndex = Math.min(value.length, length - 1);

  return (
    <Pressable onPress={() => inputRef.current?.focus()} accessibilityLabel="One-time code" disabled={disabled}>
      <View style={styles.row}>
        {Array.from({ length }).map((_, i) => {
          const isActive = focused && i === activeIndex;
          return (
            <View
              key={i}
              style={[
                styles.box,
                digits[i] ? styles.boxFilled : null,
                isActive && styles.boxActive,
                hasError && styles.boxError,
              ]}
            >
              <Text style={styles.digit}>{digits[i] ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        maxLength={length}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        autoFocus
        editable={!disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hiddenInput}
        caretHidden
        importantForAutofill="yes"
      />
    </Pressable>
  );
});

export default OtpInput;

const styles = themedStyles({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: {
    flex: 1,
    maxWidth: 52,
    aspectRatio: 0.86,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: authColors.border,
    backgroundColor: authColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxFilled: { borderColor: '#CBD5E1' },
  boxActive: { borderColor: authColors.borderFocus, backgroundColor: authColors.primarySoft },
  boxError: { borderColor: authColors.error, backgroundColor: authColors.errorSoft },
  digit: { fontFamily: authFonts.semibold, fontSize: 22, color: authColors.text },
  // Kept on-screen (not display:none) so focus and autofill still work.
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
