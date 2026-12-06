/**
 * Single place for every sign-in method the app supports:
 *   - Mobile number + OTP (native Firebase on Android/iOS, reCAPTCHA on web)
 *   - Google (native Google Sign-In on Android/iOS, popup on web)
 *   - Apple (iOS only, required by the App Store when Google sign-in is offered)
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
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  OAuthProvider,
  PhoneAuthProvider,
  RecaptchaVerifier,
  signInWithCredential,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
  UserCredential,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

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
      `${feature} needs a development build of the app. In Expo Go, please use email sign-in.`
    );
  }
}

// ---------------------------------------------------------------------------
// Phone + OTP
// ---------------------------------------------------------------------------

interface PendingVerification {
  phoneNumber: string;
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

function confirmWithVerificationId(verificationId: string) {
  return (code: string) =>
    signInWithCredential(auth, PhoneAuthProvider.credential(verificationId, code));
}

/**
 * Sends an OTP to an E.164 number (e.g. +919876543210). Resolves once the SMS
 * is on its way; then call verifyOtp() with the code the user enters.
 */
export async function sendOtp(phoneNumber: string, opts: { resend?: boolean } = {}): Promise<void> {
  if (isWeb) {
    // A verifier can only be used once it has rendered; recreate it per send.
    try {
      webRecaptcha?.clear();
    } catch {}
    webRecaptcha = new RecaptchaVerifier(auth, RECAPTCHA_CONTAINER_ID, { size: 'invisible' });
    try {
      const confirmation: ConfirmationResult = await signInWithPhoneNumber(auth, phoneNumber, webRecaptcha);
      pending = { phoneNumber, confirm: (code) => confirmation.confirm(code) };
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
                pending = { phoneNumber, confirm: confirmWithVerificationId(snapshot.verificationId) };
              }
              settle(resolve);
              break;
            case 'verified':
              // Android verified the number itself, usually by reading the SMS.
              if (snapshot.verificationId && snapshot.code) {
                pending = {
                  phoneNumber,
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

export type PostAuthRoute = '/(tabs)' | '/(auth)/user-type-selection';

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
  if (user.email) contact.email = user.email;
  if (user.phoneNumber) contact.phoneNumber = user.phoneNumber;

  if (!snap.exists()) {
    await setDoc(ref, {
      ...contact,
      id: user.uid,
      name: extra.displayName || user.displayName || '',
      avatarUrl: user.photoURL || null,
      createdAt: now,
      profileComplete: false,
    });
    return '/(auth)/user-type-selection';
  }

  await setDoc(ref, contact, { merge: true });
  return snap.data().profileComplete ? '/(tabs)' : '/(auth)/user-type-selection';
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
  'auth/email-already-in-use': 'This email is already registered. Please sign in instead.',
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'No account found with this email. Please sign up.',
  'auth/weak-password': 'Please use a password with at least 6 characters.',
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
  const code: string | undefined = error?.code;
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (error instanceof AuthFlowError) return error.message;
  return 'Something went wrong. Please try again.';
}
