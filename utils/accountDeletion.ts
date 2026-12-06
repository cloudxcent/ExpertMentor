import { deleteField, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

/**
 * Account deletion with a grace period:
 *  1. The user requests deletion → profile.deletionStatus = 'pending'. They are
 *     signed out and hidden from expert listings straight away.
 *  2. Signing in again within DELETION_GRACE_DAYS shows the reactivation screen.
 *  3. A scheduled Cloud Function permanently deletes the account once
 *     profile.deletionPurgeAt (set by the server, not the client) has passed.
 * The server also sends the in-app notification, email and SMS for each step.
 */
export const DELETION_GRACE_DAYS = 60;

export const DELETION_REASONS = [
  'I don’t use it anymore',
  'I found another app',
  'Privacy concerns',
  'Too expensive',
  'Bad experience with an expert',
  'Other',
];

interface DeletionFields {
  deletionStatus?: string;
  deletionPurgeAt?: any;
  deletionScheduledFor?: string;
}

export const isPendingDeletion = (p: DeletionFields | null | undefined) => p?.deletionStatus === 'pending';

/** When the account will be permanently deleted (server date if available, else the estimate saved at request time). */
export function purgeDateOf(p: DeletionFields | null | undefined): Date | null {
  const server = p?.deletionPurgeAt?.toDate?.();
  if (server) return server;
  return p?.deletionScheduledFor ? new Date(p.deletionScheduledFor) : null;
}

export function daysLeft(date: Date | null): number {
  if (!date) return DELETION_GRACE_DAYS;
  return Math.max(0, Math.ceil((date.getTime() - Date.now()) / 86_400_000));
}

export const formatDeletionDate = (date: Date | null) =>
  date ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/** Marks the signed-in account for deletion. Returns the scheduled deletion date. */
export async function requestAccountDeletion(reason?: string): Promise<Date> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const scheduledFor = new Date(Date.now() + DELETION_GRACE_DAYS * 86_400_000);
  await setDoc(
    doc(db, 'profiles', uid),
    {
      deletionStatus: 'pending',
      deletionRequestedAt: serverTimestamp(),
      // Display-only estimate; the server sets the authoritative deletionPurgeAt.
      deletionScheduledFor: scheduledFor.toISOString(),
      deletionReason: reason || null,
      isOnline: false,
    },
    { merge: true }
  );
  return scheduledFor;
}

/** Cancels a pending deletion for the signed-in account. */
export async function reactivateAccount(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  await setDoc(
    doc(db, 'profiles', uid),
    {
      deletionStatus: 'reactivated',
      reactivatedAt: serverTimestamp(),
      deletionRequestedAt: deleteField(),
      deletionScheduledFor: deleteField(),
      deletionReason: deleteField(),
    },
    { merge: true }
  );
}
