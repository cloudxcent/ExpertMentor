/**
 * Sign-in backend for ExpertMentor.
 *
 *  - sendEmailOtp / verifyEmailOtp: passwordless email sign-in with a 6-digit
 *    code. Firebase Auth has no email-OTP method, so we send and check the code
 *    here and return a Firebase custom token.
 *  - microsoftSignIn: Firebase cannot accept a Microsoft credential from the JS
 *    SDK on Android/iOS, so the app gets a Microsoft ID token itself and we
 *    verify it here and return a custom token.
 *
 * Users found by a verified email get the same Firebase account however they
 * sign in (Google, Microsoft, or email code).
 *
 *  - onAccountDeletionChange / purgeDeletedAccounts: account deletion with a
 *    60-day grace period (see the "Account deletion" section below).
 */
import { createHmac, randomBytes, randomInt, timingSafeEqual, createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth, UserRecord } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret, defineString } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import nodemailer from 'nodemailer';
import { createRemoteJWKSet, jwtVerify } from 'jose';

initializeApp();
const db = getFirestore();
const adminAuth = getAuth();

// Mumbai: closest to most users. Keep in sync with EXPO_PUBLIC_FUNCTIONS_REGION.
setGlobalOptions({ region: 'asia-south1', maxInstances: 10 });

// --- Configuration (set with `firebase functions:secrets:set` / .env.<project>) ---
const SMTP_HOST = defineString('SMTP_HOST');
const SMTP_PORT = defineString('SMTP_PORT', { default: '587' });
const SMTP_USER = defineString('SMTP_USER');
const MAIL_FROM = defineString('MAIL_FROM', { default: 'ExpertMentor <no-reply@example.com>' });
const MICROSOFT_CLIENT_ID = defineString('MICROSOFT_CLIENT_ID', { default: '' });
const SMTP_PASS = defineSecret('SMTP_PASS');
const OTP_PEPPER = defineSecret('OTP_PEPPER'); // any long random string

/** One SMTP transport per instance, shared by OTP and account emails. */
let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function mailer() {
  transport ??= nodemailer.createTransport({
    host: SMTP_HOST.value(),
    port: Number(SMTP_PORT.value()),
    secure: Number(SMTP_PORT.value()) === 465,
    auth: { user: SMTP_USER.value(), pass: SMTP_PASS.value() },
  });
  return transport;
}

// --- Email OTP policy ---
const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_SENDS_PER_HOUR = 5;
const MAX_SENDS_PER_IP_PER_HOUR = 20;
const MAX_VERIFY_ATTEMPTS = 5;
const HOUR_MS = 60 * 60 * 1000;

const OTP_COLLECTION = 'auth_email_otps';
const IP_COLLECTION = 'auth_otp_ip_limits';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

function normalizeEmail(raw: unknown): string {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email) || email.length > 254) {
    throw new HttpsError('invalid-argument', 'Please enter a valid email address.');
  }
  return email;
}

function hashCode(email: string, code: string): string {
  return createHmac('sha256', OTP_PEPPER.value()).update(`${email}:${code}`).digest('hex');
}

/** Counts events in a rolling one-hour window stored on a document. */
function withinHourlyLimit(data: FirebaseFirestore.DocumentData | undefined, limit: number, now: number) {
  const windowStart = data?.windowStart?.toMillis?.() ?? 0;
  const inWindow = now - windowStart < HOUR_MS;
  const count = inWindow ? (data?.count ?? 0) : 0;
  return {
    allowed: count < limit,
    update: inWindow
      ? { count: count + 1 }
      : { count: 1, windowStart: Timestamp.fromMillis(now) },
  };
}

function otpEmailHtml(code: string): string {
  return `<!doctype html><html><body style="margin:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#FFFFFF;border-radius:16px;padding:32px">
      <tr><td style="font-size:20px;font-weight:bold;color:#0F172A">Your ExpertMentor sign-in code</td></tr>
      <tr><td style="padding-top:12px;font-size:15px;color:#475569;line-height:22px">
        Enter this code in the app to continue. It expires in 10 minutes.</td></tr>
      <tr><td style="padding:24px 0;font-size:34px;font-weight:bold;letter-spacing:10px;color:#2563EB">${code}</td></tr>
      <tr><td style="font-size:13px;color:#64748B;line-height:20px">
        If you didn’t try to sign in, you can ignore this email. Never share this code with anyone —
        ExpertMentor staff will never ask for it.</td></tr>
    </table>
  </td></tr></table></body></html>`;
}

/**
 * Returns the account that owns this verified email, creating it if needed.
 * If an older account had this email unverified (someone could have typed an
 * address they don't own), its password is replaced and sessions are revoked,
 * because the person proving ownership now is the real owner.
 */
async function getOrCreateUserByVerifiedEmail(email: string, displayName?: string): Promise<UserRecord> {
  try {
    const user = await adminAuth.getUserByEmail(email);
    if (!user.emailVerified) {
      const hadPassword = user.providerData.some((p) => p.providerId === 'password');
      await adminAuth.updateUser(user.uid, {
        emailVerified: true,
        ...(hadPassword ? { password: randomBytes(32).toString('base64url') } : {}),
      });
      if (hadPassword) await adminAuth.revokeRefreshTokens(user.uid);
    }
    return user;
  } catch (error: any) {
    if (error?.code !== 'auth/user-not-found') throw error;
    return adminAuth.createUser({ email, emailVerified: true, ...(displayName ? { displayName } : {}) });
  }
}

export const sendEmailOtp = onCall({ secrets: [SMTP_PASS, OTP_PEPPER] }, async (request) => {
  const email = normalizeEmail(request.data?.email);
  const now = Date.now();
  const otpRef = db.collection(OTP_COLLECTION).doc(sha256(email));
  const ip = request.rawRequest.ip || 'unknown';
  const ipRef = db.collection(IP_COLLECTION).doc(sha256(ip));
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');

  await db.runTransaction(async (tx) => {
    const [otpSnap, ipSnap] = await Promise.all([tx.get(otpRef), tx.get(ipRef)]);
    const prev = otpSnap.data();

    const lastSentAt = prev?.lastSentAt?.toMillis?.() ?? 0;
    if (now - lastSentAt < RESEND_COOLDOWN_MS) {
      throw new HttpsError('resource-exhausted', 'Please wait a few seconds before requesting another code.');
    }
    const emailLimit = withinHourlyLimit(prev, MAX_SENDS_PER_HOUR, now);
    const ipLimit = withinHourlyLimit(ipSnap.data(), MAX_SENDS_PER_IP_PER_HOUR, now);
    if (!emailLimit.allowed || !ipLimit.allowed) {
      throw new HttpsError('resource-exhausted', 'Too many codes requested. Please try again in an hour.');
    }

    tx.set(otpRef, {
      ...emailLimit.update,
      codeHash: hashCode(email, code),
      expiresAt: Timestamp.fromMillis(now + CODE_TTL_MS),
      attempts: 0,
      lastSentAt: Timestamp.fromMillis(now),
    }, { merge: true });
    tx.set(ipRef, ipLimit.update, { merge: true });
  });

  try {
    await mailer().sendMail({
      from: MAIL_FROM.value(),
      to: email,
      subject: `${code} is your ExpertMentor sign-in code`,
      text: `Your ExpertMentor sign-in code is ${code}. It expires in 10 minutes. If you didn't request it, ignore this email.`,
      html: otpEmailHtml(code),
    });
  } catch (error) {
    logger.error('Failed to send OTP email', error);
    // Let the user retry straight away instead of waiting for the cooldown.
    await otpRef.update({ lastSentAt: Timestamp.fromMillis(0) });
    throw new HttpsError('unavailable', 'We couldn’t send the email. Please try again.');
  }

  return { sent: true };
});

export const verifyEmailOtp = onCall({ secrets: [OTP_PEPPER] }, async (request) => {
  const email = normalizeEmail(request.data?.email);
  const code = typeof request.data?.code === 'string' ? request.data.code.trim() : '';
  if (!/^\d{6}$/.test(code)) {
    throw new HttpsError('invalid-argument', 'Please enter the 6-digit code.');
  }
  const otpRef = db.collection(OTP_COLLECTION).doc(sha256(email));

  const ok = await db.runTransaction(async (tx) => {
    const snap = await tx.get(otpRef);
    const data = snap.data();
    if (!data?.codeHash) {
      throw new HttpsError('not-found', 'This code has expired. Please request a new one.');
    }
    if (data.expiresAt.toMillis() < Date.now()) {
      tx.update(otpRef, { codeHash: FieldValue.delete() });
      throw new HttpsError('deadline-exceeded', 'This code has expired. Please request a new one.');
    }
    if ((data.attempts ?? 0) >= MAX_VERIFY_ATTEMPTS) {
      throw new HttpsError('resource-exhausted', 'Too many wrong attempts. Please request a new code.');
    }
    const expected = Buffer.from(data.codeHash, 'hex');
    const actual = Buffer.from(hashCode(email, code), 'hex');
    const match = expected.length === actual.length && timingSafeEqual(expected, actual);
    tx.update(otpRef, match ? { codeHash: FieldValue.delete(), attempts: 0 } : { attempts: FieldValue.increment(1) });
    return match;
  });

  if (!ok) throw new HttpsError('permission-denied', 'That code is incorrect. Please try again.');

  const user = await getOrCreateUserByVerifiedEmail(email);
  const token = await adminAuth.createCustomToken(user.uid, { signInMethod: 'email_otp' });
  return { token };
});

// --- Microsoft ---------------------------------------------------------------

const MICROSOFT_JWKS = createRemoteJWKSet(
  new URL('https://login.microsoftonline.com/common/discovery/v2.0/keys')
);
// Tenant used by personal Microsoft accounts (Outlook.com, Hotmail, Live),
// whose email addresses Microsoft has verified.
const MICROSOFT_CONSUMER_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';

export const microsoftSignIn = onCall(async (request) => {
  const idToken = request.data?.idToken;
  const nonce = request.data?.nonce;
  const clientId = MICROSOFT_CLIENT_ID.value();
  if (!clientId) throw new HttpsError('failed-precondition', 'Microsoft sign-in is not configured.');
  if (typeof idToken !== 'string' || typeof nonce !== 'string') {
    throw new HttpsError('invalid-argument', 'Missing Microsoft token.');
  }

  let claims: Record<string, any>;
  try {
    ({ payload: claims } = await jwtVerify(idToken, MICROSOFT_JWKS, { audience: clientId }));
  } catch (error) {
    logger.warn('Rejected Microsoft token', error);
    throw new HttpsError('unauthenticated', 'Microsoft sign-in failed. Please try again.');
  }
  if (claims.iss !== `https://login.microsoftonline.com/${claims.tid}/v2.0`) {
    throw new HttpsError('unauthenticated', 'Microsoft sign-in failed (issuer).');
  }
  if (claims.nonce !== nonce) {
    throw new HttpsError('unauthenticated', 'Microsoft sign-in failed (nonce).');
  }

  const displayName: string | undefined = claims.name || undefined;
  const email: string | undefined = (claims.email || '').toLowerCase() || undefined;
  // Work/school accounts can carry an unverified email unless the tenant
  // asserts it (optional `xms_edov` claim), so only trust it in those cases.
  const emailVerified = !!email && (claims.tid === MICROSOFT_CONSUMER_TENANT || claims.xms_edov === true);

  let user: UserRecord;
  if (email && emailVerified) {
    user = await getOrCreateUserByVerifiedEmail(email, displayName);
  } else {
    const uid = `microsoft_${claims.tid}_${claims.oid}`;
    try {
      user = await adminAuth.getUser(uid);
    } catch (error: any) {
      if (error?.code !== 'auth/user-not-found') throw error;
      user = await adminAuth.createUser({ uid, ...(displayName ? { displayName } : {}) });
    }
  }
  if (!user.displayName && displayName) await adminAuth.updateUser(user.uid, { displayName });

  const token = await adminAuth.createCustomToken(user.uid, { signInMethod: 'microsoft' });
  return { token, displayName: displayName ?? null };
});

// --- Account deletion ----------------------------------------------------------
//
// The app marks a profile with deletionStatus = 'pending' when the user deletes
// their account, and changes it back when they reactivate within the grace
// period. Here we:
//   1. set the authoritative deletionPurgeAt date (clients cannot write it),
//   2. tell the account holder by in-app notification, email and SMS,
//   3. permanently delete the account once deletionPurgeAt has passed.

const DELETION_GRACE_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

// Must match your Firestore database location (Firebase console → Firestore →
// the location shown next to the database), e.g. asia-south1, nam5, eur3.
const FIRESTORE_REGION = defineString('FIRESTORE_REGION', { default: 'asia-south1' });

// SMS through MSG91 (https://msg91.com). Indian numbers need DLT-approved
// templates: create one per message below in MSG91 → Flow / Templates, with
// variables ##var1## (first name) and ##var2## (date), then set the IDs here.
// Leave an ID empty to skip that SMS.
const MSG91_AUTH_KEY = defineSecret('MSG91_AUTH_KEY');
const MSG91_TEMPLATE_DELETION_SCHEDULED = defineString('MSG91_TEMPLATE_DELETION_SCHEDULED', { default: '' });
const MSG91_TEMPLATE_ACCOUNT_REACTIVATED = defineString('MSG91_TEMPLATE_ACCOUNT_REACTIVATED', { default: '' });
const MSG91_TEMPLATE_ACCOUNT_DELETED = defineString('MSG91_TEMPLATE_ACCOUNT_DELETED', { default: '' });

type DeletionNotice = 'scheduled' | 'reactivated' | 'deleted';

const firstNameOf = (profile: FirebaseFirestore.DocumentData) => {
  const name = typeof profile.name === 'string' ? profile.name.trim() : '';
  return name && name !== 'Unknown' ? name.split(/\s+/)[0] : 'there';
};

const formatDate = (date: Date) =>
  date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

function noticeText(kind: DeletionNotice, firstName: string, purgeDate: Date) {
  const date = formatDate(purgeDate);
  switch (kind) {
    case 'scheduled':
      return {
        title: 'Your account is scheduled for deletion',
        body:
          `Hi ${firstName}, we received your request to delete your ExpertMentor account. ` +
          `It has been deactivated and will be permanently deleted on ${date}. ` +
          `Changed your mind? Just log in again before then and choose Reactivate. ` +
          `If you didn't request this, log in now to keep your account and contact support.`,
      };
    case 'reactivated':
      return {
        title: 'Welcome back! Your account is active again',
        body:
          `Hi ${firstName}, your ExpertMentor account has been reactivated and will not be deleted. ` +
          `Your profile, chats, sessions and wallet are just as you left them.`,
      };
    case 'deleted':
      return {
        title: 'Your account has been deleted',
        body:
          `Hi ${firstName}, as requested, your ExpertMentor account and its data have now been permanently deleted. ` +
          `Thank you for using ExpertMentor. You're always welcome to sign up again.`,
      };
  }
}

function noticeEmailHtml(title: string, body: string): string {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html><html><body style="margin:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:16px;padding:32px">
      <tr><td style="font-size:20px;font-weight:bold;color:#0F172A">${esc(title)}</td></tr>
      <tr><td style="padding-top:12px;font-size:15px;color:#475569;line-height:23px">${esc(body)}</td></tr>
      <tr><td style="padding-top:24px;font-size:12px;color:#94A3B8">ExpertMentor account notice</td></tr>
    </table>
  </td></tr></table></body></html>`;
}

/** Real inboxes only: skips the synthetic addresses used by dev test sign-in. */
const isDeliverableEmail = (email: unknown): email is string =>
  typeof email === 'string' && EMAIL_RE.test(email) && !email.toLowerCase().endsWith('.test');

/** MSG91 wants digits with country code and no "+", e.g. 919876543210. */
function msg91Number(phone: unknown): string | null {
  if (typeof phone !== 'string') return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`; // bare Indian mobile number
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

async function sendSms(kind: DeletionNotice, phone: unknown, firstName: string, purgeDate: Date) {
  const templateId = {
    scheduled: MSG91_TEMPLATE_DELETION_SCHEDULED,
    reactivated: MSG91_TEMPLATE_ACCOUNT_REACTIVATED,
    deleted: MSG91_TEMPLATE_ACCOUNT_DELETED,
  }[kind].value();
  const mobile = msg91Number(phone);
  const authKey = MSG91_AUTH_KEY.value();
  if (!templateId || !mobile || !authKey) return;

  const res = await fetch('https://control.msg91.com/api/v5/flow', {
    method: 'POST',
    headers: { authkey: authKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      template_id: templateId,
      short_url: '0',
      recipients: [{ mobiles: mobile, var1: firstName, var2: formatDate(purgeDate) }],
    }),
  });
  if (!res.ok) throw new Error(`MSG91 ${res.status}: ${await res.text()}`);
}

/**
 * Sends one notice through every channel the account has. A failing channel is
 * logged and does not stop the others.
 */
async function notifyAccountHolder(
  uid: string,
  profile: FirebaseFirestore.DocumentData,
  kind: DeletionNotice,
  purgeDate: Date
) {
  const firstName = firstNameOf(profile);
  const { title, body } = noticeText(kind, firstName, purgeDate);

  const jobs: Array<[string, () => Promise<unknown>]> = [
    [
      'sms',
      () => sendSms(kind, profile.phoneNumber, firstName, purgeDate),
    ],
  ];
  // The in-app notification is pointless once the account is gone.
  if (kind !== 'deleted') {
    jobs.push([
      'in-app',
      () =>
        db.collection('notifications').add({
          userId: uid,
          type: 'account',
          title,
          message: body,
          isRead: false,
          createdAt: FieldValue.serverTimestamp(),
        }),
    ]);
  }
  if (isDeliverableEmail(profile.email)) {
    jobs.push([
      'email',
      () =>
        mailer().sendMail({
          from: MAIL_FROM.value(),
          to: profile.email,
          subject: title,
          text: body,
          html: noticeEmailHtml(title, body),
        }),
    ]);
  }

  const results = await Promise.allSettled(jobs.map(([, run]) => run()));
  results.forEach((result, i) => {
    if (result.status === 'rejected') {
      logger.error(`Account ${kind} ${jobs[i][0]} notice failed`, { uid, error: String(result.reason) });
    }
  });
}

export const onAccountDeletionChange = onDocumentUpdated(
  { document: 'profiles/{uid}', region: FIRESTORE_REGION, secrets: [SMTP_PASS, MSG91_AUTH_KEY] },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;
    const uid = event.params.uid;
    const wasPending = before.deletionStatus === 'pending';
    const isPending = after.deletionStatus === 'pending';

    if (!wasPending && isPending) {
      const purgeDate = new Date(Date.now() + DELETION_GRACE_DAYS * DAY_MS);
      await event.data!.after.ref.update({ deletionPurgeAt: Timestamp.fromDate(purgeDate) });
      await notifyAccountHolder(uid, after, 'scheduled', purgeDate);
    } else if (wasPending && !isPending) {
      await event.data!.after.ref.update({ deletionPurgeAt: FieldValue.delete() });
      await notifyAccountHolder(uid, after, 'reactivated', new Date());
    }
  }
);

/** Deletes everything that belongs only to this user, then the login itself. */
async function purgeAccount(uid: string, profile: FirebaseFirestore.DocumentData) {
  await notifyAccountHolder(uid, profile, 'deleted', new Date());

  const notifications = await db.collection('notifications').where('userId', '==', uid).get();
  const writer = db.bulkWriter();
  notifications.docs.forEach((d) => writer.delete(d.ref));
  writer.delete(db.collection('user_preferences').doc(uid));
  await writer.close();
  await db.recursiveDelete(db.collection('profiles').doc(uid));

  try {
    await adminAuth.deleteUser(uid);
  } catch (error: any) {
    if (error?.code !== 'auth/user-not-found') throw error;
  }
}

export const purgeDeletedAccounts = onSchedule(
  {
    schedule: 'every day 03:00',
    timeZone: 'Asia/Kolkata',
    secrets: [SMTP_PASS, MSG91_AUTH_KEY],
    timeoutSeconds: 540,
  },
  async () => {
    const due = await db
      .collection('profiles')
      .where('deletionPurgeAt', '<=', Timestamp.now())
      .limit(200)
      .get();

    let deleted = 0;
    for (const snap of due.docs) {
      const profile = snap.data();
      // Double-check: a reactivated account must never be deleted.
      if (profile.deletionStatus !== 'pending') continue;
      try {
        await purgeAccount(snap.id, profile);
        deleted++;
      } catch (error) {
        logger.error('Failed to purge account', { uid: snap.id, error: String(error) });
      }
    }
    logger.info(`Purged ${deleted} of ${due.size} accounts due for deletion`);
  }
);
