import React, { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, SafeAreaView, Image, ActivityIndicator, Alert } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MessageCircle, Clock, AlertCircle, Phone, Camera } from 'lucide-react-native';
import { db, auth } from '../../config/firebase';
import { collection, onSnapshot, getDoc, doc, getDocs, query, orderBy, where, limit, getCountFromServer } from 'firebase/firestore';
import { ensureMediaUrl } from '../../utils/firebaseStorageUrl';
import GradientHeader from '../../components/GradientHeader';
import PageBackground from '../../components/PageBackground';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

interface ChatSession {
  id: string;
  user1Id: string;
  user2Id: string;
  otherUserId: string;
  otherUserName: string;
  otherUserImage?: string;
  lastMessage?: string;
  lastMessageAt: any;
  createdAt: string;
  messageCount?: number;
  unreadCount?: number;
  isActive: boolean;
}

export default function ChatTabScreen() {
  useThemeRefresh();
  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);

  // Live listeners for this user's sessions; replaced on every focus, removed on blur.
  const unsubscribersRef = useRef<(() => void)[]>([]);
  const profileCacheRef = useRef(new Map<string, any>());

  const stopListening = () => {
    unsubscribersRef.current.forEach((u) => u());
    unsubscribersRef.current = [];
  };

  /** Builds one list row: the other person's profile, last message and unread count, fetched in parallel. */
  const buildSession = async (id: string, data: any, uid: string): Promise<ChatSession | null> => {
    const { user1Id, user2Id, createdAt, lastMessageAt } = data;
    const otherUserId = user1Id === uid ? user2Id : user1Id;
    if (!otherUserId) return null;
    const messagesRef = collection(db, 'chat_sessions', id, 'messages');

    const cached = profileCacheRef.current.get(otherUserId);
    const [profile, lastSnap, unreadSnap, countSnap] = await Promise.all([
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
      getCountFromServer(messagesRef).catch(() => null),
    ]);
    if (!profile) return null;

    const lastMsg = lastSnap?.docs[0]?.data();
    const lastTime = lastMsg?.timestamp || lastMessageAt;
    const lastMsgTime = lastTime?.toDate?.() || new Date(lastTime || 0);
    return {
      id,
      user1Id,
      user2Id,
      otherUserId,
      otherUserName: profile.name || 'Unknown',
      otherUserImage: ensureMediaUrl(profile.avatarUrl),
      lastMessage: lastMsg?.text?.substring(0, 50) || (lastMsg?.imageUrl ? '📷 Photo' : 'No messages yet'),
      lastMessageAt: lastTime,
      createdAt,
      messageCount: countSnap?.data().count ?? 0,
      unreadCount: unreadSnap?.size ?? 0,
      isActive: Date.now() - lastMsgTime.getTime() < 24 * 60 * 60 * 1000, // message within 24 hours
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
        list.sort((x, y) => {
          const tx = x.lastMessageAt?.toDate?.() || new Date(x.lastMessageAt || 0);
          const ty = y.lastMessageAt?.toDate?.() || new Date(y.lastMessageAt || 0);
          return ty.getTime() - tx.getTime();
        });
        setSessions(list);
        setTotalUnreadCount(list.reduce((n, s) => n + (s.unreadCount || 0), 0));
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

  const formatTime = (timestamp: any) => {
    if (!timestamp) return '';
    try {
      const date = timestamp.toDate?.() || new Date(timestamp);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);

      if (diffMins < 1) return 'now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
      return `${Math.floor(diffMins / 1440)}d ago`;
    } catch {
      return '';
    }
  };

  const openChat = (session: ChatSession) => {
    router.push({
      pathname: '/chat/[expertId]',
      params: {
        expertId: session.otherUserId,
        expertName: session.otherUserName,
        expertImage: session.otherUserImage || ''
      }
    });
  };

  const startCall = (session: ChatSession, callType: 'audio' | 'video') => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }

    router.push({
      pathname: '/call/[expertId]',
      params: {
        expertId: session.otherUserId,
        expertName: session.otherUserName,
        expertImage: session.otherUserImage || '',
        callType: callType,
        callRate: '50', // Default call rate
        fromChat: 'true',
        chatSessionId: 'temp_id' // Will be updated later
      }
    });
  };

  const activeSessions = sessions.filter(s => s.isActive);
  const historySessions = sessions.filter(s => !s.isActive);

  const displaySessions = activeTab === 'active' ? activeSessions : historySessions;

  const SessionCard = ({ session }: { session: ChatSession }) => (
    <View style={[
      styles.sessionCard,
      session.unreadCount && session.unreadCount > 0 && styles.sessionCardUnread
    ]}>
      <TouchableOpacity 
        style={styles.sessionTouchable}
        onPress={() => openChat(session)}
      >
        <View style={styles.avatarContainer}>
          <Image
            source={{
              uri: session.otherUserImage || 'https://images.pexels.com/photos/3778603/pexels-photo-3778603.jpeg?auto=compress&cs=tinysrgb&w=400'
            }}
            style={styles.avatar}
          />
          {session.unreadCount && session.unreadCount > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{session.unreadCount}</Text>
            </View>
          )}
        </View>
        
        <View style={styles.sessionInfo}>
          <View style={styles.userNameRow}>
            <Text style={[
              styles.userName,
              session.unreadCount && session.unreadCount > 0 && styles.userNameUnread
            ]}>
              {session.otherUserName}
            </Text>
            {session.messageCount > 0 && (
              <View style={styles.countContainer}>
                <Text style={styles.messageCount}>
                  {session.messageCount} msg{session.messageCount !== 1 ? 's' : ''}
                </Text>
              </View>
            )}
          </View>
          <Text style={[
            styles.lastMessage,
            session.unreadCount && session.unreadCount > 0 && styles.lastMessageUnread
          ]} numberOfLines={1}>
            {session.lastMessage || 'No messages yet'}
          </Text>
          <View style={styles.chatStatusRow}>
            <Text style={styles.chatStatus}>
              {session.messageCount === 0 ? '📋 New Chat' : '💬 Active Chat'}
            </Text>
            {session.unreadCount && session.unreadCount > 0 && (
              <View style={styles.unreadIndicator}>
                <AlertCircle size={14} color={tc("#EF4444")} />
                <Text style={styles.unreadIndicatorText}>{session.unreadCount} unread</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.timeInfo}>
          <Text style={styles.timeText}>{formatTime(session.lastMessageAt)}</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.callButtonsContainer}>
        <TouchableOpacity 
          style={styles.callButton}
          onPress={() => startCall(session, 'audio')}
        >
          <Phone size={18} color={tc("#10B981")} />
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.videoCallButton}
          onPress={() => startCall(session, 'video')}
        >
          <Camera size={18} color={tc("#3B82F6")} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Messages</Text>
          {totalUnreadCount > 0 && (
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{totalUnreadCount}</Text>
            </View>
          )}
        </View>
      </GradientHeader>

      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'active' && styles.tabActive]}
          onPress={() => setActiveTab('active')}
        >
          <Text style={[styles.tabText, activeTab === 'active' && styles.tabTextActive]}>
            Active ({activeSessions.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'history' && styles.tabActive]}
          onPress={() => setActiveTab('history')}
        >
          <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
            History ({historySessions.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={tc("#2563EB")} />
            <Text style={styles.loadingText}>Loading chats...</Text>
          </View>
        ) : displaySessions.length === 0 ? (
          <View style={styles.emptyState}>
            {activeTab === 'active' ? (
              <>
                <MessageCircle size={48} color={tc("#D1D5DB")} />
                <Text style={styles.emptyText}>No active chats</Text>
                <Text style={styles.emptySubtext}>Start a conversation with an expert</Text>
              </>
            ) : (
              <>
                <Clock size={48} color={tc("#D1D5DB")} />
                <Text style={styles.emptyText}>No chat history</Text>
                <Text style={styles.emptySubtext}>Your past chats will appear here</Text>
              </>
            )}
          </View>
        ) : (
          displaySessions.map((session) => (
            <SessionCard key={session.id} session={session} />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC'
  },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB'
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  headerTitle: {
    // Same size as the other tab titles (Home greeting, Find Experts).
    fontSize: 24,
    fontFamily: 'Inter-Bold',
    color: '#FFFFFF'
  },
  headerBadge: {
    backgroundColor: '#DC2626',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center'
  },
  headerBadgeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter-Bold',
    fontSize: 12
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB'
  },
  tab: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent'
  },
  tabActive: {
    borderBottomColor: '#2563EB'
  },
  tabText: {
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    color: '#64748B'
  },
  tabTextActive: {
    color: '#1D4ED8'
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 100
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#6B7280'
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
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB'
  },
  sessionCardUnread: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA'
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 12
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#E5E7EB'
  },
  unreadBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: '#DC2626',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF'
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontFamily: 'Inter-Bold',
    fontSize: 11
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
    color: '#1F2937',
    flex: 1
  },
  userNameUnread: {
    color: '#991B1B',
    fontFamily: 'Inter-Bold'
  },
  countContainer: {
    marginLeft: 8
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
  lastMessageUnread: {
    color: '#1F2937',
    fontFamily: 'Inter-Medium'
  },
  chatStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  chatStatus: {
    fontSize: 11,
    color: '#059669',
    fontFamily: 'Inter-Medium'
  },
  unreadIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4
  },
  unreadIndicatorText: {
    fontSize: 11,
    fontFamily: 'Inter-SemiBold',
    color: '#DC2626'
  },
  timeInfo: {
    alignItems: 'flex-end',
    gap: 8
  },
  timeText: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#9CA3AF'
  },
  sessionTouchable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center'
  },
  callButtonsContainer: {
    flexDirection: 'row',
    gap: 8,
    marginLeft: 12,
    alignItems: 'center'
  },
  callButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#10B981'
  },
  videoCallButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#3B82F6'
  }
});
