import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, Inbox } from 'lucide-react-native';
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { ensureMediaUrl } from '../../utils/firebaseStorageUrl';
import { themedStyles, tc } from '../../utils/theme';
import Avatar from '../Avatar';

interface Waiting {
  sessionId: string;
  clientId: string;
  name: string;
  avatar: string;
  unread: number;
  preview: string;
  at: number;
}

const MAX_SHOWN = 5;

function previewOf(m: any): string {
  if (!m) return '';
  const text = (m.text || '').trim();
  const items: any[] = Array.isArray(m.attachments) ? m.attachments : m.imageUrl ? [{ type: 'image' }] : [];
  if (text && text !== '📸 Image') return text;
  if (items.some((a) => a.type === 'image')) return '📷 Photo';
  if (items.length) return '📄 Document';
  return text;
}

/**
 * Incoming requests for an expert: clients whose messages are still unread,
 * newest first. Tapping one opens that chat.
 */
export default function WaitingClients() {
  const uid = auth.currentUser?.uid;
  const [items, setItems] = useState<Waiting[] | null>(null);
  const names = useRef(new Map<string, { name: string; avatar: string }>());

  useEffect(() => {
    if (!uid) return;
    const sides: Record<'a' | 'b', Map<string, any>> = { a: new Map(), b: new Map() };
    let version = 0;

    const rebuild = async () => {
      const mine = ++version;
      const all = [...new Map([...sides.a, ...sides.b])];
      const built = await Promise.all(
        all.map(async ([sessionId, data]): Promise<Waiting | null> => {
          const clientId = data.user1Id === uid ? data.user2Id : data.user1Id;
          if (!clientId) return null;
          const messages = collection(db, 'chat_sessions', sessionId, 'messages');
          const unreadSnap = await getDocs(
            query(messages, where('recipientId', '==', uid), where('isRead', '==', false))
          ).catch(() => null);
          if (!unreadSnap || unreadSnap.empty) return null;
          const lastSnap = await getDocs(query(messages, orderBy('timestamp', 'desc'), limit(1))).catch(() => null);
          const last = lastSnap?.docs[0]?.data();
          let who = names.current.get(clientId);
          if (!who) {
            const p = await getDoc(doc(db, 'profiles', clientId)).catch(() => null);
            const d = p?.data();
            who = { name: d?.name && d.name !== 'Unknown' ? d.name : 'Client', avatar: d?.avatarUrl ? ensureMediaUrl(d.avatarUrl) : '' };
            names.current.set(clientId, who);
          }
          const at = last?.timestamp?.toDate?.()?.getTime?.() ?? 0;
          return { sessionId, clientId, ...who, unread: unreadSnap.size, preview: previewOf(last), at };
        })
      );
      if (mine !== version) return;
      setItems(built.filter((x): x is Waiting => !!x).sort((x, y) => y.at - x.at));
    };

    const sessions = collection(db, 'chat_sessions');
    const listen = (side: 'a' | 'b', field: 'user1Id' | 'user2Id') =>
      onSnapshot(
        query(sessions, where(field, '==', uid)),
        (snap) => {
          sides[side] = new Map(snap.docs.map((d) => [d.id, d.data()]));
          rebuild();
        },
        () => setItems((cur) => cur ?? [])
      );
    const stops = [listen('a', 'user1Id'), listen('b', 'user2Id')];
    return () => stops.forEach((s) => s());
  }, [uid]);

  const open = (w: Waiting) =>
    router.push({ pathname: '/chat/[expertId]', params: { expertId: w.clientId, expertName: w.name } });

  const total = items?.reduce((n, w) => n + w.unread, 0) ?? 0;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.title}>Incoming requests</Text>
        {total > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{total > 99 ? '99+' : total}</Text>
          </View>
        ) : null}
      </View>

      {items === null ? (
        <View style={styles.empty}>
          <ActivityIndicator color={tc('#2563EB')} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Inbox size={28} color={tc('#94A3B8')} />
          <Text style={styles.emptyTitle}>No one is waiting</Text>
          <Text style={styles.emptyText}>New client messages will appear here.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {items.slice(0, MAX_SHOWN).map((w, i) => (
            <TouchableOpacity
              key={w.sessionId}
              style={[styles.row, i < Math.min(items.length, MAX_SHOWN) - 1 && styles.rowDivider]}
              onPress={() => open(w)}
              accessibilityRole="button"
              accessibilityLabel={`Reply to ${w.name}, ${w.unread} unread`}
            >
              <Avatar uri={w.avatar} name={w.name} style={styles.avatar} />
              <View style={styles.rowBody}>
                <Text style={styles.name} numberOfLines={1}>
                  {w.name}
                </Text>
                <Text style={styles.preview} numberOfLines={1}>
                  {w.preview || 'New message'}
                </Text>
              </View>
              <View style={styles.count}>
                <Text style={styles.countText}>{w.unread}</Text>
              </View>
              <ChevronRight size={18} color={tc('#94A3B8')} />
            </TouchableOpacity>
          ))}
          {items.length > MAX_SHOWN ? (
            <TouchableOpacity style={styles.more} onPress={() => router.push('/(tabs)/chat')}>
              <Text style={styles.moreText}>See all {items.length} waiting chats</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles({
  section: {},
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  badge: { backgroundColor: '#DC2626', borderRadius: 10, minWidth: 20, height: 20, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  empty: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    paddingVertical: 22,
    gap: 4,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '600', color: '#334155', marginTop: 4 },
  emptyText: { fontSize: 12.5, color: '#94A3B8' },
  list: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  rowBody: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  preview: { fontSize: 13, color: '#64748B', marginTop: 2 },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  more: { paddingVertical: 12, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  moreText: { fontSize: 14, fontWeight: '600', color: '#2563EB' },
});
