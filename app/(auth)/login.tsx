import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  LayoutAnimation,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ArrowRight, ChevronDown, ChevronUp, Info, Mail, ShieldCheck } from 'lucide-react-native';
import { GoogleIcon, MicrosoftIcon } from '../../components/auth/BrandIcons';
import CountryPicker from '../../components/auth/CountryPicker';
import CountryFlag from '../../components/auth/CountryFlag';
import GradientTagline from '../../components/auth/GradientTagline';
import OtpSheet from '../../components/auth/OtpSheet';
import { authColors, authFonts } from '../../components/auth/theme';
import {
  Country,
  DEFAULT_COUNTRY,
  isValidNationalNumber,
  normalizeNationalNumber,
  toE164,
} from '../../utils/countries';
import {
  authErrorMessage,
  completeSignIn,
  isAppleSignInAvailable,
  isCancellation,
  isExpoGo,
  isTestOtpMode,
  PostAuthRoute,
  RECAPTCHA_CONTAINER_ID,
  sendEmailOtp,
  sendOtp,
  signInWithApple,
  signInWithGoogle,
  signInWithMicrosoft,
} from '../../utils/authService';
import TestOtpHint from '../../components/auth/TestOtpHint';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

type Sso = 'google' | 'microsoft' | 'apple';
type Busy = null | 'otp' | 'email' | Sso;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}


// Login page background, top to bottom. Light where the logo and tagline sit,
// rising from deep navy (the logo's colour) at the bottom.
const PAGE_GRADIENT_LIGHT = ['#F5F8FF', '#DCE6FE', '#5B74E0', '#0B1A6E'] as const;
const PAGE_GRADIENT_DARK = ['#1E293B', '#172036', '#0F172A', '#020617'] as const;
const PAGE_GRADIENT_STOPS = [0, 0.38, 0.75, 1] as const;

export default function LoginScreen() {
  const scheme = useThemeRefresh();
  // Set by the Delete Account screen after scheduling deletion.
  const { notice, until } = useLocalSearchParams<{ notice?: string; until?: string }>();
  const deletionUntil = notice === 'deletion-scheduled' && until ? new Date(until) : null;
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [digits, setDigits] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState(''); // phone OTP errors, shown under the number
  const [ssoError, setSsoError] = useState(''); // Google/Microsoft/Apple errors, shown under those buttons
  const [appleAvailable, setAppleAvailable] = useState(false);
  // "Other email": the field opens in place; the code is entered in a popup.
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [otpSheetFor, setOtpSheetFor] = useState<string | null>(null);
  const emailInputRef = useRef<TextInput>(null);

  useEffect(() => {
    isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  const phoneValid = isValidNationalNumber(country, digits);
  const nativeUnavailable = Platform.OS !== 'web' && isExpoGo && !isTestOtpMode;

  const handleGetOtp = async () => {
    if (!phoneValid || busy) return;
    setBusy('otp');
    setError('');
    setSsoError('');
    const phoneNumber = toE164(country, digits);
    try {
      await sendOtp(phoneNumber);
      router.push({ pathname: '/(auth)/verify-otp', params: { channel: 'phone', target: phoneNumber } });
    } catch (err) {
      console.error('[Login] sendOtp failed:', err);
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const emailValid = EMAIL_RE.test(email.trim());

  const toggleEmail = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setEmailOpen((open) => !open);
    setEmailError('');
  };

  // Focus the field once it has appeared.
  useEffect(() => {
    if (!emailOpen) return;
    const t = setTimeout(() => emailInputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [emailOpen]);

  const handleSendEmailCode = async () => {
    if (!emailValid || busy) return;
    setBusy('email');
    setEmailError('');
    setSsoError('');
    const target = email.trim().toLowerCase();
    try {
      await sendEmailOtp(target);
      setOtpSheetFor(target);
    } catch (err) {
      console.error('[Login] sendEmailOtp failed:', err);
      setEmailError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleVerified = (route: PostAuthRoute) => {
    setOtpSheetFor(null);
    router.replace(route);
  };

  const runSso = async (kind: Sso) => {
    if (busy) return;
    setBusy(kind);
    setError('');
    setSsoError('');
    try {
      let route;
      if (kind === 'google') {
        const user = await signInWithGoogle();
        if (!user) return; // cancelled
        route = await completeSignIn(user);
      } else if (kind === 'microsoft') {
        const result = await signInWithMicrosoft();
        if (!result) return;
        route = await completeSignIn(result.user, { displayName: result.displayName });
      } else {
        const result = await signInWithApple();
        if (!result) return;
        route = await completeSignIn(result.user, { displayName: result.fullName });
      }
      router.replace(route);
    } catch (err) {
      if (!isCancellation(err)) {
        console.error(`[Login] ${kind} sign-in failed:`, err);
        setSsoError(authErrorMessage(err));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Page background, top to bottom: light at the top, deepening to the logo's navy at the bottom. */}
      <LinearGradient
        colors={scheme === 'dark' ? PAGE_GRADIENT_DARK : PAGE_GRADIENT_LIGHT}
        locations={PAGE_GRADIENT_STOPS}
        style={StyleSheet.absoluteFill}
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            {/* Transparent logo straight on the page; white-text version on dark backgrounds. */}
            <Image
              source={
                scheme === 'dark'
                  ? require('../../assets/images/askxpert-logo-white.png')
                  : require('../../assets/images/askxpert-logo.png')
              }
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="askXpert"
            />
            <View style={styles.tagline}>
              <GradientTagline text="Your problem, their expertise." dark={scheme === 'dark'} />
            </View>
            <Text style={styles.subtitle}>Connect instantly with experts by chat, call or video.</Text>
          </View>

          {deletionUntil && !isNaN(deletionUntil.getTime()) && (
            <View style={styles.deletionNotice} accessibilityLiveRegion="polite">
              <Text style={styles.deletionNoticeTitle}>Your account is scheduled for deletion</Text>
              <Text style={styles.deletionNoticeText}>
                It will be permanently deleted on{' '}
                {deletionUntil.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. Changed
                your mind? Log in again before then to reactivate it.
              </Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.label}>Mobile number</Text>
            <View style={[styles.phoneRow, focused && styles.phoneRowFocused, !!error && styles.phoneRowError]}>
              <Pressable
                style={styles.countryButton}
                onPress={() => setPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Country code ${country.dial}, change`}
              >
                <CountryFlag flag={country.flag} code={country.code} />
                <Text style={styles.dial}>{country.dial}</Text>
                <ChevronDown size={16} color={authColors.textMuted} />
              </Pressable>
              <View style={styles.separator} />
              <TextInput
                style={styles.phoneInput}
                value={digits}
                onChangeText={(t) => {
                  setDigits(normalizeNationalNumber(country, t));
                  setError('');
                }}
                placeholder={country.code === 'IN' ? '98765 43210' : 'Mobile number'}
                placeholderTextColor={authColors.disabled}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                autoComplete="tel"
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={handleGetOtp}
                returnKeyType="done"
                accessibilityLabel="Mobile number"
              />
            </View>

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : (
              <View style={styles.hintRow}>
                <ShieldCheck size={14} color={authColors.textMuted} />
                <Text style={styles.hint}>We’ll text you a 6-digit code to verify.</Text>
              </View>
            )}

            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                (!phoneValid || !!busy) && styles.primaryButtonDisabled,
                pressed && phoneValid && styles.pressed,
              ]}
              onPress={handleGetOtp}
              disabled={!phoneValid || !!busy}
              accessibilityRole="button"
            >
              {busy === 'otp' ? (
                <ActivityIndicator color={tc("#FFFFFF")} />
              ) : (
                <Text style={styles.primaryButtonText}>Get OTP</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or continue with</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.ssoRow}>
              <Pressable
                style={({ pressed }) => [styles.ssoSquare, pressed && styles.pressed]}
                onPress={() => runSso('google')}
                disabled={!!busy}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
              >
                {busy === 'google' ? <ActivityIndicator color={authColors.text} /> : <GoogleIcon size={26} />}
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.ssoSquare, pressed && styles.pressed]}
                onPress={() => runSso('microsoft')}
                disabled={!!busy}
                accessibilityRole="button"
                accessibilityLabel="Continue with Microsoft"
              >
                {busy === 'microsoft' ? <ActivityIndicator color={authColors.text} /> : <MicrosoftIcon size={24} />}
              </Pressable>

              {appleAvailable && (
                <Pressable
                  style={({ pressed }) => [styles.ssoSquare, styles.appleSquare, pressed && styles.pressed]}
                  onPress={() => runSso('apple')}
                  disabled={!!busy}
                  accessibilityRole="button"
                  accessibilityLabel="Continue with Apple"
                >
                  {busy === 'apple' ? (
                    <ActivityIndicator color={tc("#FFFFFF")} />
                  ) : (
                    <Ionicons name="logo-apple" size={26} color={tc("#FFFFFF")} />
                  )}
                </Pressable>
              )}
            </View>

            {ssoError ? (
              <Text style={[styles.error, styles.ssoError]} accessibilityLiveRegion="polite">
                {ssoError}
              </Text>
            ) : null}

            <Pressable
              style={styles.emailToggle}
              onPress={toggleEmail}
              accessibilityRole="button"
              accessibilityState={{ expanded: emailOpen }}
            >
              <Mail size={16} color={authColors.primary} />
              <Text style={styles.emailToggleText}>Other email</Text>
              {emailOpen ? (
                <ChevronUp size={16} color={authColors.primary} />
              ) : (
                <ChevronDown size={16} color={authColors.primary} />
              )}
            </Pressable>

            {emailOpen && (
              <View style={styles.emailBlock}>
                <View style={[styles.emailRow, emailFocused && styles.phoneRowFocused, !!emailError && styles.phoneRowError]}>
                  <TextInput
                    ref={emailInputRef}
                    style={styles.emailInput}
                    value={email}
                    onChangeText={(t) => {
                      setEmail(t);
                      setEmailError('');
                    }}
                    placeholder="you@example.com"
                    placeholderTextColor={authColors.disabled}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    onFocus={() => setEmailFocused(true)}
                    onBlur={() => setEmailFocused(false)}
                    onSubmitEditing={handleSendEmailCode}
                    returnKeyType="send"
                    accessibilityLabel="Email address"
                  />
                  <Pressable
                    style={[styles.emailSend, (!emailValid || !!busy) && styles.primaryButtonDisabled]}
                    onPress={handleSendEmailCode}
                    disabled={!emailValid || !!busy}
                    accessibilityRole="button"
                    accessibilityLabel="Send code"
                  >
                    {busy === 'email' ? (
                      <ActivityIndicator color={tc("#FFFFFF")} size="small" />
                    ) : (
                      <ArrowRight size={20} color={tc("#FFFFFF")} />
                    )}
                  </Pressable>
                </View>
                {emailError ? (
                  <Text style={styles.error} accessibilityLiveRegion="polite">
                    {emailError}
                  </Text>
                ) : (
                  <Text style={styles.emailHint}>We’ll email you a 6-digit code. No password needed.</Text>
                )}
              </View>
            )}

            <TestOtpHint style={{ marginTop: 16 }} />

            {nativeUnavailable && (
              <View style={styles.notice}>
                <Info size={16} color={authColors.primaryDark} />
                <Text style={styles.noticeText}>
                  You’re in Expo Go. Mobile OTP, Google and Microsoft need a development build — continue with
                  email for now.
                </Text>
              </View>
            )}

            {/* Inside the card so it stays readable over the dark bottom of the page. */}
            <Text style={styles.legal}>
              By continuing, you agree to our{' '}
              <Text style={styles.legalLink} onPress={() => router.push('/terms-conditions')}>
                Terms
              </Text>{' '}
              and{' '}
              <Text style={styles.legalLink} onPress={() => router.push('/privacy-policy')}>
                Privacy Policy
              </Text>
              .
            </Text>
          </View>

          {/* Invisible reCAPTCHA host for phone sign-in on web */}
          {Platform.OS === 'web' && <View nativeID={RECAPTCHA_CONTAINER_ID} />}
        </ScrollView>
      </KeyboardAvoidingView>

      <OtpSheet
        visible={!!otpSheetFor}
        target={otpSheetFor ?? ''}
        onClose={() => setOtpSheetFor(null)}
        onVerified={handleVerified}
      />

      <CountryPicker
        visible={pickerOpen}
        selected={country}
        onSelect={(c) => {
          setCountry(c);
          setDigits((d) => d.slice(0, c.maxLength));
        }}
        onClose={() => setPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = themedStyles({
  deletionNotice: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FDBA74',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  deletionNoticeTitle: { fontFamily: authFonts.semibold, fontSize: 14.5, color: '#9A3412' },
  deletionNoticeText: { fontFamily: authFonts.regular, fontSize: 13, lineHeight: 19, color: '#9A3412', marginTop: 4 },
  safe: { flex: 1, backgroundColor: authColors.background },
  flex: { flex: 1 },
  // Whole login block centred on the page; scrolls only when it doesn't fit.
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  hero: { alignItems: 'center', marginBottom: 24 },
  // askXpert wordmark (872x346 artwork).
  logo: { width: 176, height: 70 },
  tagline: { width: '100%', alignItems: 'center', marginTop: 18 },
  subtitle: {
    fontFamily: authFonts.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: authColors.textMuted,
    textAlign: 'center',
    marginTop: 6,
  },
  card: {
    backgroundColor: authColors.surface,
    borderRadius: 24,
    padding: 20,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  label: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.text, marginBottom: 8 },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: authColors.border,
    borderRadius: 14,
    height: 56,
    backgroundColor: authColors.surface,
  },
  phoneRowFocused: { borderColor: authColors.borderFocus },
  phoneRowError: { borderColor: authColors.error },
  countryButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, height: '100%', gap: 6 },
  dial: { fontFamily: authFonts.semibold, fontSize: 16, color: authColors.text },
  separator: { width: 1, height: 28, backgroundColor: authColors.border },
  phoneInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 12,
    fontFamily: authFonts.medium,
    fontSize: 17,
    letterSpacing: 0.5,
    color: authColors.text,
  },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  hint: { flex: 1, fontFamily: authFonts.regular, fontSize: 12.5, color: authColors.textMuted },
  emailHint: { fontFamily: authFonts.regular, fontSize: 12.5, color: authColors.textMuted, marginTop: 8 },
  error: { fontFamily: authFonts.medium, fontSize: 13, color: authColors.error, marginTop: 10 },
  ssoError: { marginTop: 2, marginBottom: 4, textAlign: 'center' },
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
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 18, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: authColors.border },
  dividerText: { fontFamily: authFonts.medium, fontSize: 12.5, color: authColors.textMuted },
  ssoRow: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  ssoSquare: {
    width: 60,
    height: 60,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: authColors.border,
    backgroundColor: authColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appleSquare: { backgroundColor: '#000000', borderColor: '#000000' },
  emailToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 10,
  },
  emailToggleText: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.primary },
  emailBlock: { marginTop: 4 },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: authColors.border,
    borderRadius: 14,
    height: 56,
    paddingLeft: 14,
    paddingRight: 6,
    backgroundColor: authColors.surface,
  },
  emailInput: { flex: 1, height: '100%', fontFamily: authFonts.medium, fontSize: 16, color: authColors.text },
  emailSend: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: authColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: authColors.primarySoft,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  noticeText: { flex: 1, fontFamily: authFonts.regular, fontSize: 12.5, lineHeight: 18, color: authColors.primaryDark },
  legal: {
    fontFamily: authFonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: authColors.textMuted,
    textAlign: 'center',
    marginTop: 16,
    paddingHorizontal: 4,
  },
  legalLink: { fontFamily: authFonts.semibold, color: authColors.text, textDecorationLine: 'underline' },
});
