import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, MailCheck, MessageSquareText } from 'lucide-react-native';
import OtpInput from '../../components/auth/OtpInput';
import TestOtpHint from '../../components/auth/TestOtpHint';
import { authColors, authFonts } from '../../components/auth/theme';
import { formatPhoneForDisplay } from '../../utils/countries';
import {
  authErrorMessage,
  completeSignIn,
  getPendingVerification,
  onAutoRetrievedCode,
  OtpChannel,
  RECAPTCHA_CONTAINER_ID,
  resendCode,
  verifyOtp,
} from '../../utils/authService';
import { useThemeRefresh, themedStyles } from '../../utils/theme';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

export default function VerifyOtpScreen() {
  useThemeRefresh();
  const params = useLocalSearchParams<{ channel?: OtpChannel; target?: string }>();
  const isEmail = params.channel === 'email';
  const target = params.target ?? '';
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const submittedCode = useRef<string | null>(null);

  // Opened directly (e.g. web refresh) without a code having been sent.
  useEffect(() => {
    if (!getPendingVerification()) router.replace('/(auth)/login');
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  const submit = useCallback(async (value: string) => {
    if (value.length !== CODE_LENGTH || submittedCode.current === value) return;
    submittedCode.current = value;
    setVerifying(true);
    setError('');
    try {
      const user = await verifyOtp(value);
      const route = await completeSignIn(user);
      router.replace(route);
    } catch (err) {
      console.error('[VerifyOtp] verification failed:', err);
      setError(authErrorMessage(err));
      setCode('');
      submittedCode.current = null;
    } finally {
      setVerifying(false);
    }
  }, []);

  // Android may read the SMS for us.
  useEffect(
    () =>
      onAutoRetrievedCode((autoCode) => {
        setCode(autoCode);
        submit(autoCode);
      }),
    [submit]
  );

  const handleChange = (value: string) => {
    setCode(value);
    setError('');
    if (value.length === CODE_LENGTH) submit(value);
  };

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
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <Pressable
          onPress={() => router.back()}
          style={styles.back}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ArrowLeft size={22} color={authColors.text} />
        </Pressable>

        <View style={styles.iconBadge}>
          {isEmail ? (
            <MailCheck size={28} color={authColors.primary} />
          ) : (
            <MessageSquareText size={28} color={authColors.primary} />
          )}
        </View>
        <Text style={styles.title}>{isEmail ? 'Check your email' : 'Enter verification code'}</Text>
        <Text style={styles.subtitle}>
          We sent a 6-digit code to{'\n'}
          <Text style={styles.phone}>{isEmail ? target : formatPhoneForDisplay(target)}</Text>
          {'  '}
          <Text style={styles.edit} onPress={() => router.back()} accessibilityRole="link">
            Edit
          </Text>
        </Text>

        <TestOtpHint style={{ marginTop: 16 }} />

        <View style={styles.otp}>
          <OtpInput value={code} onChange={handleChange} length={CODE_LENGTH} hasError={!!error} disabled={verifying} />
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
          ) : null}
        </View>

        {isEmail && !error && !verifying && (
          <Text style={styles.spamHint}>Can’t find it? Check your spam or promotions folder.</Text>
        )}

        <View style={styles.resendRow}>
          {secondsLeft > 0 ? (
            <Text style={styles.resendMuted}>
              Resend code in <Text style={styles.timer}>0:{String(secondsLeft).padStart(2, '0')}</Text>
            </Text>
          ) : (
            <Pressable onPress={handleResend} disabled={resending} accessibilityRole="button">
              {resending ? (
                <ActivityIndicator size="small" color={authColors.primary} />
              ) : (
                <Text style={styles.resendLink}>Didn’t get it? Resend code</Text>
              )}
            </Pressable>
          )}
        </View>

        <Pressable
          style={[styles.primaryButton, (code.length !== CODE_LENGTH || verifying) && styles.primaryButtonDisabled]}
          onPress={() => submit(code)}
          disabled={code.length !== CODE_LENGTH || verifying}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>Verify & continue</Text>
        </Pressable>

        {Platform.OS === 'web' && <View nativeID={RECAPTCHA_CONTAINER_ID} />}
      </View>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  safe: { flex: 1, backgroundColor: authColors.background },
  container: { flex: 1, paddingHorizontal: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: authColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    borderWidth: 1,
    borderColor: authColors.border,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: authColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  title: { fontFamily: authFonts.bold, fontSize: 26, color: authColors.text, marginTop: 18, letterSpacing: -0.4 },
  subtitle: { fontFamily: authFonts.regular, fontSize: 15, lineHeight: 23, color: authColors.textMuted, marginTop: 8 },
  phone: { fontFamily: authFonts.semibold, color: authColors.text },
  edit: { fontFamily: authFonts.semibold, color: authColors.primary },
  otp: { marginTop: 32 },
  statusRow: { minHeight: 28, marginTop: 14, justifyContent: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusText: { fontFamily: authFonts.medium, fontSize: 14, color: authColors.textMuted },
  error: { fontFamily: authFonts.medium, fontSize: 13.5, color: authColors.error },
  info: { fontFamily: authFonts.medium, fontSize: 13.5, color: authColors.success },
  resendRow: { minHeight: 28, justifyContent: 'center' },
  spamHint: { fontFamily: authFonts.regular, fontSize: 13, color: authColors.textMuted, marginBottom: 6 },
  resendMuted: { fontFamily: authFonts.regular, fontSize: 14, color: authColors.textMuted },
  timer: { fontFamily: authFonts.semibold, color: authColors.text },
  resendLink: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.primary },
  primaryButton: {
    height: 54,
    borderRadius: 14,
    backgroundColor: authColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  primaryButtonDisabled: { backgroundColor: authColors.disabled },
  primaryButtonText: { fontFamily: authFonts.semibold, fontSize: 16, color: '#FFFFFF' },
});
