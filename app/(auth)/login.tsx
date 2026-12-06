import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ChevronDown, Info, Mail, ShieldCheck } from 'lucide-react-native';
import CountryPicker from '../../components/auth/CountryPicker';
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
  RECAPTCHA_CONTAINER_ID,
  sendOtp,
  signInWithApple,
  signInWithGoogle,
} from '../../utils/authService';

type Busy = null | 'otp' | 'google' | 'apple';

export default function LoginScreen() {
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [digits, setDigits] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState('');
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  const phoneValid = isValidNationalNumber(country, digits);
  const nativeUnavailable = Platform.OS !== 'web' && isExpoGo;

  const handleGetOtp = async () => {
    if (!phoneValid || busy) return;
    setBusy('otp');
    setError('');
    const phoneNumber = toE164(country, digits);
    try {
      await sendOtp(phoneNumber);
      router.push({ pathname: '/(auth)/verify-otp', params: { phone: phoneNumber } });
    } catch (err) {
      console.error('[Login] sendOtp failed:', err);
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const runSso = async (kind: 'google' | 'apple') => {
    if (busy) return;
    setBusy(kind);
    setError('');
    try {
      let route;
      if (kind === 'google') {
        const user = await signInWithGoogle();
        if (!user) return; // cancelled
        route = await completeSignIn(user);
      } else {
        const result = await signInWithApple();
        if (!result) return;
        route = await completeSignIn(result.user, { displayName: result.fullName });
      }
      router.replace(route);
    } catch (err) {
      if (!isCancellation(err)) {
        console.error(`[Login] ${kind} sign-in failed:`, err);
        setError(authErrorMessage(err));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <LinearGradient colors={['#DBEAFE', '#F8FAFC', '#F8FAFC']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <Image source={require('../../assets/images/Logo_EM.png')} style={styles.logo} resizeMode="contain" />
            <Text style={styles.title}>Expert advice,{'\n'}one tap away</Text>
            <Text style={styles.subtitle}>
              Chat or call verified experts — astrologers, coaches, lawyers, doctors and more.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Mobile number</Text>
            <View style={[styles.phoneRow, focused && styles.phoneRowFocused, !!error && styles.phoneRowError]}>
              <Pressable
                style={styles.countryButton}
                onPress={() => setPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Country code ${country.dial}, change`}
              >
                <Text style={styles.flag}>{country.flag}</Text>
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
                <Text style={styles.hint}>We’ll send a 6-digit code by SMS. Your number stays private.</Text>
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
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>Get OTP</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or continue with</Text>
              <View style={styles.dividerLine} />
            </View>

            <Pressable
              style={({ pressed }) => [styles.ssoButton, pressed && styles.pressed]}
              onPress={() => runSso('google')}
              disabled={!!busy}
              accessibilityRole="button"
            >
              {busy === 'google' ? (
                <ActivityIndicator color={authColors.text} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={20} color="#EA4335" />
                  <Text style={styles.ssoText}>Continue with Google</Text>
                </>
              )}
            </Pressable>

            {appleAvailable && (
              <Pressable
                style={({ pressed }) => [styles.ssoButton, styles.appleButton, pressed && styles.pressed]}
                onPress={() => runSso('apple')}
                disabled={!!busy}
                accessibilityRole="button"
              >
                {busy === 'apple' ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="logo-apple" size={21} color="#FFFFFF" />
                    <Text style={[styles.ssoText, styles.appleText]}>Continue with Apple</Text>
                  </>
                )}
              </Pressable>
            )}

            <Pressable
              style={styles.emailLink}
              onPress={() => router.push('/(auth)/email-login')}
              accessibilityRole="link"
            >
              <Mail size={16} color={authColors.primary} />
              <Text style={styles.emailLinkText}>Use email instead</Text>
            </Pressable>

            {nativeUnavailable && (
              <View style={styles.notice}>
                <Info size={16} color={authColors.primaryDark} />
                <Text style={styles.noticeText}>
                  You’re in Expo Go. Mobile OTP and Google sign-in need a development build — use email for now.
                </Text>
              </View>
            )}
          </View>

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

          {/* Invisible reCAPTCHA host for phone sign-in on web */}
          {Platform.OS === 'web' && <View nativeID={RECAPTCHA_CONTAINER_ID} />}
        </ScrollView>
      </KeyboardAvoidingView>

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

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: authColors.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  hero: { alignItems: 'center', paddingTop: 28, paddingBottom: 24 },
  logo: { width: 84, height: 84, marginBottom: 16 },
  title: {
    fontFamily: authFonts.bold,
    fontSize: 30,
    lineHeight: 36,
    color: authColors.text,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: authFonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: authColors.textMuted,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 12,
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
  flag: { fontSize: 20 },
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
  error: { fontFamily: authFonts.medium, fontSize: 13, color: authColors.error, marginTop: 10 },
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
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: authColors.border },
  dividerText: { fontFamily: authFonts.medium, fontSize: 12.5, color: authColors.textMuted },
  ssoButton: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: authColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 10,
    backgroundColor: authColors.surface,
  },
  ssoText: { fontFamily: authFonts.semibold, fontSize: 15, color: authColors.text },
  appleButton: { backgroundColor: '#000000', borderColor: '#000000' },
  appleText: { color: '#FFFFFF' },
  emailLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  emailLinkText: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.primary },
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
    marginTop: 20,
    paddingHorizontal: 16,
  },
  legalLink: { fontFamily: authFonts.semibold, color: authColors.text, textDecorationLine: 'underline' },
});
