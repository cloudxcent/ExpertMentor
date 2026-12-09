import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, SafeAreaView, ActivityIndicator } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, MessageCircle } from 'lucide-react-native';
import { db, auth } from '../config/firebase';
import { collection, onSnapshot, getDoc, doc, getDocs, query, orderBy, where, limit, getCountFromServer } from 'firebase/firestore';
import { ensureMediaUrl } from '../utils/firebaseStorageUrl';
import GradientHeader from '../components/GradientHeader';
import PageBackground from '../components/PageBackground';
import { Mode, viewModeOf } from '../utils/userMode';
import { useThemeRefresh, themedStyles, tc } from '../utils/theme';
import Avatar from '../components/Avatar';

interface ChatSession {
  id: string;
  otherUserId: string;
  otherUserName: string;
  otherUserImage?: string;
  lastMessage: string;
  lastMessageAt: any;
  messageCount: number;
}

function previewOf(m: any): string {
  if (!m) return '';
  const text = (m.text || '').trim();
  const items: any[] = Array.isArray(m.attachments) ? m.attachments : m.imageUrl ? [{ type: 'image' }] : [];
  if (text && text !== '📸 Image') return text;
  if (items.some((a) => a.type === 'image')) return '📷 Photo';
  if (items.length) return '📄 Document';
  return text;
}

const toMillis = (t: any): number => {
  if (!t) return 0;
  const d = t.toDate?.() ?? new Date(t);
  const ms = d.getTime?.();
  return Number.isFinite(ms) ? ms : 0;
};

/**
 * Every conversation the user is part of — whether they started it or the other
 * person did — in both Advice and Expert mode. Stays live while open.
 */
export default function MySessionsScreen() {
  useThemeRefresh();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [mode, setMode] = useState<Mode>('client');
  const [isLoading, setIsLoading] = useState(true);

  useFocusEffect(
    React.useCallback(() => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        setIsLoading(false);
        return;
      }
      let cancelled = false;
      let version = 0;
      const sides: Record<'a' | 'b', Map<string, any>> = { a: new Map(), b: new Map() };
      const people = new Map<string, { name: string; avatar: string }>();

      getDoc(doc(db, 'profiles', uid))
        .then((s) => !cancelled && setMode(s.exists() ? viewModeOf(s.data()) : 'client'))
        .catch(() => {});

      const rebuild = async () => {
        const mine = ++version;
        const all = [...new Map([...sides.a, ...sides.b])];
        const rows = await Promise.all(
          all.map(async ([id, data]): Promise<ChatSession | null> => {
            const otherUserId = data.user1Id === uid ? data.user2Id : data.user1Id;
            if (!otherUserId) return null;
            const messages = collection(db, 'chat_sessions', id, 'messages');
            let who = people.get(otherUserId);
            const [profileSnap, lastSnap, countSnap] = await Promise.all([
              who ? Promise.resolve(null) : getDoc(doc(db, 'profiles', otherUserId)).catch(() => null),
              getDocs(query(messages, orderBy('timestamp', 'desc'), limit(1))).catch(() => null),
              getCountFromServer(messages).catch(() => null),
            ]);
            if (!who) {
              const p = profileSnap?.data();
              // Keep the chat even if the other person's profile is gone.
              who = { name: p?.name || 'Unknown user', avatar: p?.avatarUrl ? ensureMediaUrl(p.avatarUrl) : '' };
              people.set(otherUserId, who);
            }
            const last = lastSnap?.docs[0]?.data();
            return {
              id,
              otherUserId,
              otherUserName: who.name,
              otherUserImage: who.avatar,
              lastMessage: previewOf(last) || 'No messages yet',
              lastMessageAt: last?.timestamp || data.lastMessageAt || data.createdAt,
              messageCount: countSnap?.data().count ?? (last ? 1 : 0),
            };
          })
        );
        if (cancelled || mine !== version) return;
        setSessions(
          rows.filter((r): r is ChatSession => !!r).sort((x, y) => toMillis(y.lastMessageAt) - toMillis(x.lastMessageAt))
        );
        setIsLoading(false);
      };

      const listen = (side: 'a' | 'b', field: 'user1Id' | 'user2Id') =>
        onSnapshot(
          query(collection(db, 'chat_sessions'), where(field, '==', uid)),
          (snap) => {
            sides[side] = new Map(snap.docs.map((d) => [d.id, d.data()]));
            rebuild();
          },
          (error) => {
            console.error('[MySessions] Listener error:', error);
            setIsLoading(false);
          }
        );
      const stops = [listen('a', 'user1Id'), listen('b', 'user2Id')];
      return () => {
        cancelled = true;
        stops.forEach((s) => s());
      };
    }, [])
  );

  const formatTime = (timestamp: any) => {
    const ms = toMillis(timestamp);
    if (!ms) return '';
    const diffMins = Math.floor((Date.now() - ms) / 60000);
    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return `${Math.floor(diffMins / 1440)}d ago`;
  };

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

  const isExpert = mode === 'expert';

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
          <ArrowLeft size={24} color={tc("#FFFFFF")} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Sessions</Text>
        <View style={styles.headerSpacer} />
      </GradientHeader>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tc("#2563EB")} />
          <Text style={styles.loadingText}>Loading sessions...</Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
          {sessions.length === 0 ? (
            <View style={styles.emptyState}>
              <MessageCircle size={48} color={tc("#D1D5DB")} />
              <Text style={styles.emptyText}>No sessions yet</Text>
              <Text style={styles.emptySubtext}>
                {isExpert ? 'Chats with your clients will appear here.' : 'Start a conversation with an expert.'}
              </Text>
            </View>
          ) : (
            sessions.map((session) => (
              <TouchableOpacity
                key={session.id}
                style={styles.sessionCard}
                onPress={() => openChat(session)}
                accessibilityRole="button"
                accessibilityLabel={`Open chat with ${session.otherUserName}`}
              >
                <Avatar uri={session.otherUserImage} name={session.otherUserName} style={styles.avatar} />

                <View style={styles.sessionInfo}>
                  <View style={styles.userNameRow}>
                    <Text style={styles.userName} numberOfLines={1}>
                      {session.otherUserName}
                    </Text>
                    <Text style={styles.messageCount}>
                      {session.messageCount} msg{session.messageCount !== 1 ? 's' : ''}
                    </Text>
                  </View>
                  <Text style={styles.lastMessage} numberOfLines={1}>
                    {session.lastMessage}
                  </Text>
                  <Text style={styles.chatStatus}>
                    {session.messageCount === 0 ? '📋 New chat' : isExpert ? '💬 Client chat' : '💬 Active chat'}
                  </Text>
                </View>

                <View style={styles.timeInfo}>
                  <Text style={styles.timeText}>{formatTime(session.lastMessageAt)}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = themedStyles({
  listContent: { paddingTop: 16, paddingBottom: 32 },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#6B7280'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB'
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF'
  },
  headerSpacer: {
    width: 24
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 100
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#6B7280'
  },
  emptySubtext: {
    marginTop: 8,
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#9CA3AF'
  },
  sessionsContainer: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  expertSessionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginVertical: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#2563EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  sessionHeader: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  clientAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    marginRight: 12,
    backgroundColor: '#E5E7EB'
  },
  clientInfo: {
    flex: 1,
  },
  clientNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  clientName: {
    fontSize: 15,
    fontFamily: 'Inter-Bold',
    color: '#111827',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF',
  },
  sessionType: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    marginBottom: 2,
  },
  sessionDate: {
    fontSize: 11,
    fontFamily: 'Inter-Regular',
    color: '#9CA3AF',
  },
  sessionDetails: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderTopColor: '#E5E7EB',
    borderBottomColor: '#E5E7EB',
  },
  detailItem: {
    alignItems: 'center',
    gap: 4,
  },
  detailLabel: {
    fontSize: 11,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
  },
  detailValue: {
    fontSize: 13,
    fontFamily: 'Inter-Bold',
    color: '#111827',
  },
  joinButton: {
    flexDirection: 'row',
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  joinButtonText: {
    fontSize: 13,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF',
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginRight: 12,
    backgroundColor: '#E5E7EB'
  },
  sessionInfo: {
    flex: 1
  },
  userNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  userName: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937'
  },
  messageCount: {
    fontSize: 12,
    fontFamily: 'Inter-Medium',
    color: '#2563EB',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4
  },
  lastMessage: {
    fontSize: 13,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    marginBottom: 4
  },
  chatStatus: {
    fontSize: 11,
    color: '#059669',
    fontFamily: 'Inter-Medium'
  },
  timeInfo: {
    alignItems: 'flex-end',
    gap: 8
  },
  timeText: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#9CA3AF'
  }
});
