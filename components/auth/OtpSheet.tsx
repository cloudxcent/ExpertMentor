import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MailCheck, X } from 'lucide-react-native';
import OtpInput from './OtpInput';
import TestOtpHint from './TestOtpHint';
import { authColors, authFonts } from './theme';
import { authErrorMessage, completeSignIn, PostAuthRoute, resendCode, verifyOtp } from '../../utils/authService';
import { useThemeRefresh, themedStyles } from '../../utils/theme';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

interface Props {
  visible: boolean;
  /** Where the code was sent, shown to the user (an email address). */
  target: string;
  onClose: () => void;
  onVerified: (route: PostAuthRoute) => void;
}

/** Bottom-sheet popup for entering the emailed 6-digit code. */
export default function OtpSheet({ visible, target, onClose, onVerified }: Props) {
  useThemeRefresh();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const submittedCode = useRef<string | null>(null);

  // Fresh state every time the sheet opens.
  useEffect(() => {
    if (!visible) return;
    setCode('');
    setError('');
    setInfo('');
    setSecondsLeft(RESEND_SECONDS);
    submittedCode.current = null;
  }, [visible]);

  useEffect(() => {
    if (!visible || secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [visible, secondsLeft]);

  const submit = useCallback(
    async (value: string) => {
      if (value.length !== CODE_LENGTH || submittedCode.current === value) return;
      submittedCode.current = value;
      setVerifying(true);
      setError('');
      setInfo('');
      try {
        const user = await verifyOtp(value);
        onVerified(await completeSignIn(user));
      } catch (err) {
        console.error('[OtpSheet] verification failed:', err);
        setError(authErrorMessage(err));
        setCode('');
        submittedCode.current = null;
      } finally {
        setVerifying(false);
      }
    },
    [onVerified]
  );

  const handleResend = async () => {
    if (secondsLeft > 0 || resending) return;
    setResending(true);
    setError('');
    setInfo('');
    try {
      await resendCode();
      setSecondsLeft(RESEND_SECONDS);
      setInfo('A new code is on its way.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={verifying ? undefined : onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.iconBadge}>
              <MailCheck size={24} color={authColors.primary} />
            </View>
            <Pressable onPress={onClose} hitSlop={12} disabled={verifying} accessibilityRole="button" accessibilityLabel="Close">
              <X size={22} color={authColors.textMuted} />
            </Pressable>
          </View>

          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.subtitle}>
            Enter the 6-digit code we sent to{'\n'}
            <Text style={styles.target}>{target}</Text>
          </Text>

          <TestOtpHint style={{ marginTop: 14 }} />

          <View style={styles.otp}>
            <OtpInput
              value={code}
              onChange={(v) => {
                setCode(v);
                setError('');
                if (v.length === CODE_LENGTH) submit(v);
              }}
              length={CODE_LENGTH}
              hasError={!!error}
              disabled={verifying}
            />
          </View>

          <View style={styles.statusRow}>
            {verifying ? (
              <View style={styles.inline}>
                <ActivityIndicator size="small" color={authColors.primary} />
                <Text style={styles.statusText}>Verifying…</Text>
              </View>
            ) : error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : info ? (
              <Text style={styles.info}>{info}</Text>
            ) : (
              <Text style={styles.statusText}>Can’t find it? Check your spam or promotions folder.</Text>
            )}
          </View>

          <View style={styles.footerRow}>
            {secondsLeft > 0 ? (
              <Text style={styles.statusText}>
                Resend code in <Text style={styles.timer}>0:{String(secondsLeft).padStart(2, '0')}</Text>
              </Text>
            ) : (
              <Pressable onPress={handleResend} disabled={resending} accessibilityRole="button">
                {resending ? (
                  <ActivityIndicator size="small" color={authColors.primary} />
                ) : (
                  <Text style={styles.link}>Resend code</Text>
                )}
              </Pressable>
            )}
            <Pressable onPress={onClose} disabled={verifying} accessibilityRole="button">
              <Text style={styles.link}>Change email</Text>
            </Pressable>
          </View>

          <Pressable
            style={[styles.primaryButton, (code.length !== CODE_LENGTH || verifying) && styles.primaryButtonDisabled]}
            onPress={() => submit(code)}
            disabled={code.length !== CODE_LENGTH || verifying}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>Verify & continue</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 23, 42, 0.5)' },
  sheet: {
    backgroundColor: authColors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: authColors.border,
    marginTop: 10,
    marginBottom: 14,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: authColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: authFonts.bold, fontSize: 22, color: authColors.text, marginTop: 14, letterSpacing: -0.3 },
  subtitle: { fontFamily: authFonts.regular, fontSize: 14.5, lineHeight: 21, color: authColors.textMuted, marginTop: 6 },
  target: { fontFamily: authFonts.semibold, color: authColors.text },
  otp: { marginTop: 22 },
  statusRow: { minHeight: 36, marginTop: 10, justifyContent: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusText: { fontFamily: authFonts.regular, fontSize: 13, color: authColors.textMuted },
  error: { fontFamily: authFonts.medium, fontSize: 13, color: authColors.error },
  info: { fontFamily: authFonts.medium, fontSize: 13, color: authColors.success },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 28 },
  timer: { fontFamily: authFonts.semibold, color: authColors.text },
  link: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.primary },
  primaryButton: {
    height: 54,
    borderRadius: 14,
    backgroundColor: authColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  primaryButtonDisabled: { backgroundColor: authColors.disabled },
  primaryButtonText: { fontFamily: authFonts.semibold, fontSize: 16, color: '#FFFFFF' },
});
