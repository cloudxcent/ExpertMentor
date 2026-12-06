/**
 * Single place for every sign-in method the app supports:
 *   - Mobile number + SMS OTP (native Firebase on Android/iOS, reCAPTCHA on web)
 *   - Google (native Google Sign-In on Android/iOS, popup on web)
 *   - Microsoft (expo-auth-session + our microsoftSignIn Cloud Function)
 *   - Apple (iOS only; the App Store requires it when other social logins are offered)
 *   - Any other email + emailed OTP (sendEmailOtp / verifyEmailOtp Cloud Functions)
 *
 * There are no passwords anywhere.
 *
 * The rest of the app uses the Firebase JS SDK (Firestore rules depend on its
 * signed-in user), so the native SDKs are only used to obtain a credential,
 * which is then exchanged with the JS SDK via signInWithCredential.
 *
 * Native modules are loaded lazily with require(): importing them at the top
 * level would crash Expo Go, which does not contain them.
 */
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import {
  AuthCredential,
  ConfirmationResult,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  OAuthProvider,
  PhoneAuthProvider,
  RecaptchaVerifier,
  signInWithCredential,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
  UserCredential,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth, db } from '../config/firebase';
import { isPendingDeletion } from './accountDeletion';

/** Expo Go has no custom native code, so native phone/Google sign-in can't run there. */
export const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const isWeb = Platform.OS === 'web';

export const RECAPTCHA_CONTAINER_ID = 'recaptcha-container';

export class AuthFlowError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function requireDevBuild(feature: string): void {
  if (!isWeb && isExpoGo) {
    throw new AuthFlowError(
      'app/needs-dev-build',
      `${feature} needs a development build of the app. In Expo Go, please continue with email.`
    );
  }
}

// ---------------------------------------------------------------------------
// Phone + OTP
// ---------------------------------------------------------------------------

export type OtpChannel = 'phone' | 'email';

interface PendingVerification {
  channel: OtpChannel;
  /** E.164 phone number or email address the code was sent to. */
  target: string;
  confirm: (code: string) => Promise<UserCredential>;
  /** Android can read the SMS automatically and hand us the code. */
  autoCode?: string;
}

let pending: PendingVerification | null = null;
let autoCodeListener: ((code: string) => void) | null = null;
let webRecaptcha: RecaptchaVerifier | null = null;

export const getPendingVerification = () => pending;

/** The OTP screen subscribes to receive an auto-retrieved code (Android). */
export function onAutoRetrievedCode(listener: (code: string) => void): () => void {
  autoCodeListener = listener;
  if (pending?.autoCode) listener(pending.autoCode);
  return () => {
    if (autoCodeListener === listener) autoCodeListener = null;
  };
}

// ---------------------------------------------------------------------------
// Test OTP mode (development builds only)
// ---------------------------------------------------------------------------

/**
 * In development builds, OTP sign-in skips SMS/email and accepts TEST_OTP_CODE.
 * `__DEV__` is false in every release/store build, so this can never switch on
 * in production. Set EXPO_PUBLIC_AUTH_TEST_MODE=false to use real OTPs in dev.
 */
export const TEST_OTP_CODE = '123456';
// The internal-testing APK (eas.json "preview" profile) also turns test mode on
// with EXPO_PUBLIC_TEST_OTP_IN_RELEASE. Never set that for the production profile.
const isDevBuild = typeof __DEV__ !== 'undefined' && __DEV__;
export const isTestOtpMode =
  (isDevBuild || process.env.EXPO_PUBLIC_TEST_OTP_IN_RELEASE === 'true') &&
  process.env.EXPO_PUBLIC_AUTH_TEST_MODE !== 'false';

const TEST_ACCOUNT_DOMAIN = 'test-otp.expertmentor.test';
/** uid -> the phone/email the tester typed, so the profile stores that instead of the synthetic login. */
const testIdentities = new Map<string, { channel: OtpChannel; target: string }>();

/**
 * Each phone number / email maps to one stable Firebase email+password account
 * (needs the Email/Password provider enabled), so signing in again with the
 * same number returns the same user and profile.
 */
function testConfirm(channel: OtpChannel, target: string) {
  return async (code: string): Promise<UserCredential> => {
    if (code !== TEST_OTP_CODE) {
      throw new AuthFlowError('auth/invalid-verification-code', `Test mode: the code is ${TEST_OTP_CODE}.`);
    }
    const slug = `${channel}-${target.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
    const email = `${slug}@${TEST_ACCOUNT_DOMAIN}`;
    const password = `test-otp:${slug}`;
    let credential: UserCredential;
    try {
      credential = await signInWithEmailAndPassword(auth, email, password);
    } catch (error: any) {
      if (error?.code !== 'auth/user-not-found' && error?.code !== 'auth/invalid-credential') throw error;
      credential = await createUserWithEmailAndPassword(auth, email, password);
    }
    testIdentities.set(credential.user.uid, { channel, target });
    return credential;
  };
}

function confirmWithVerificationId(verificationId: string) {
  return (code: string) =>
    signInWithCredential(auth, PhoneAuthProvider.credential(verificationId, code));
}

/**
 * Sends an OTP to an E.164 number (e.g. +919876543210). Resolves once the SMS
 * is on its way; then call verifyOtp() with the code the user enters.
 */
export async function sendOtp(phoneNumber: string, opts: { resend?: boolean } = {}): Promise<void> {
  if (isTestOtpMode) {
    pending = { channel: 'phone', target: phoneNumber, confirm: testConfirm('phone', phoneNumber) };
    return;
  }
  if (isWeb) {
    // A verifier can only be used once it has rendered; recreate it per send.
    try {
      webRecaptcha?.clear();
    } catch {}
    webRecaptcha = new RecaptchaVerifier(auth, RECAPTCHA_CONTAINER_ID, { size: 'invisible' });
    try {
      const confirmation: ConfirmationResult = await signInWithPhoneNumber(auth, phoneNumber, webRecaptcha);
      pending = { channel: 'phone', target: phoneNumber, confirm: (code) => confirmation.confirm(code) };
    } catch (error) {
      try {
        webRecaptcha.clear();
      } catch {}
      webRecaptcha = null;
      throw error;
    }
    return;
  }

  requireDevBuild('Mobile number sign-in');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const nativeAuth = require('@react-native-firebase/auth').default;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const settle = (fn: () => void) => {
      if (!settled) {
        settled = true;
        fn();
      }
    };

    nativeAuth()
      .verifyPhoneNumber(phoneNumber, 60, !!opts.resend)
      .on(
        'state_changed',
        (snapshot: { state: string; verificationId: string | null; code: string | null; error: any }) => {
          switch (snapshot.state) {
            case 'sent':
              if (snapshot.verificationId) {
                pending = { channel: 'phone', target: phoneNumber, confirm: confirmWithVerificationId(snapshot.verificationId) };
              }
              settle(resolve);
              break;
            case 'verified':
              // Android verified the number itself, usually by reading the SMS.
              if (snapshot.verificationId && snapshot.code) {
                pending = {
                  channel: 'phone',
                  target: phoneNumber,
                  confirm: confirmWithVerificationId(snapshot.verificationId),
                  autoCode: snapshot.code,
                };
                autoCodeListener?.(snapshot.code);
              }
              settle(resolve);
              break;
            case 'error':
              settle(() => reject(snapshot.error));
              break;
            // 'timeout' only stops auto-retrieval; the user can still type the code.
          }
        },
        (error: any) => settle(() => reject(error))
      );
  });
}

export async function verifyOtp(code: string): Promise<User> {
  if (!pending) {
    throw new AuthFlowError('app/no-pending-verification', 'Your session expired. Please request a new code.');
  }
  const result = await pending.confirm(code);
  pending = null;
  return result.user;
}

// ---------------------------------------------------------------------------
// Email + OTP (Cloud Functions)
// ---------------------------------------------------------------------------

// Created on first use, so nothing runs when this module is merely imported.
let functionsInstance: ReturnType<typeof getFunctions> | null = null;
const fns = () =>
  (functionsInstance ??= getFunctions(app, process.env.EXPO_PUBLIC_FUNCTIONS_REGION || 'asia-south1'));

export async function sendEmailOtp(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (isTestOtpMode) {
    pending = { channel: 'email', target: email, confirm: testConfirm('email', email) };
    return;
  }
  await httpsCallable<{ email: string }, { sent: boolean }>(fns(), 'sendEmailOtp')({ email });
  pending = {
    channel: 'email',
    target: email,
    confirm: async (code) => {
      const { data } = await httpsCallable<{ email: string; code: string }, { token: string }>(
        fns(),
        'verifyEmailOtp'
      )({ email, code });
      return signInWithCustomToken(auth, data.token);
    },
  };
}

/** Sends a fresh code over the same channel as the pending verification. */
export async function resendCode(): Promise<void> {
  if (!pending) {
    throw new AuthFlowError('app/no-pending-verification', 'Your session expired. Please start again.');
  }
  if (pending.channel === 'email') return sendEmailOtp(pending.target);
  return sendOtp(pending.target, { resend: true });
}

// ---------------------------------------------------------------------------
// Google
// ---------------------------------------------------------------------------

let googleConfigured = false;

function getGoogleSignin() {
  requireDevBuild('Google sign-in');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require('@react-native-google-signin/google-signin');
  if (!googleConfigured) {
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    if (!webClientId) {
      throw new AuthFlowError(
        'app/missing-config',
        'Google sign-in is not configured (EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is missing).'
      );
    }
    mod.GoogleSignin.configure({
      webClientId, // the "Web client" OAuth ID from Firebase; required to get an idToken
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    });
    googleConfigured = true;
  }
  return mod;
}

/** Returns null if the user closed the Google account picker. */
async function getNativeGoogleCredential(): Promise<AuthCredential | null> {
  const { GoogleSignin, isSuccessResponse } = getGoogleSignin();
  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return null;
  const idToken = response.data.idToken;
  if (!idToken) {
    throw new AuthFlowError('app/missing-id-token', 'Google did not return an ID token. Check the web client ID.');
  }
  return GoogleAuthProvider.credential(idToken);
}

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

/** Returns null if the user cancelled. */
export async function signInWithGoogle(): Promise<User | null> {
  if (isWeb) return (await signInWithPopup(auth, googleProvider())).user;
  const credential = await getNativeGoogleCredential();
  if (!credential) return null;
  return (await signInWithCredential(auth, credential)).user;
}

/** Adds Google as a second sign-in method to the signed-in account. */
export async function linkGoogle(): Promise<User | null> {
  const user = requireCurrentUser();
  if (isWeb) return (await linkWithPopup(user, googleProvider())).user;
  const credential = await getNativeGoogleCredential();
  if (!credential) return null;
  return (await linkWithCredential(user, credential)).user;
}

// ---------------------------------------------------------------------------
// Microsoft (personal, work and school accounts)
// ---------------------------------------------------------------------------

/** Path of app/(auth)/oauth-redirect.tsx, which finishes the browser hand-off. */
const OAUTH_REDIRECT_PATH = 'oauth-redirect';

/** Returns null if the user closed the Microsoft window. */
export async function signInWithMicrosoft(): Promise<{ user: User; displayName?: string } | null> {
  requireDevBuild('Microsoft sign-in');
  const clientId = process.env.EXPO_PUBLIC_MICROSOFT_CLIENT_ID;
  if (!clientId) {
    throw new AuthFlowError(
      'app/missing-config',
      'Microsoft sign-in is not configured (EXPO_PUBLIC_MICROSOFT_CLIENT_ID is missing).'
    );
  }
  /* eslint-disable @typescript-eslint/no-var-requires */
  const AuthSession = require('expo-auth-session');
  const Crypto = require('expo-crypto');
  /* eslint-enable @typescript-eslint/no-var-requires */

  const discovery = await AuthSession.fetchDiscoveryAsync('https://login.microsoftonline.com/common/v2.0');
  const redirectUri = AuthSession.makeRedirectUri({ scheme: 'expertmentor', path: OAUTH_REDIRECT_PATH });
  const nonce = Crypto.randomUUID();
  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri,
    scopes: ['openid', 'profile', 'email'],
    responseType: AuthSession.ResponseType.Code,
    usePKCE: true,
    extraParams: { nonce, prompt: 'select_account' },
  });

  const result = await request.promptAsync(discovery);
  if (result.type !== 'success') {
    if (result.type === 'error') {
      throw new AuthFlowError('app/microsoft-error', result.params?.error_description || 'Microsoft sign-in failed.');
    }
    return null; // cancelled / dismissed
  }

  const tokens = await AuthSession.exchangeCodeAsync(
    { clientId, redirectUri, code: result.params.code, extraParams: { code_verifier: request.codeVerifier } },
    discovery
  );
  if (!tokens.idToken) {
    throw new AuthFlowError('app/missing-id-token', 'Microsoft did not return an ID token.');
  }

  const { data } = await httpsCallable<{ idToken: string; nonce: string }, { token: string; displayName: string | null }>(
    fns(),
    'microsoftSignIn'
  )({ idToken: tokens.idToken, nonce });
  const { user } = await signInWithCustomToken(auth, data.token);
  return { user, displayName: data.displayName ?? undefined };
}

// ---------------------------------------------------------------------------
// Apple (iOS)
// ---------------------------------------------------------------------------

export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const AppleAuthentication = require('expo-apple-authentication');
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/** Returns null if the user cancelled. Apple only shares the name on first sign-in. */
async function getAppleCredential(): Promise<{ credential: AuthCredential; fullName?: string } | null> {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const AppleAuthentication = require('expo-apple-authentication');
  const Crypto = require('expo-crypto');
  /* eslint-enable @typescript-eslint/no-var-requires */

  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let result;
  try {
    result = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error: any) {
    if (error?.code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
  if (!result.identityToken) {
    throw new AuthFlowError('app/missing-id-token', 'Apple did not return an identity token.');
  }
  const credential = new OAuthProvider('apple.com').credential({ idToken: result.identityToken, rawNonce });
  const fullName = [result.fullName?.givenName, result.fullName?.familyName].filter(Boolean).join(' ');
  return { credential, fullName: fullName || undefined };
}

export async function signInWithApple(): Promise<{ user: User; fullName?: string } | null> {
  const apple = await getAppleCredential();
  if (!apple) return null;
  const { user } = await signInWithCredential(auth, apple.credential);
  return { user, fullName: apple.fullName };
}

export async function linkApple(): Promise<User | null> {
  const apple = await getAppleCredential();
  if (!apple) return null;
  return (await linkWithCredential(requireCurrentUser(), apple.credential)).user;
}

// ---------------------------------------------------------------------------
// After sign-in, sign-out, errors
// ---------------------------------------------------------------------------

function requireCurrentUser(): User {
  if (!auth.currentUser) throw new AuthFlowError('app/not-signed-in', 'Please sign in first.');
  return auth.currentUser;
}

export type PostAuthRoute = '/(tabs)' | '/(auth)/user-type-selection' | '/(auth)/reactivate-account';

/** Placeholder name for people who signed in with just a phone number or email. */
export const UNKNOWN_NAME = 'Unknown';

/** A profile can use the app once onboarding is finished or skipped (or for older, complete profiles). */
export const canUseApp = (profile: any) =>
  !isPendingDeletion(profile) && (profile?.profileComplete === true || profile?.onboardingDone === true);

/**
 * Creates the profile document on first sign-in (or refreshes contact details
 * on later ones) and returns where the user should go next.
 */
export async function completeSignIn(user: User, extra: { displayName?: string } = {}): Promise<PostAuthRoute> {
  const ref = doc(db, 'profiles', user.uid);
  const snap = await getDoc(ref);
  const now = new Date().toISOString();

  // Only write fields we actually have, so a phone login never blanks an email
  // that was saved earlier (and vice versa).
  const contact: Record<string, unknown> = {
    providers: user.providerData.map((p) => p.providerId),
    lastLoginAt: now,
  };
  const testIdentity = testIdentities.get(user.uid);
  if (testIdentity) {
    contact.providers = ['test-otp'];
    contact[testIdentity.channel === 'phone' ? 'phoneNumber' : 'email'] = testIdentity.target;
  } else {
    if (user.email) contact.email = user.email;
    if (user.phoneNumber) contact.phoneNumber = user.phoneNumber;
  }

  if (!snap.exists()) {
    // New user: start as someone seeking advice, named "Unknown" until they complete their profile.
    await setDoc(ref, {
      ...contact,
      id: user.uid,
      name: extra.displayName || user.displayName || UNKNOWN_NAME,
      avatarUrl: user.photoURL || null,
      createdAt: now,
      userType: 'client',
      roles: ['client'],
      activeMode: 'client',
      profileComplete: false,
      onboardingDone: false,
    });
    return '/(auth)/user-type-selection';
  }

  // Returning user (this phone number / email already has an account): go straight into the app.
  // If they never finished their profile, Home shows a "Complete your profile" prompt.
  const existing = snap.data();
  // Scheduled for deletion: offer to reactivate instead of entering the app.
  if (isPendingDeletion(existing)) {
    await setDoc(ref, contact, { merge: true });
    return '/(auth)/reactivate-account';
  }
  await setDoc(
    ref,
    {
      ...contact,
      ...(existing.name ? {} : { name: extra.displayName || user.displayName || UNKNOWN_NAME }),
      onboardingDone: true,
    },
    { merge: true }
  );
  return '/(tabs)';
}

/** Signs out of Firebase and clears the cached Google account, so the picker shows next time. */
export async function signOutEverywhere(): Promise<void> {
  if (!isWeb && !isExpoGo) {
    try {
      const { GoogleSignin } = getGoogleSignin();
      await GoogleSignin.signOut();
    } catch {}
  }
  await firebaseSignOut(auth);
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'That mobile number doesn’t look right. Please check it.',
  'auth/missing-phone-number': 'Please enter your mobile number.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/quota-exceeded': 'We can’t send more codes right now. Please try again later.',
  'auth/invalid-verification-code': 'That code is incorrect. Please try again.',
  'auth/code-expired': 'This code has expired. Tap “Resend code” to get a new one.',
  'auth/session-expired': 'This code has expired. Tap “Resend code” to get a new one.',
  'auth/network-request-failed': 'No internet connection. Please check your network.',
  'auth/billing-not-enabled': 'SMS sign-in is not enabled for this project yet.',
  'auth/captcha-check-failed': 'Verification failed. Please try again.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Please allow pop-ups.',
  'auth/account-exists-with-different-credential':
    'An account with this email already exists. Sign in the way you did before, then link this method from Settings.',
  'auth/credential-already-in-use': 'This account is already linked to a different user.',
  'auth/provider-already-linked': 'This sign-in method is already linked to your account.',
  'auth/user-disabled': 'This account has been disabled. Please contact support.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/operation-not-allowed':
    'This sign-in method is turned off. In test mode, enable Email/Password sign-in in the Firebase console.',
  'functions/internal': 'Something went wrong on our side. Please try again.',
  'functions/unavailable': 'We couldn’t reach the server. Please check your connection.',
  // Google Sign-In native error codes
  PLAY_SERVICES_NOT_AVAILABLE: 'Google Play Services is not available or needs an update.',
  DEVELOPER_ERROR: 'Google sign-in is misconfigured (check the SHA-1 fingerprint and web client ID).',
};

/** True for errors that mean "the user backed out", which shouldn't show an error. */
export function isCancellation(error: any): boolean {
  const code = error?.code;
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'SIGN_IN_CANCELLED' ||
    code === 'ERR_REQUEST_CANCELED'
  );
}

export function authErrorMessage(error: any): string {
  // Not every error has a string code: browser DOMExceptions (e.g. storage full) use numbers.
  const code: string | undefined = typeof error?.code === 'string' ? error.code : undefined;
  if (code && MESSAGES[code]) return MESSAGES[code];
  // Our Cloud Functions already return user-facing messages (HttpsError).
  if (code?.startsWith('functions/') && code !== 'functions/internal' && error?.message) {
    return error.message;
  }
  const name = String(error?.name || '');
  const text = String(error?.message || '');
  // Browser storage (IndexedDB) failures surface as DOMExceptions, typically when the disk is full.
  const isDomException = typeof DOMException !== 'undefined' && error instanceof DOMException;
  if (
    isDomException ||
    name === 'QuotaExceededError' ||
    /quota|disk is full|no space|indexeddb|IDBDatabase|storage/i.test(text)
  ) {
    return 'Your device storage is full or blocked, so we couldn’t keep you signed in. Free up some space and try again.';
  }
  if (code === 'unavailable' || code === 'firestore/unavailable') {
    return 'We couldn’t reach the server. Please check your connection and try again.';
  }
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return 'You don’t have permission to do that. Please sign in again.';
  }
  if (error instanceof AuthFlowError) return error.message;
  // In development, show the real reason so problems can be diagnosed from the screen.
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    return `Something went wrong (${code || name || 'unknown'}: ${text.slice(0, 120) || 'no details'}). Please try again.`;
  }
  return 'Something went wrong. Please try again.';
}
