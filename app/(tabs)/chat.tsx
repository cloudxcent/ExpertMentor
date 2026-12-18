import React, { useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, SafeAreaView, ActivityIndicator, TextInput } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MessageCircle, Search, X, CheckCheck, Check, Camera, FileText } from 'lucide-react-native';
import { db, auth } from '../../config/firebase';
import { collection, onSnapshot, getDoc, doc, getDocs, query, orderBy, where, limit } from 'firebase/firestore';
import { ensureMediaUrl } from '../../utils/firebaseStorageUrl';
import GradientHeader from '../../components/GradientHeader';
import PageBackground from '../../components/PageBackground';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';
import Avatar from '../../components/Avatar';
import { useIsOnline } from '../../utils/usePresence';
import CallHistoryList from '../../components/chat/CallHistoryList';

/** Green dot that follows the other person's live online status. */
function LiveOnlineDot({ userId, initial, style }: { userId: string; initial: boolean; style: any }) {
  return useIsOnline(userId, initial) ? <View style={style} /> : null;
}

type Preview = { kind: 'text' | 'photo' | 'file'; text: string };

interface ChatSession {
  id: string;
  otherUserId: string;
  otherUserName: string;
  otherUserImage?: string;
  isOnline?: boolean;
  preview: Preview | null;
  lastFromMe: boolean;
  lastRead: boolean;
  lastMessageAt: any;
  unreadCount: number;
}

/** What the row shows under the name, like WhatsApp: text, "📷 Photo", "📄 report.pdf". */
function previewOf(m: any): Preview | null {
  if (!m) return null;
  const items: any[] = Array.isArray(m.attachments) ? m.attachments : m.imageUrl ? [{ type: 'image' }] : [];
  const text = (m.text || '').trim();
  const photos = items.filter((a) => a.type === 'image').length;
  const files = items.filter((a) => a.type === 'file');
  if (photos && text !== '📸 Image') {
    // A caption wins over the generic label.
    if (text) return { kind: 'photo', text };
    return { kind: 'photo', text: photos > 1 ? `${photos} photos` : 'Photo' };
  }
  if (photos) return { kind: 'photo', text: photos > 1 ? `${photos} photos` : 'Photo' };
  if (files.length) return { kind: 'file', text: text || (files.length > 1 ? `${files.length} documents` : files[0].name || 'Document') };
  return text ? { kind: 'text', text } : null;
}

const toDate = (t: any): Date | null => {
  if (!t) return null;
  const d = t.toDate?.() || new Date(t);
  return isNaN(d.getTime()) ? null : d;
};

/** WhatsApp-style time: "10:42", "Yesterday", "Monday", "12/03/25". */
function formatListTime(t: any) {
  const date = toDate(t);
  if (!date) return '';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 24 * 60 * 60 * 1000;
  const ts = date.getTime();
  if (ts >= startOfToday) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (ts >= startOfToday - day) return 'Yesterday';
  if (ts >= startOfToday - 6 * day) return date.toLocaleDateString([], { weekday: 'long' });
  return date.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export default function ChatTabScreen() {
  useThemeRefresh();
  const [filter, setFilter] = useState<'all' | 'unread' | 'calls'>('all');
  const [search, setSearch] = useState('');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Live listeners for this user's sessions; replaced on every focus, removed on blur.
  const unsubscribersRef = useRef<(() => void)[]>([]);
  const profileCacheRef = useRef(new Map<string, any>());

  const stopListening = () => {
    unsubscribersRef.current.forEach((u) => u());
    unsubscribersRef.current = [];
  };

  /** Builds one list row: the other person's profile, last message and unread count, fetched in parallel. */
  const buildSession = async (id: string, data: any, uid: string): Promise<ChatSession | null> => {
    const { user1Id, user2Id, lastMessageAt } = data;
    const otherUserId = user1Id === uid ? user2Id : user1Id;
    if (!otherUserId) return null;
    const messagesRef = collection(db, 'chat_sessions', id, 'messages');

    const cached = profileCacheRef.current.get(otherUserId);
    const [profile, lastSnap, unreadSnap] = await Promise.all([
      cached
        ? Promise.resolve(cached)
        : getDoc(doc(db, 'profiles', otherUserId))
            .then((s) => {
              const p = s.exists() ? s.data() : null;
              if (p) profileCacheRef.current.set(otherUserId, p);
              return p;
            })
            .catch(() => null),
      getDocs(query(messagesRef, orderBy('timestamp', 'desc'), limit(1))).catch(() => null),
      getDocs(query(messagesRef, where('recipientId', '==', uid), where('isRead', '==', false))).catch(() => null),
    ]);
    if (!profile) return null;

    const lastMsg = lastSnap?.docs[0]?.data();
    return {
      id,
      otherUserId,
      otherUserName: profile.name || 'Unknown',
      otherUserImage: profile.avatarUrl ? ensureMediaUrl(profile.avatarUrl) : '',
      isOnline: !!profile.isOnline,
      preview: previewOf(lastMsg),
      lastFromMe: lastMsg?.senderId === uid,
      lastRead: !!lastMsg?.isRead,
      lastMessageAt: lastMsg?.timestamp || lastMessageAt || data.createdAt,
      unreadCount: unreadSnap?.size ?? 0,
    };
  };

  const loadUserAndSessions = async () => {
    stopListening();
    // Never leave the spinner up forever on a slow network.
    const loadingGuard = setTimeout(() => setIsLoading(false), 8000);
    try {
      await auth.authStateReady(); // auth may still be restoring right after app start
      const currentUser = auth.currentUser;
      if (!currentUser) {
        console.warn('[ChatTab] No authenticated user found');
        setIsLoading(false);
        clearTimeout(loadingGuard);
        return;
      }
      const uid = currentUser.uid;

      // Only this user's sessions (they can be on either side), not the whole collection.
      const sessionsRef = collection(db, 'chat_sessions');
      const docsBySide: Record<'a' | 'b', Map<string, any>> = { a: new Map(), b: new Map() };
      let version = 0;

      const rebuild = async () => {
        const myVersion = ++version;
        const all = new Map([...docsBySide.a, ...docsBySide.b]);
        const built = await Promise.all([...all].map(([id, data]) => buildSession(id, data, uid).catch(() => null)));
        if (myVersion !== version) return; // a newer snapshot arrived meanwhile
        const list = built.filter((s): s is ChatSession => !!s);
        list.sort((x, y) => (toDate(y.lastMessageAt)?.getTime() ?? 0) - (toDate(x.lastMessageAt)?.getTime() ?? 0));
        setSessions(list);
        setIsLoading(false);
        clearTimeout(loadingGuard);
      };

      const listen = (side: 'a' | 'b', field: 'user1Id' | 'user2Id') =>
        onSnapshot(
          query(sessionsRef, where(field, '==', uid)),
          (snapshot) => {
            docsBySide[side] = new Map(snapshot.docs.map((d) => [d.id, d.data()]));
            rebuild();
          },
          (error: any) => {
            console.error('[ChatTab] ✗ Listener error:', error?.code || error?.message || error);
            setIsLoading(false);
          }
        );

      unsubscribersRef.current = [listen('a', 'user1Id'), listen('b', 'user2Id')];
    } catch (error) {
      console.error('[ChatTab] ✗ Error loading sessions:', error);
      setIsLoading(false);
      clearTimeout(loadingGuard);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadUserAndSessions();
      return stopListening;
    }, [])
  );

  const openChat = (session: ChatSession) => {
    router.push({
      pathname: '/chat/[expertId]',
      params: {
        expertId: session.otherUserId,
        expertName: session.otherUserName,
        expertImage: session.otherUserImage || '',
      },
    });
  };

  const unreadChats = sessions.filter((s) => s.unreadCount > 0).length;
  const totalUnread = sessions.reduce((n, s) => n + s.unreadCount, 0);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter(
      (s) =>
        (filter === 'all' || s.unreadCount > 0) &&
        (!q || s.otherUserName.toLowerCase().includes(q) || s.preview?.text.toLowerCase().includes(q))
    );
  }, [sessions, filter, search]);

  const ChatRow = ({ session, last }: { session: ChatSession; last: boolean }) => {
    const unread = session.unreadCount > 0;
    const { preview } = session;
    const mutedColor = tc('#64748B');
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => openChat(session)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${session.otherUserName}${unread ? `, ${session.unreadCount} unread` : ''}`}
      >
        <View>
          <Avatar uri={session.otherUserImage} name={session.otherUserName} style={styles.avatar} />
          <LiveOnlineDot userId={session.otherUserId} initial={!!session.isOnline} style={styles.onlineDot} />
        </View>

        <View style={[styles.rowBody, !last && styles.rowDivider]}>
          <View style={styles.rowTop}>
            <Text style={styles.name} numberOfLines={1}>
              {session.otherUserName}
            </Text>
            <Text style={[styles.time, unread && styles.timeUnread]}>{formatListTime(session.lastMessageAt)}</Text>
          </View>

          <View style={styles.rowBottom}>
            <View style={styles.previewWrap}>
              {preview && session.lastFromMe ? (
                session.lastRead ? (
                  <CheckCheck size={16} color={tc('#2563EB')} style={styles.previewIcon} />
                ) : (
                  <Check size={16} color={mutedColor} style={styles.previewIcon} />
                )
              ) : null}
              {preview?.kind === 'photo' ? <Camera size={15} color={mutedColor} style={styles.previewIcon} /> : null}
              {preview?.kind === 'file' ? <FileText size={15} color={mutedColor} style={styles.previewIcon} /> : null}
              <Text
                style={[styles.preview, unread && styles.previewUnread, !preview && styles.previewEmpty]}
                numberOfLines={1}
              >
                {preview ? preview.text : 'Tap to start chatting'}
              </Text>
            </View>
            {unread ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{session.unreadCount > 99 ? '99+' : session.unreadCount}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Messages</Text>
          {totalUnread > 0 ? (
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{totalUnread > 99 ? '99+' : totalUnread}</Text>
            </View>
          ) : null}
        </View>
      </GradientHeader>

      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <Search size={18} color={tc('#94A3B8')} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder={filter === 'calls' ? 'Search calls' : 'Search chats'}
            placeholderTextColor={tc('#94A3B8')}
            returnKeyType="search"
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Clear search">
              <X size={16} color={tc('#94A3B8')} />
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.chips}>
          {(
            [
              ['all', 'All'],
              ['unread', unreadChats ? `Unread ${unreadChats}` : 'Unread'],
              ['calls', 'Calls'],
            ] as const
          ).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={[styles.chip, filter === key && styles.chipActive]}
              onPress={() => setFilter(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: filter === key }}
            >
              <Text style={[styles.chipText, filter === key && styles.chipTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
        {filter === 'calls' ? (
          <CallHistoryList search={search} />
        ) : isLoading ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="large" color={tc('#2563EB')} />
            <Text style={styles.emptySubtext}>Loading chats…</Text>
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.emptyState}>
            <MessageCircle size={48} color={tc('#CBD5E1')} />
            <Text style={styles.emptyText}>
              {search ? 'No chats found' : filter === 'unread' ? 'No unread chats' : 'No chats yet'}
            </Text>
            <Text style={styles.emptySubtext}>
              {search ? 'Try a different name' : filter === 'unread' ? 'You’re all caught up' : 'Start a conversation with an expert'}
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {visible.map((session, i) => (
              <ChatRow key={session.id} session={session} last={i === visible.length - 1} />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    // Same size as the other tab titles (Home greeting, Find Experts).
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerBadge: {
    backgroundColor: '#DC2626',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadgeText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  toolbar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 42,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#0F172A',
    paddingVertical: 0,
  },
  chips: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#DBEAFE',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#475569',
  },
  chipTextActive: {
    color: '#1D4ED8',
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  contentInner: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  list: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E5E7EB',
  },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  rowBody: {
    flex: 1,
    marginLeft: 12,
    paddingVertical: 13,
    paddingRight: 14,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
  },
  time: {
    fontSize: 12,
    color: '#94A3B8',
  },
  timeUnread: {
    color: '#2563EB',
    fontWeight: '600',
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 3,
  },
  previewWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewIcon: {
    marginRight: 4,
  },
  preview: {
    flex: 1,
    fontSize: 14,
    color: '#64748B',
  },
  previewUnread: {
    color: '#0F172A',
    fontWeight: '500',
  },
  previewEmpty: {
    fontStyle: 'italic',
    color: '#94A3B8',
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 100,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
    color: '#475569',
  },
  emptySubtext: {
    marginTop: 8,
    fontSize: 14,
    color: '#94A3B8',
  },
});
