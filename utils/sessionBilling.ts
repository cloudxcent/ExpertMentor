/**
 * Session ledger: one record per paid call or chat in `session_records`, holding
 * who took part, how long it ran, the rate, what the client paid and what the
 * expert earned.
 *
 * Money moves in two halves because each person may only change their own wallet:
 *  1. The client's app charges the client (`recordSessionCharge`). It is
 *     idempotent: it charges only the difference between the session's total so
 *     far and what was already charged, so calling it again never double-charges.
 *  2. The expert's app credits the expert's share (`startEarningsSettlement`),
 *     again only the part not yet credited.
 *
 * NOTE: moving this to a Cloud Function (server-side) is the long-term fix, so
 * that no app can change balances itself.
 */
import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { distributePayment } from './pricing';

export type SessionKind = 'chat' | 'audio' | 'video';

export interface SessionRecord {
  id: string;
  kind: SessionKind;
  clientId: string;
  clientName: string;
  expertId: string;
  expertName: string;
  ratePerMinute: number;
  durationSeconds: number;
  billedMinutes: number;
  /** What the client actually paid. */
  amount: number;
  /** Expert's share of `amount`. */
  expertShare: number;
  platformFee: number;
  /** Part of the price the client's balance could not cover. */
  unpaidAmount: number;
  /** How much of `expertShare` is already in the expert's wallet. */
  expertSettledAmount: number;
  startedAt?: Timestamp;
  endedAt?: Timestamp;
  createdAt?: Timestamp;
  /** The chat_sessions / call_sessions document this came from. */
  sourceId?: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const kindLabel = (k: SessionKind) => (k === 'chat' ? 'Chat' : k === 'video' ? 'Video call' : 'Audio call');

export interface ChargeInput {
  /** Stable id for the session, e.g. `call_<callSessionId>` or `chat_<chatId>_<startMs>`. */
  recordId: string;
  kind: SessionKind;
  clientId: string;
  expertId: string;
  ratePerMinute: number;
  durationSeconds: number;
  /** Minutes billed so far (normally the duration rounded up). */
  billedMinutes: number;
  startedAt: Date;
  sourceId?: string;
}

export interface ChargeResult {
  success: boolean;
  /** Charged by this call (0 when already charged). */
  charged: number;
  /** Session total paid so far. */
  total: number;
  /** Client's balance afterwards. */
  balance: number;
  error?: string;
}

/**
 * Charge the signed-in client for a session up to its current total and save
 * the record. Safe to call repeatedly (every minute for chats, at the end for
 * calls, from more than one place).
 */
export async function recordSessionCharge(input: ChargeInput): Promise<ChargeResult> {
  const rate = Math.max(0, Number(input.ratePerMinute) || 0);
  const minutes = Math.max(0, Math.ceil(input.billedMinutes));
  const target = round2(rate * minutes);
  if (!input.clientId || !input.expertId || input.clientId === input.expertId) {
    return { success: false, charged: 0, total: 0, balance: 0, error: 'Invalid session participants' };
  }

  try {
    return await runTransaction(db, async (tx) => {
      const clientRef = doc(db, 'profiles', input.clientId);
      const expertRef = doc(db, 'profiles', input.expertId);
      const recordRef = doc(db, 'session_records', input.recordId);
      const [clientSnap, expertSnap, recordSnap] = await Promise.all([
        tx.get(clientRef),
        tx.get(expertRef),
        tx.get(recordRef),
      ]);
      if (!clientSnap.exists()) throw new Error('Client profile not found');

      const client = clientSnap.data();
      const expertName = expertSnap.data()?.name || 'Expert';
      const clientName = client.name || 'Client';
      const prev = recordSnap.exists() ? (recordSnap.data() as SessionRecord) : null;

      const prevAmount = Number(prev?.amount) || 0;
      const balance = Number(client.walletBalance) || 0;
      const due = Math.max(0, round2(target - prevAmount));
      const charge = round2(Math.min(due, balance));
      const total = round2(prevAmount + charge);
      const split = distributePayment(total);
      const now = Timestamp.now();
      const createdAt = prev?.createdAt ?? now;

      if (charge > 0) {
        tx.update(clientRef, {
          walletBalance: round2(balance - charge),
          totalSpent: round2((Number(client.totalSpent) || 0) + charge),
          updatedAt: now,
        });
      }

      const record: SessionRecord = {
        id: input.recordId,
        kind: input.kind,
        clientId: input.clientId,
        clientName,
        expertId: input.expertId,
        expertName,
        ratePerMinute: rate,
        durationSeconds: Math.max(Number(prev?.durationSeconds) || 0, Math.round(input.durationSeconds)),
        billedMinutes: Math.max(Number(prev?.billedMinutes) || 0, minutes),
        amount: total,
        expertShare: split.expertEarnings,
        platformFee: split.platformRevenue,
        unpaidAmount: Math.max(0, round2(target - total)),
        expertSettledAmount: Number(prev?.expertSettledAmount) || 0,
        startedAt: prev?.startedAt ?? Timestamp.fromDate(input.startedAt),
        endedAt: now,
        createdAt,
        sourceId: input.sourceId || '',
      };
      tx.set(recordRef, { ...record, updatedAt: serverTimestamp() }, { merge: true });

      // One wallet-history line per session for the client, kept up to date.
      if (total > 0) {
        tx.set(
          doc(db, 'transactions', `${input.recordId}_client`),
          {
            userId: input.clientId,
            type: 'debit',
            amount: total,
            description: `${kindLabel(input.kind)} with ${expertName}`,
            sessionId: input.recordId,
            sessionKind: input.kind,
            status: 'completed',
            createdAt,
            updatedAt: now,
          },
          { merge: true }
        );
      }

      return { success: true, charged: charge, total, balance: round2(balance - charge) };
    });
  } catch (error: any) {
    console.error('[Billing] Could not record session charge:', error);
    return { success: false, charged: 0, total: 0, balance: 0, error: error?.message || String(error) };
  }
}

/** Credit one record's unpaid expert share to the signed-in expert's wallet. */
async function settleRecord(recordId: string, expertId: string): Promise<void> {
  await runTransaction(db, async (tx) => {
    const recordRef = doc(db, 'session_records', recordId);
    const expertRef = doc(db, 'profiles', expertId);
    const [recordSnap, expertSnap] = await Promise.all([tx.get(recordRef), tx.get(expertRef)]);
    if (!recordSnap.exists() || !expertSnap.exists()) return;
    const r = recordSnap.data() as SessionRecord;
    if (r.expertId !== expertId) return;
    const delta = round2((Number(r.expertShare) || 0) - (Number(r.expertSettledAmount) || 0));
    if (delta <= 0) return;

    const e = expertSnap.data();
    const firstCredit = !(Number(r.expertSettledAmount) > 0);
    const now = Timestamp.now();
    tx.update(expertRef, {
      walletBalance: round2((Number(e.walletBalance) || 0) + delta),
      totalEarnings: round2((Number(e.totalEarnings) || 0) + delta),
      ...(firstCredit ? { totalSessions: (Number(e.totalSessions) || 0) + 1 } : {}),
      updatedAt: now,
    });
    tx.update(recordRef, { expertSettledAmount: r.expertShare, expertSettledAt: now });
    tx.set(
      doc(db, 'transactions', `${recordId}_expert`),
      {
        userId: expertId,
        type: 'credit',
        amount: r.expertShare,
        description: `Earnings: ${kindLabel(r.kind)} with ${r.clientName || 'client'}`,
        sessionId: recordId,
        sessionKind: r.kind,
        status: 'completed',
        createdAt: r.createdAt ?? now,
        updatedAt: now,
      },
      { merge: true }
    );
  });
}

/**
 * While signed in, credit the user's expert earnings as clients pay. Returns a
 * function that stops listening.
 */
export function startEarningsSettlement(expertId: string): () => void {
  const busy = new Set<string>();
  return onSnapshot(
    query(collection(db, 'session_records'), where('expertId', '==', expertId)),
    (snap) => {
      snap.docs.forEach((d) => {
        const r = d.data() as SessionRecord;
        const owed = round2((Number(r.expertShare) || 0) - (Number(r.expertSettledAmount) || 0));
        if (owed <= 0 || busy.has(d.id)) return;
        busy.add(d.id);
        settleRecord(d.id, expertId)
          .catch((e) => console.warn('[Billing] Could not credit earnings for', d.id, e))
          .finally(() => busy.delete(d.id));
      });
    },
    (error) => console.warn('[Billing] Earnings listener failed:', error)
  );
}

/** Live list of a user's session records, as client and as expert, newest first. */
export function subscribeToSessionRecords(
  uid: string,
  onChange: (records: SessionRecord[]) => void,
  onError?: (e: unknown) => void
): () => void {
  const sides: Record<'client' | 'expert', SessionRecord[]> = { client: [], expert: [] };
  const emit = () => {
    const all = new Map<string, SessionRecord>();
    [...sides.client, ...sides.expert].forEach((r) => all.set(r.id, r));
    const ms = (t?: Timestamp) => t?.toMillis?.() ?? 0;
    onChange([...all.values()].sort((a, b) => ms(b.endedAt ?? b.createdAt) - ms(a.endedAt ?? a.createdAt)));
  };
  const listen = (side: 'client' | 'expert') =>
    onSnapshot(
      query(collection(db, 'session_records'), where(side === 'client' ? 'clientId' : 'expertId', '==', uid)),
      (snap) => {
        sides[side] = snap.docs.map((d) => ({ ...(d.data() as SessionRecord), id: d.id }));
        emit();
      },
      (e) => onError?.(e)
    );
  const stops = [listen('client'), listen('expert')];
  return () => stops.forEach((s) => s());
}
