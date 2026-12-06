import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { router } from 'expo-router';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../config/firebase';
import { authColors, authFonts } from '../../components/auth/theme';
import { authErrorMessage, completeSignIn } from '../../utils/authService';

export default function EmailLoginScreen() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = /\S+@\S+\.\S+/.test(email.trim()) && password.length >= 6 && !loading;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError('');
    try {
      const fn = isSignUp ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
      const { user } = await fn(auth, email.trim(), password);
      router.replace(await completeSignIn(user));
    } catch (err: any) {
      console.error('[EmailLogin] failed:', err);
      if (err?.code === 'auth/email-already-in-use') setIsSignUp(false);
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Pressable
            onPress={() => router.back()}
            style={styles.back}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={22} color={authColors.text} />
          </Pressable>

          <Text style={styles.title}>{isSignUp ? 'Create your account' : 'Sign in with email'}</Text>
          <Text style={styles.subtitle}>
            {isSignUp ? 'Use an email and a password you’ll remember.' : 'Welcome back! Enter your details.'}
          </Text>

          <Text style={styles.label}>Email</Text>
          <View style={styles.field}>
            <Mail size={18} color={authColors.textMuted} />
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError('');
              }}
              placeholder="you@example.com"
              placeholderTextColor={authColors.disabled}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
            />
          </View>

          <Text style={styles.label}>Password</Text>
          <View style={styles.field}>
            <Lock size={18} color={authColors.textMuted} />
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                setError('');
              }}
              placeholder="At least 6 characters"
              placeholderTextColor={authColors.disabled}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              textContentType={isSignUp ? 'newPassword' : 'password'}
              onSubmitEditing={handleSubmit}
            />
            <Pressable
              onPress={() => setShowPassword((s) => !s)}
              hitSlop={10}
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff size={18} color={authColors.textMuted} />
              ) : (
                <Eye size={18} color={authColors.textMuted} />
              )}
            </Pressable>
          </View>

          {!isSignUp && (
            <Pressable style={styles.forgot} onPress={() => router.push('/(auth)/forgot-password')}>
              <Text style={styles.link}>Forgot password?</Text>
            </Pressable>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={[styles.primaryButton, !canSubmit && styles.primaryButtonDisabled]}
            onPress={handleSubmit}
            disabled={!canSubmit}
            accessibilityRole="button"
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>{isSignUp ? 'Create account' : 'Sign in'}</Text>
            )}
          </Pressable>

          <Pressable
            style={styles.switch}
            onPress={() => {
              setIsSignUp((s) => !s);
              setError('');
            }}
          >
            <Text style={styles.switchText}>
              {isSignUp ? 'Already have an account? ' : 'New here? '}
              <Text style={styles.link}>{isSignUp ? 'Sign in' : 'Create an account'}</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: authColors.background },
  flex: { flex: 1 },
  container: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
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
  title: { fontFamily: authFonts.bold, fontSize: 26, color: authColors.text, marginTop: 28, letterSpacing: -0.4 },
  subtitle: { fontFamily: authFonts.regular, fontSize: 15, color: authColors.textMuted, marginTop: 6, marginBottom: 24 },
  label: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.text, marginBottom: 8, marginTop: 4 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: authColors.border,
    backgroundColor: authColors.surface,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  input: { flex: 1, height: '100%', fontFamily: authFonts.medium, fontSize: 15.5, color: authColors.text },
  forgot: { alignSelf: 'flex-end', marginTop: -4, marginBottom: 8 },
  link: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.primary },
  error: { fontFamily: authFonts.medium, fontSize: 13.5, color: authColors.error, marginTop: 4 },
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
  switch: { alignItems: 'center', paddingVertical: 18 },
  switchText: { fontFamily: authFonts.regular, fontSize: 14, color: authColors.textMuted },
});
