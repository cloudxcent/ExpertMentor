import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from 'lucide-react-native';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { CallSession } from '../../utils/callSignaling';
import { ensureMediaUrl } from '../../utils/firebaseStorageUrl';
import { themedStyles, tc } from '../../utils/theme';
import Avatar from '../Avatar';

interface CallRow {
  id: string;
  outgoing: boolean;
  otherId: string;
  otherName: string;
  otherImage: string;
  callType: 'audio' | 'video';
  /** What to show under the name, e.g. "4:12", "Missed", "Declined". */
  label: string;
  /** Missed incoming calls are shown in red, like a phone. */
  missed: boolean;
  at: number;
}

const STALE_RING_MS = 2 * 60_000;

const ms = (t: any): number => t?.toMillis?.() ?? (t ? new Date(t).getTime() || 0 : 0);

const formatDuration = (s: number) => {
  const sec = Math.max(0, Math.round(s || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const r = sec % 60;
  return h ? `${h}:${m.toString().padStart(2, '0')}:${r.toString().padStart(2, '0')}` : `${m}:${r.toString().padStart(2, '0')}`;
};

const formatWhen = (t: number) => {
  if (!t) return '';
  const d = new Date(t);
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (t >= startOfToday) return time;
  if (t >= startOfToday - 86_400_000) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`;
};

/** How a call ended, from this user's point of view. */
function describe(call: CallSession, outgoing: boolean): { label: string; missed: boolean } {
  let status = call.status;
  // Very old calls still "ringing" never got an answer (e.g. the caller's app closed).
  if ((status === 'calling' || status === 'ringing') && Date.now() - ms(call.createdAt) > STALE_RING_MS) {
    status = 'missed';
  }
  const duration = Number(call.duration) || 0;
  switch (status) {
    case 'ended':
      return { label: duration > 0 ? formatDuration(duration) : outgoing ? 'Outgoing' : 'Incoming', missed: false };
    case 'accepted':
      return { label: 'In progress', missed: false };
    case 'calling':
    case 'ringing':
      return { label: outgoing ? 'Calling…' : 'Ringing…', missed: false };
    case 'rejected':
      return { label: 'Declined', missed: false };
    case 'cancelled':
      return outgoing ? { label: 'Cancelled', missed: false } : { label: 'Missed', missed: true };
    case 'missed':
    default:
      return outgoing ? { label: 'No answer', missed: false } : { label: 'Missed', missed: true };
  }
}

/**
 * WhatsApp-style call log: every audio and video call, made or received,
 * newest first, with how it ended and a button to call back.
 */
export default function CallHistoryList({ search = '' }: { search?: string }) {
  const uid = auth.currentUser?.uid;
  const [calls, setCalls] = useState<CallRow[] | null>(null);

  useEffect(() => {
    if (!uid) {
      setCalls([]);
      return;
    }
    const sides: Record<'out' | 'in', CallSession[]> = { out: [], in: [] };
    const emit = () => {
      const rows: CallRow[] = [];
      const seen = new Set<string>();
      (['out', 'in'] as const).forEach((side) =>
        sides[side].forEach((c) => {
          if (seen.has(c.id)) return;
          seen.add(c.id);
          const outgoing = c.callerId === uid;
          const { label, missed } = describe(c, outgoing);
          rows.push({
            id: c.id,
            outgoing,
            otherId: outgoing ? c.calleeId : c.callerId,
            otherName: (outgoing ? c.calleeName : c.callerName) || 'Unknown',
            otherImage: ensureMediaUrl((outgoing ? c.calleeImage : c.callerImage) || ''),
            callType: c.callType === 'video' ? 'video' : 'audio',
            label,
            missed,
            at: ms(c.startTime) || ms(c.createdAt),
          });
        })
      );
      setCalls(rows.sort((a, b) => b.at - a.at));
    };
    const listen = (side: 'out' | 'in') =>
      onSnapshot(
        query(collection(db, 'call_sessions'), where(side === 'out' ? 'callerId' : 'calleeId', '==', uid)),
        (snap) => {
          sides[side] = snap.docs.map((d) => ({ ...(d.data() as CallSession), id: d.id }));
          emit();
        },
        (e) => {
          console.error('[CallHistory] Could not load calls:', e);
          setCalls((cur) => cur ?? []);
        }
      );
    const stops = [listen('out'), listen('in')];
    return () => stops.forEach((s) => s());
  }, [uid]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (calls ?? []).filter((c) => !q || c.otherName.toLowerCase().includes(q));
  }, [calls, search]);

  const callBack = async (c: CallRow) => {
    try {
      const p = (await getDoc(doc(db, 'profiles', c.otherId))).data();
      const rate = c.callType === 'video' ? p?.videoCallRatePerMinute ?? p?.callRate : p?.audioCallRatePerMinute ?? p?.callRate;
      router.push({
        pathname: '/call/[expertId]',
        params: {
          expertId: c.otherId,
          expertName: p?.name || c.otherName,
          expertImage: p?.avatarUrl ? ensureMediaUrl(p.avatarUrl) : c.otherImage,
          callType: c.callType,
          callRate: String(Number(rate) || 0),
        },
      });
    } catch (e) {
      console.error('[CallHistory] Could not start call:', e);
      Alert.alert('Couldn’t start the call', 'Please check your connection and try again.');
    }
  };

  if (calls === null) {
    return (
      <View style={styles.empty}>
        <ActivityIndicator size="large" color={tc('#2563EB')} />
      </View>
    );
  }

  if (visible.length === 0) {
    return (
      <View style={styles.empty}>
        <Phone size={44} color={tc('#CBD5E1')} />
        <Text style={styles.emptyTitle}>{search ? 'No calls found' : 'No calls yet'}</Text>
        <Text style={styles.emptyText}>
          {search ? 'Try a different name' : 'Your audio and video calls will appear here.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {visible.map((c, i) => {
        const Arrow = c.missed ? PhoneMissed : c.outgoing ? PhoneOutgoing : PhoneIncoming;
        const arrowColor = c.missed ? tc('#DC2626') : c.outgoing ? tc('#16A34A') : tc('#2563EB');
        return (
          <View key={c.id} style={[styles.row, i < visible.length - 1 && styles.rowDivider]}>
            <Avatar uri={c.otherImage} name={c.otherName} style={styles.avatar} />
            <View style={styles.body}>
              <Text style={[styles.name, c.missed && styles.missedText]} numberOfLines={1}>
                {c.otherName}
              </Text>
              <View style={styles.metaRow}>
                <Arrow size={14} color={arrowColor} />
                <Text style={styles.meta} numberOfLines={1}>
                  {c.callType === 'video' ? 'Video' : 'Voice'} · {c.label} · {formatWhen(c.at)}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.callBack}
              onPress={() => callBack(c)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`${c.callType === 'video' ? 'Video' : 'Voice'} call ${c.otherName}`}
            >
              {c.callType === 'video' ? <Video size={20} color={tc('#2563EB')} /> : <Phone size={20} color={tc('#2563EB')} />}
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
}

const styles = themedStyles({
  list: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  body: { flex: 1 },
  name: { fontSize: 15.5, fontWeight: '600', color: '#0F172A' },
  missedText: { color: '#DC2626' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  meta: { flex: 1, fontSize: 13, color: '#64748B' },
  callBack: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { alignItems: 'center', paddingVertical: 60, gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: '#334155', marginTop: 6 },
  emptyText: { fontSize: 13.5, color: '#94A3B8', textAlign: 'center', paddingHorizontal: 24 },
});
