import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, SafeAreaView, Image, KeyboardAvoidingView, Platform, ActivityIndicator, Modal, FlatList, Alert, Pressable, Linking } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Send, Phone, Camera, MoreVertical, Wallet, Plus, Smile, Paperclip, X, ImageIcon, FileText, Download } from 'lucide-react-native';
import { db, auth } from '../../config/firebase';
import { collection, addDoc, query, where, orderBy, onSnapshot, serverTimestamp, getDoc, doc, setDoc, getDocs, updateDoc } from 'firebase/firestore';
import { ensureMediaUrl } from '../../utils/firebaseStorageUrl';
import { createMessageNotification } from '../../utils/notifications';
import { api } from '../../utils/api.firebase';
import { formatCurrency } from '../../utils/pricing';
import GradientHeader from '../../components/GradientHeader';
import PageBackground from '../../components/PageBackground';
import Avatar from '../../components/Avatar';
import ImageViewer from '../../components/chat/ImageViewer';
import {
  AttachmentError,
  ChatAttachment,
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
  PendingAttachment,
  fileBadge,
  formatBytes,
  pickDocuments,
  pickFromCamera,
  pickFromGallery,
  openAttachment,
  packIntoMessages,
  uploadAttachment,
} from '../../utils/chatAttachments';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';
import { useIsOnline } from '../../utils/usePresence';
import { recordSessionCharge } from '../../utils/sessionBilling';

interface Message {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  timestamp: any;
  createdAt: string;
  isRead: boolean;
  imageUrl?: string;
  mediaType?: 'image' | 'file' | 'text';
  attachments?: ChatAttachment[];
}

/** Attachments of a message, including the single imageUrl older messages used. */
const attachmentsOf = (m: Message): ChatAttachment[] =>
  m.attachments?.length
    ? m.attachments
    : m.imageUrl
      ? [{ type: 'image', url: m.imageUrl, name: 'Photo', mimeType: 'image/jpeg' }]
      : [];

/** Text shown in notifications / chat lists for a message with attachments. */
function attachmentSummary(items: { type: 'image' | 'file' }[]) {
  const photos = items.filter((a) => a.type === 'image').length;
  const files = items.length - photos;
  const parts = [];
  if (photos) parts.push(photos === 1 ? '📷 Photo' : `📷 ${photos} photos`);
  if (files) parts.push(files === 1 ? '📎 File' : `📎 ${files} files`);
  return parts.join(', ');
}

// Placeholder text older versions stored alongside an image; hide it under the photo.
const LEGACY_IMAGE_TEXT = '📸 Image';

/** When a message was sent (a just-sent message has no server time yet: use its local time). */
const messageDate = (m: { timestamp?: any; createdAt?: string }): Date | null => {
  const d = m?.timestamp?.toDate?.() ?? (m?.createdAt ? new Date(m.createdAt) : null);
  return d && !isNaN(d.getTime()) ? d : null;
};

const dayKeyOf = (m: { timestamp?: any; createdAt?: string }): string => {
  const d = messageDate(m);
  return d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : '';
};

/** WhatsApp-style day label: Today, Yesterday, a weekday this past week, otherwise the date. */
const dayLabel = (d: Date | null): string => {
  if (!d) return '';
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
};

const EMOJIS = ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '☺️', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😚', '😙', '😋', '😛', '😜', '🤪', '😎', '🤓', '🧐', '😕', '😟', '🙁', '☹️', '😲', '😳', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '💅', '💪', '👂', '👃', '🧠', '🦷', '⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🏉', '🎳', '🏓', '🏸', '🏒', '🏑', '🥍', '🏏', '⛳', '🎣', '🎯', '🎮', '🎲', '🎰', '🎪', '🎨', '🎬', '🎤', '🎧', '🎼', '🎹', '🥁', '🎷', '🎺', '🎸', '🎻', '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🍞', '🥐', '🥯', '🍠', '🥔', '🍟', '🍗', '🍖', '🌭', '🍔', '🍕', '🥪', '🥙', '🌮', '🌯', '🥗', '🥘', '🍝', '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🍤', '🍙', '🍚', '🍘', '🍥', '🍢', '🍡', '🍧', '🍨', '🍦', '🍰', '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪', '☕', '🍵', '🍶', '🍾', '🍷', '🍸', '🍹', '🍺', '🍻', '🥂'];

export default function ChatScreen() {
  useThemeRefresh();
  const { expertId, expertName, expertImage, chatRate } = useLocalSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [expertDetails, setExpertDetails] = useState<any>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [attachError, setAttachError] = useState('');
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  
  // Balance checking states
  const [userBalance, setUserBalance] = useState<number>(0);
  const [isCheckingBalance, setIsCheckingBalance] = useState(false);
  const [showBalanceModal, setShowBalanceModal] = useState(false);
  const [chatRatePerMinute, setChatRatePerMinute] = useState<number>(0);
  const [callRatePerMinute, setCallRatePerMinute] = useState<number>(0);
  const [isRateLoaded, setIsRateLoaded] = useState(false);
  
  // Session billing states
  const [isChatActive, setIsChatActive] = useState(false);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [deductedAmount, setDeductedAmount] = useState<number>(0);
  const [hasAddedBalance, setHasAddedBalance] = useState(false);
  const [payerId, setPayerId] = useState<string | null>(null); // Track who initiated/paid for chat
  
  const scrollViewRef = useRef<ScrollView>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const hasScrolledRef = useRef(false);

  const expert = Array.isArray(expertId) ? expertId[0] : expertId;
  const expertOnline = useIsOnline(expert as string | undefined);

  useEffect(() => {
    initializeChat();

    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }
    };
  }, []);

  const initializeChat = async () => {
    // Never leave the user on the spinner: if the network is slow, show the
    // chat after a few seconds and let the realtime listener fill it in.
    const loadingGuard = setTimeout(() => setIsLoading(false), 8000);
    try {
      console.log('[Chat] Initializing with params - expertId:', expert, 'expertName:', expertName);

      const currentUser = auth.currentUser;
      if (!currentUser) {
        console.error('[Chat] ✗ No authenticated user found');
        setIsLoading(false);
        router.back();
        return;
      }
      if (!expert) {
        console.error('[Chat] ✗ No expert ID provided');
        setIsLoading(false);
        return;
      }

      setCurrentUserId(currentUser.uid);
      setCurrentUserName(currentUser.displayName || 'User');

      const chatSessionId = [currentUser.uid, expert].sort().join('_');
      setSessionId(chatSessionId); // starts the realtime message listener right away
      const sessionRef = doc(db, 'chat_sessions', chatSessionId);

      // Balance, expert profile and session are independent: fetch them together.
      setIsCheckingBalance(true);
      const [balanceResult, expertSnap, sessionSnap] = await Promise.all([
        api.getWalletBalance(currentUser.uid).catch(() => ({ success: false, balance: 0 })),
        getDoc(doc(db, 'profiles', expert as string)),
        getDoc(sessionRef),
      ]);
      const balance = balanceResult.success ? balanceResult.balance || 0 : 0;
      setUserBalance(balance);
      setIsCheckingBalance(false);

      const expertData = expertSnap.exists() ? expertSnap.data() : null;
      if (expertData) setExpertDetails(expertData);
      const resolvedChatRate = expertData?.chatRate
        ? parseFloat(expertData.chatRate)
        : parseFloat(chatRate as string) || 5;
      const resolvedCallRate = expertData?.callRate ? parseFloat(expertData.callRate) : resolvedChatRate;
      setChatRatePerMinute(resolvedChatRate);
      setCallRatePerMinute(resolvedCallRate);
      setIsRateLoaded(true);

      if (!sessionSnap.exists()) {
        setPayerId(currentUser.uid); // the initiator pays
        // Writes only resolve once the server acknowledges them, so don't block the UI on it.
        setDoc(sessionRef, {
          user1Id: currentUser.uid,
          user2Id: expert,
          payerId: currentUser.uid,
          createdAt: serverTimestamp(),
          lastMessageAt: serverTimestamp(),
          isActive: true,
        }).catch((e) => console.error('[Chat] ✗ Could not create session:', e));
        setIsChatActive(true);
        setSessionStartTime(Date.now());
        setDeductedAmount(0);
      } else {
        const existingPayerId = sessionSnap.data().payerId || sessionSnap.data().user1Id;
        setPayerId(existingPayerId);
        if (currentUser.uid !== existingPayerId) {
          setIsChatActive(true); // the expert joins free
        } else if (balance >= resolvedChatRate) {
          setIsChatActive(true);
          setSessionStartTime(Date.now());
          setDeductedAmount(0);
        } else {
          console.log('[Chat] ⚠ Payer needs to add balance. Current:', balance, 'Required:', resolvedChatRate);
        }
      }

      setIsLoading(false);

      // Mark this user's unread messages as read in the background.
      const messagesRef = collection(db, 'chat_sessions', chatSessionId, 'messages');
      getDocs(query(messagesRef, where('recipientId', '==', currentUser.uid), where('isRead', '==', false)))
        .then((unread) => Promise.all(unread.docs.map((d) => updateDoc(d.ref, { isRead: true }))))
        .catch((e) => console.log('[Chat] ⚠ Error marking messages as read:', e));
    } catch (error) {
      console.error('[Chat] ✗ Init error:', error);
      setIsCheckingBalance(false);
      setIsLoading(false);
    } finally {
      clearTimeout(loadingGuard);
    }
  };

  // Set up real-time message listener
  useEffect(() => {
    if (!sessionId || !currentUserId) {
      console.log('[Chat] 🚫 Listener setup skipped - sessionId:', sessionId, 'currentUserId:', currentUserId);
      return;
    }

    // Reset scroll flag when setting up listener
    hasScrolledRef.current = false;

    console.log('[Chat] 📡 Setting up listener for session:', sessionId, 'current user:', currentUserId);

    const messagesRef = collection(db, 'chat_sessions', sessionId, 'messages');
    const q = query(messagesRef, orderBy('timestamp', 'asc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        console.log('[Chat] 📨 Listener snapshot received:', snapshot.size, 'documents for session:', sessionId);
        const loadedMessages: Message[] = [];

        snapshot.forEach((doc) => {
          const data = doc.data();
          loadedMessages.push({
            id: doc.id,
            text: data.text || '',
            senderId: data.senderId || '',
            senderName: data.senderName || 'Unknown',
            receiverId: data.receiverId || '',
            timestamp: data.timestamp,
            createdAt: data.createdAt || new Date().toISOString(),
            isRead: data.isRead || false,
            imageUrl: data.imageUrl,
            mediaType: data.mediaType || 'text',
            attachments: Array.isArray(data.attachments) ? data.attachments : undefined,
          });
        });

        setMessages(loadedMessages);
        console.log('[Chat] ✓ Messages state updated with', loadedMessages.length, 'messages');

        // Delay scroll to ensure messages are rendered
        setTimeout(() => {
          try {
            scrollViewRef.current?.scrollToEnd({ animated: false });
          } catch (error) {
            console.log('[Chat] Scroll error:', error);
          }
        }, 200);
      },
      (error: any) => {
        console.error('[Chat] ✗ Listener error:', error?.code || error?.message || error);
      }
    );

    unsubscribeRef.current = unsubscribe;

    return () => {
      console.log('[Chat] 🔌 Unsubscribing listener for session:', sessionId);
      unsubscribe();
    };
  }, [sessionId, currentUserId]);

  // Auto-refresh balance when screen regains focus (after returning from wallet)
  useFocusEffect(
    useCallback(() => {
      const refreshBalance = async () => {
        try {
          const currentUser = auth.currentUser;
          if (currentUser) {
            const balanceResult = await api.getWalletBalance(currentUser.uid);
            const balance = balanceResult.success ? (balanceResult.balance || 0) : 0;
            setUserBalance(balance);
            console.log('[Chat] ✓ Balance refreshed on screen focus:', balance);
            
            // If user added balance, enable chat immediately
            if (balance >= chatRatePerMinute && !isChatActive) {
              setHasAddedBalance(true);
              setShowBalanceModal(false);
              setIsChatActive(true);
              setSessionStartTime(Date.now());
              setDeductedAmount(0);
              console.log('[Chat] ✓ User added balance, auto-enabling chat');
            }
          }
        } catch (balanceError) {
          console.warn('[Chat] ⚠ Error refreshing balance:', balanceError);
        }
      };

      refreshBalance();
    }, [isChatActive, chatRatePerMinute])
  );

  // Auto-deduct balance per minute ONLY from payer, not receiver
  useEffect(() => {
    if (!isChatActive || !sessionStartTime || userBalance <= 0 || !payerId) {
      return;
    }

    // Only run billing for the payer
    const isPayingUser = payerId === currentUserId;
    if (!isPayingUser) {
      console.log('[Chat] Current user is receiver - no billing applied');
      return;
    }

    const billingInterval = setInterval(async () => {
      const elapsedSeconds = Math.floor((Date.now() - sessionStartTime) / 1000);
      const elapsedMinutes = Math.ceil(elapsedSeconds / 60);
      const expectedDeduction = elapsedMinutes * chatRatePerMinute;
      const deductionNeeded = expectedDeduction - deductedAmount;

      if (deductionNeeded >= chatRatePerMinute && userBalance >= chatRatePerMinute) {
        // Record this chat visit in the session ledger and charge the payer's wallet
        // up to the total so far (the expert's app then credits their share).
        const result = await recordSessionCharge({
          recordId: `chat_${sessionId}_${sessionStartTime}`,
          kind: 'chat',
          clientId: currentUserId as string,
          expertId: expert as string,
          ratePerMinute: chatRatePerMinute,
          durationSeconds: elapsedSeconds,
          billedMinutes: elapsedMinutes,
          startedAt: new Date(sessionStartTime),
          sourceId: sessionId || undefined,
        });
        if (result.success) {
          setUserBalance(result.balance);
          setDeductedAmount(result.total);
        } else {
          console.error('[Chat] ✗ Chat billing failed:', result.error);
        }
      } else if (userBalance < chatRatePerMinute) {
        // Payer's balance exhausted - end session
        console.log('[Chat] ✗ Payer balance exhausted. Ending session.');
        setIsChatActive(false);
        setShowBalanceModal(true);
        Alert.alert('Balance Exhausted', 'Your chat session has ended due to insufficient balance.');
      }
    }, 60000); // Every minute

    return () => clearInterval(billingInterval);
  }, [isChatActive, sessionStartTime, userBalance, chatRatePerMinute, deductedAmount, payerId, currentUserId]);

  // Auto-show balance modal ONLY if current user is the payer AND has insufficient balance
  // Other party (receiver) joins free
  useEffect(() => {
    if (isRateLoaded && isLoading === false && payerId && currentUserId) {
      const isCurrentUserPayer = payerId === currentUserId;
      
      if (isCurrentUserPayer && !hasAddedBalance) {
        // Current user is payer - check balance
        if (userBalance < chatRatePerMinute) {
          console.log('[Chat] ✓ Current user is payer - showing balance modal. Balance:', userBalance, 'Rate:', chatRatePerMinute);
          setShowBalanceModal(true);
        } else {
          // Payer has sufficient balance
          setShowBalanceModal(false);
          setIsChatActive(true);
          setSessionStartTime(Date.now());
          setDeductedAmount(0);
          console.log('[Chat] ✅ Payer has sufficient balance - chat enabled');
        }
      } else if (!isCurrentUserPayer) {
        // Current user is receiver (not payer) - always enable chat
        console.log('[Chat] ✅ Current user is receiver - chat auto-enabled for free');
        setShowBalanceModal(false);
        setIsChatActive(true);
      } else if (hasAddedBalance && userBalance >= chatRatePerMinute) {
        // Payer added balance
        setShowBalanceModal(false);
        setIsChatActive(true);
        setSessionStartTime(Date.now());
        setDeductedAmount(0);
        console.log('[Chat] ✅ Payer added balance - chat enabled');
      }
    }
  }, [isRateLoaded, userBalance, chatRatePerMinute, isLoading, hasAddedBalance, payerId, currentUserId]);

  const addAttachments = async (source: 'camera' | 'gallery' | 'document') => {
    setAttachSheetOpen(false);
    setAttachError('');
    const room = MAX_ATTACHMENTS - pending.length;
    if (room <= 0) {
      setAttachError(`You can send up to ${MAX_ATTACHMENTS} attachments at a time.`);
      return;
    }
    try {
      const picked =
        source === 'camera' ? await pickFromCamera() : source === 'gallery' ? await pickFromGallery(room) : await pickDocuments(room);
      if (picked.length) setPending((prev) => [...prev, ...picked].slice(0, MAX_ATTACHMENTS));
    } catch (error) {
      console.error('[Chat] Attachment pick failed:', error);
      const detail = (error as any)?.message;
      setAttachError(
        error instanceof AttachmentError
          ? error.message
          : `Couldn’t add that attachment. Please try again.${__DEV__ && detail ? ` (${detail})` : ''}`
      );
    }
  };

  const removePending = (id: string) => setPending((prev) => prev.filter((p) => p.id !== id));

  const insertEmoji = (emoji: string) => {
    setNewMessage(prev => prev + emoji);
    // Keep emoji picker open
  };

  const handleSendMessage = async () => {
    // Only check if chat is active (balance has been added and session started)
    if (!isChatActive) {
      console.log('[Chat] ✗ Chat not active. Please add balance to continue.');
      setShowBalanceModal(true);
      return;
    }

    if (!newMessage.trim() && pending.length === 0) {
      return;
    }

    if (!sessionId || !currentUserId) {
      return;
    }

    setIsSending(true);
    setAttachError('');

    try {
      const messageText = newMessage.trim();

      // Upload attachments first. One that fails (e.g. a document while Storage is off)
      // doesn't block the rest; it stays in the tray with an explanation.
      const attachments: ChatAttachment[] = [];
      const failed: PendingAttachment[] = [];
      let failMessage = '';
      for (let i = 0; i < pending.length; i++) {
        setUploadProgress(pending.length > 1 ? `Uploading ${i + 1} of ${pending.length}…` : 'Uploading…');
        try {
          attachments.push(await uploadAttachment(sessionId, pending[i]));
        } catch (error) {
          console.error('[Chat] Attachment upload failed:', error);
          failed.push(pending[i]);
          failMessage =
            error instanceof AttachmentError ? error.message : `"${pending[i].name}" couldn’t be sent. Please try again.`;
        }
      }
      setUploadProgress(null);
      if (!messageText && attachments.length === 0) {
        setAttachError(failMessage);
        return;
      }
      const summary = attachmentSummary(attachments);

      const sessionRef = doc(db, 'chat_sessions', sessionId);
      const messagesRef = collection(sessionRef, 'messages');

      // Inline photos are large, so a big batch may need several messages (Firestore's 1 MB limit).
      let firstMessageId = '';
      const groups: ChatAttachment[][] = attachments.length ? packIntoMessages(attachments) : [[]];
      for (let g = 0; g < groups.length; g++) {
        const group = groups[g];
        const firstImage = group.find((a) => a.type === 'image');
        const messageData: any = {
          text: g === 0 ? messageText : '',
          senderId: currentUserId,
          senderName: currentUserName || 'User',
          receiverId: expert,
          recipientId: expert, // Add recipientId for unread tracking
          timestamp: serverTimestamp(),
          createdAt: new Date().toISOString(),
          isRead: false,
          mediaType: firstImage ? 'image' : group.length ? 'file' : 'text',
          sessionId: sessionId,
          billedAmount: chatRatePerMinute
        };
        if (group.length) {
          messageData.attachments = group;
          // Older app versions only read imageUrl.
          if (firstImage) messageData.imageUrl = firstImage.url;
        }
        const docRef = await addDoc(messagesRef, messageData);
        if (!firstMessageId) firstMessageId = docRef.id;
        console.log('[Chat] ✓ Message saved:', docRef.id, '| Billing rate applied:', chatRatePerMinute);
      }

      await setDoc(sessionRef, { 
        lastMessageAt: serverTimestamp(),
        isActive: true,
        lastBilledAmount: chatRatePerMinute,
        messageCount: messages.length + 1
      }, { merge: true });
      console.log('[Chat] ✓ Session updated with billing info');

      // Create notification for the recipient with unread count
      try {
        const messagesRef = collection(db, 'chat_sessions', sessionId, 'messages');
        const unreadQuery = query(
          messagesRef,
          where('recipientId', '==', expert),
          where('isRead', '==', false)
        );
        const unreadSnap = await getDocs(unreadQuery);
        const unreadCount = unreadSnap.size;

        await createMessageNotification(
          expert,
          currentUserId,
          currentUserName || 'User',
          messageText || summary,
          unreadCount,
          {
            sessionId,
            messageId: firstMessageId,
            kind: attachments.some((a) => a.type === 'image') ? 'photo' : attachments.length ? 'file' : 'text',
          }
        );
        console.log('[Chat] ✓ Notification created for recipient');
      } catch (notifError) {
        console.warn('[Chat] ⚠ Failed to create notification:', notifError);
        // Don't fail message send if notification fails
      }

      setNewMessage('');
      setPending(failed);
      if (failMessage) setAttachError(failMessage);
      setShowEmojiPicker(false);
    } catch (error: any) {
      console.error('[Chat] ✗ Send error:', error?.code || error?.message || error);
      const detail = error?.code || error?.message;
      setAttachError(
        error instanceof AttachmentError
          ? error.message
          : `Message not sent. Please check your connection and try again.${__DEV__ && detail ? ` (${detail})` : ''}`
      );
    } finally {
      setUploadProgress(null);
      setIsSending(false);
    }
  };

  const downloadProfileImage = () => {
    // Instead of downloading, navigate to expert profile
    router.push({
      pathname: '/expert-detail/[expertId]',
      params: {
        expertId: expert
      }
    });
  };

  // Every photo in the conversation, oldest first, so the viewer can swipe through them.
  const chatImages = React.useMemo(
    () =>
      messages.flatMap((m) =>
        attachmentsOf(m)
          .filter((a) => a.type === 'image')
          .map((a) => ({ url: a.url, messageId: m.id }))
      ),
    [messages]
  );

  const openImage = (messageId: string, url: string) => {
    const i = chatImages.findIndex((img) => img.messageId === messageId && img.url === url);
    setViewerIndex(i >= 0 ? i : 0);
  };

  const openFile = (file: ChatAttachment) => {
    openAttachment(file.url.startsWith('data:') ? file : { ...file, url: ensureMediaUrl(file.url) }).catch((error) => {
      console.error('[Chat] Open file failed:', error);
      Alert.alert(
        'Can’t open file',
        error instanceof AttachmentError ? error.message : 'Please try again, or check that an app on this phone can open this file type.'
      );
    });
  };

  const getChatStatus = () => {
    if (!messages || messages.length === 0) {
      return 'New Chat';
    }
    const lastMsg = messages[messages.length - 1];
    const lastTime = lastMsg?.timestamp?.toDate?.() || new Date(lastMsg?.createdAt);
    const now = new Date();
    const diffMinutes = Math.floor((now.getTime() - lastTime.getTime()) / 60000);
    
    if (diffMinutes < 1) return 'Active Now';
    if (diffMinutes < 60) return `Active ${diffMinutes}m ago`;
    if (diffMinutes < 1440) return `Active ${Math.floor(diffMinutes / 60)}h ago`;
    return `Active ${Math.floor(diffMinutes / 1440)}d ago`;
  };

  const getUserMessageStats = () => {
    const userMessages = messages.filter(m => m.senderId === currentUserId).length;
    const expertMessages = messages.filter(m => m.senderId !== currentUserId).length;
    return { userMessages, expertMessages };
  };

  const startVoiceCall = () => {
    // Check balance before allowing voice call
    if (userBalance < callRatePerMinute) {
      console.log('[Chat] ✗ Insufficient balance for voice call. User balance:', userBalance, 'Call rate:', callRatePerMinute);
      setShowBalanceModal(true);
      return;
    }

    router.push({
      pathname: '/call/[expertId]',
      params: {
        expertId: Array.isArray(expertId) ? expertId[0] : expertId,
        expertName: Array.isArray(expertName) ? expertName[0] : expertName,
        callType: 'audio',
        callRate: callRatePerMinute.toString()
      }
    });
  };

  const startVideoCall = () => {
    // Check balance before allowing video call
    if (userBalance < callRatePerMinute) {
      console.log('[Chat] ✗ Insufficient balance for video call. User balance:', userBalance, 'Call rate:', callRatePerMinute);
      setShowBalanceModal(true);
      return;
    }

    router.push({
      pathname: '/call/[expertId]',
      params: {
        expertId: Array.isArray(expertId) ? expertId[0] : expertId,
        expertName: Array.isArray(expertName) ? expertName[0] : expertName,
        callType: 'video',
        callRate: callRatePerMinute.toString()
      }
    });
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <PageBackground />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tc("#2563EB")} />
          <Text style={styles.loadingText}>Loading chat...</Text>
        </View>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      {/* Header */}
      <GradientHeader style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <ArrowLeft size={24} color={tc("#FFFFFF")} />
        </TouchableOpacity>

        <View style={styles.expertInfo}>
          <TouchableOpacity onPress={downloadProfileImage} disabled={!expertDetails?.avatarUrl}>
            <Avatar
              uri={expertDetails?.avatarUrl ? ensureMediaUrl(expertDetails.avatarUrl) : ''}
              name={(expertName as string) || expertDetails?.name}
              style={styles.expertImage}
            />
          </TouchableOpacity>
          <View>
            <Text style={styles.expertName}>{expertName || expertDetails?.name || 'Expert'}</Text>
            <View style={styles.statusRow}>
              <View style={styles.onlineDot} />
              <Text style={styles.statusText}>
                {expertOnline ? 'Online' : 'Offline'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity 
            style={[styles.callButton, (!isRateLoaded || userBalance < callRatePerMinute) && styles.disabledButton]}
            onPress={startVoiceCall}
            disabled={!isRateLoaded || userBalance < callRatePerMinute}
          >
            <Phone size={20} color={tc("#FFFFFF")} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.videoCallButton, (!isRateLoaded || userBalance < callRatePerMinute) && styles.disabledButton]}
            onPress={startVideoCall}
            disabled={!isRateLoaded || userBalance < callRatePerMinute}
          >
            <Camera size={20} color={tc("#FFFFFF")} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.moreButton}>
            <MoreVertical size={20} color={tc("#FFFFFF")} />
          </TouchableOpacity>
        </View>
      </GradientHeader>

      {/* Chat Rate Info */}
      <View style={styles.rateInfo}>
        <Text style={styles.rateText}>Chat Rate: ₹{chatRate || expertDetails?.chatRate || '0'}/min</Text>
      </View>

      {/* Chat Status & Info */}
      <View style={styles.chatInfoBar}>
        <View style={styles.chatStatusContainer}>
          <Text style={styles.chatStatusLabel}>
            {messages.length === 0 ? '📋 New Chat' : '💬 Active Chat'}
          </Text>
          <Text style={styles.chatStatusValue}>
            {messages.length === 0 
              ? 'Start the conversation' 
              : `${messages.length} message${messages.length === 1 ? '' : 's'} • ${getUserMessageStats().userMessages} sent • ${getUserMessageStats().expertMessages} received`}
          </Text>
        </View>
        <View style={styles.chatMetaContainer}>
          <Text style={styles.chatMeta}>{getChatStatus()}</Text>
        </View>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={[styles.content, { flex: showEmojiPicker ? 0.6 : 1 }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => {
            if (!hasScrolledRef.current) {
              scrollViewRef.current?.scrollToEnd({ animated: false });
              hasScrolledRef.current = true;
            }
          }}
        >
          {messages.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>No messages yet. Start the conversation!</Text>
            </View>
          ) : (
            messages.map((message, index) => {
              const isSender = message.senderId === currentUserId;
              const items = attachmentsOf(message);
              const photos = items.filter((a) => a.type === 'image');
              const files = items.filter((a) => a.type === 'file');
              const shownPhotos = photos.slice(0, 4);
              const extraPhotos = photos.length - shownPhotos.length;
              const showText = !!message.text && !(photos.length && message.text === LEGACY_IMAGE_TEXT);
              // WhatsApp-style date chip whenever the day changes.
              const day = dayKeyOf(message);
              const showDay = !!day && (index === 0 || dayKeyOf(messages[index - 1]) !== day);

              return (
                <React.Fragment key={message.id || index}>
                {showDay && (
                  <View style={styles.dayChipRow} accessibilityRole="header">
                    <Text style={styles.dayChip}>{dayLabel(messageDate(message))}</Text>
                  </View>
                )}
                <View
                  style={[
                    styles.messageBubble,
                    isSender ? styles.userMessage : styles.expertMessage,
                    items.length > 0 && styles.attachmentBubble,
                  ]}
                >
                  {shownPhotos.length > 0 && (
                    <View style={[styles.photoGrid, shownPhotos.length === 1 && styles.photoGridSingle]}>
                      {shownPhotos.map((photo, i) => (
                        <TouchableOpacity
                          key={`${i}-${photo.url.slice(-16)}`}
                          style={shownPhotos.length === 1 ? styles.photoSingle : styles.photoTile}
                          onPress={() => openImage(message.id, photo.url)}
                          accessibilityRole="imagebutton"
                          accessibilityLabel="Open photo"
                          activeOpacity={0.85}
                        >
                          <Image source={{ uri: ensureMediaUrl(photo.url) }} style={styles.photoImage} resizeMode="cover" />
                          {i === shownPhotos.length - 1 && extraPhotos > 0 && (
                            <View style={styles.photoMore}>
                              <Text style={styles.photoMoreText}>+{extraPhotos}</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                  {files.map((file, i) => (
                    <TouchableOpacity
                      key={`f-${i}`}
                      style={[styles.fileCard, isSender ? styles.fileCardSender : styles.fileCardReceiver]}
                      onPress={() => openFile(file)}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${file.name}`}
                    >
                      <View style={styles.fileIcon}>
                        <FileText size={20} color={tc('#2563EB')} />
                      </View>
                      <View style={styles.fileInfo}>
                        <Text style={[styles.fileName, isSender && styles.fileNameSender]} numberOfLines={1}>
                          {file.name}
                        </Text>
                        <Text style={[styles.fileMeta, isSender && styles.fileMetaSender]}>
                          {[fileBadge(file.name, file.mimeType), formatBytes(file.size)].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Download size={18} color={isSender ? '#FFFFFF' : tc('#64748B')} />
                    </TouchableOpacity>
                  ))}
                  {showText && (
                    <Text style={[
                      styles.messageText,
                      isSender ? styles.userMessageText : styles.expertMessageText
                    ]}>
                      {message.text}
                    </Text>
                  )}
                  <Text style={[
                    styles.timestamp,
                    isSender ? styles.userTimestamp : styles.expertTimestamp
                  ]}>
                    {message.timestamp?.toDate
                      ? message.timestamp.toDate().toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : new Date(message.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                  </Text>
                </View>
                </React.Fragment>
              );
            })
          )}
        </ScrollView>

        {/* Attachments waiting to be sent */}
        {pending.length > 0 && (
          <View style={styles.pendingBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pendingRow}>
              {pending.map((item) => (
                <View key={item.id} style={styles.pendingItem}>
                  {item.type === 'image' ? (
                    <Image source={{ uri: item.uri }} style={styles.pendingThumb} resizeMode="cover" />
                  ) : (
                    <View style={[styles.pendingThumb, styles.pendingFile]}>
                      <FileText size={22} color={tc('#2563EB')} />
                      <Text style={styles.pendingFileName} numberOfLines={2}>
                        {item.name}
                      </Text>
                    </View>
                  )}
                  {!isSending && (
                    <TouchableOpacity
                      style={styles.pendingRemove}
                      onPress={() => removePending(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item.name}`}
                      hitSlop={8}
                    >
                      <X size={14} color="#FFFFFF" />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </ScrollView>
            {uploadProgress && <Text style={styles.pendingStatus}>{uploadProgress}</Text>}
          </View>
        )}
        {attachError ? (
          <View style={styles.attachErrorBar}>
            <Text style={styles.attachErrorText}>{attachError}</Text>
            <TouchableOpacity onPress={() => setAttachError('')} accessibilityLabel="Dismiss" hitSlop={8}>
              <X size={16} color={tc('#B91C1C')} />
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Emoji Picker Modal */}
        {showEmojiPicker && (
          <View style={styles.emojiPickerContainer}>
            <View style={styles.emojiPickerHeader}>
              <Text style={styles.emojiPickerTitle}>Emojis</Text>
              <TouchableOpacity onPress={() => setShowEmojiPicker(false)}>
                <X size={20} color={tc("#1F2937")} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={EMOJIS}
              keyExtractor={(item, index) => index.toString()}
              numColumns={8}
              scrollEnabled={true}
              nestedScrollEnabled={true}
              contentContainerStyle={styles.emojiGridContent}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.emojiButton}
                  onPress={() => {
                    insertEmoji(item);
                  }}
                >
                  <Text style={styles.emoji}>{item}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        )}

        {/* Input */}
        <View style={styles.inputContainer}>
          {isRateLoaded && !isChatActive && userBalance < chatRatePerMinute && (
            <View style={styles.balanceWarningBanner}>
              <Wallet size={16} color={tc("#EF4444")} />
              <Text style={styles.balanceWarningText}>
                Add balance to enable chat ({formatCurrency(chatRatePerMinute)}/min)
              </Text>
              <TouchableOpacity 
                style={styles.topUpButton}
                onPress={() => router.push('/wallet')}
              >
                <Plus size={14} color={tc("#FFFFFF")} />
                <Text style={styles.topUpButtonText}>Add Balance</Text>
              </TouchableOpacity>
            </View>
          )}
          
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setAttachSheetOpen(true)}
            disabled={isSending || !isRateLoaded || !isChatActive}
            accessibilityRole="button"
            accessibilityLabel="Attach photo or file"
          >
            <Paperclip size={20} color={!isRateLoaded || !isChatActive ? tc("#D1D5DB") : tc("#2563EB")} />
          </TouchableOpacity>
          
          <TextInput
            style={[styles.input, (!isRateLoaded || !isChatActive) && styles.disabledInput]}
            value={newMessage}
            onChangeText={setNewMessage}
            placeholder={!isRateLoaded || !isChatActive ? "Add balance to chat" : "Type a message..."}
            placeholderTextColor={tc("#9CA3AF")}
            multiline
            maxLength={500}
            autoCapitalize="sentences"
            autoCorrect={true}
            returnKeyType="default"
            blurOnSubmit={false}
            editable={!isSending && isRateLoaded && isChatActive}
          />
          
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setShowEmojiPicker(!showEmojiPicker)}
            disabled={isSending || !isRateLoaded || !isChatActive}
          >
            <Smile size={20} color={!isRateLoaded || !isChatActive ? tc("#D1D5DB") : tc("#2563EB")} />
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.sendButton, (isSending || (!newMessage.trim() && pending.length === 0) || !isRateLoaded || !isChatActive) && styles.sendButtonDisabled]}
            onPress={handleSendMessage}
            disabled={isSending || (!newMessage.trim() && pending.length === 0) || !isRateLoaded || !isChatActive}
          >
            {isSending ? (
              <ActivityIndicator size="small" color={tc("#FFFFFF")} />
            ) : (
              <Send size={20} color={tc("#FFFFFF")} />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Full-screen image viewer: swipe between all chat photos, tap outside / X / back to close */}
      <ImageViewer images={chatImages} startIndex={viewerIndex} onClose={() => setViewerIndex(null)} />

      {/* Attachment picker sheet */}
      <Modal
        visible={attachSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAttachSheetOpen(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setAttachSheetOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Share</Text>
            {[
              { key: 'camera' as const, label: 'Camera', hint: 'Take a photo', Icon: Camera },
              { key: 'gallery' as const, label: 'Photos', hint: `Up to ${MAX_ATTACHMENTS} at once`, Icon: ImageIcon },
              { key: 'document' as const, label: 'Document', hint: 'PDF, Word, Excel and more', Icon: FileText },
            ]
              .filter((o) => Platform.OS !== 'web' || o.key !== 'camera')
              .map(({ key, label, hint, Icon }) => (
              <TouchableOpacity
                key={key}
                style={styles.sheetOption}
                onPress={() => {
                  setAttachSheetOpen(false);
                  addAttachments(key);
                }}
              >
                <View style={styles.sheetIcon}>
                  <Icon size={20} color={tc('#2563EB')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetOptionText}>{label}</Text>
                  <Text style={styles.sheetOptionHint}>{hint}</Text>
                </View>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.sheetCancel} onPress={() => setAttachSheetOpen(false)}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Balance Check Modal */}
      <Modal
        visible={showBalanceModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowBalanceModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.balanceModalContent}>
            <View style={styles.balanceModalHeader}>
              <Wallet size={32} color={tc("#EF4444")} />
              <Text style={styles.balanceModalTitle}>Insufficient Balance</Text>
            </View>

            <View style={styles.balanceModalBody}>
              <Text style={styles.balanceModalLabel}>Current Balance:</Text>
              <Text style={styles.balanceModalAmount}>{formatCurrency(userBalance)}</Text>

              <Text style={[styles.balanceModalLabel, { marginTop: 16 }]}>Required Amount:</Text>
              <Text style={styles.balanceModalAmount}>{formatCurrency(chatRatePerMinute)}/min</Text>

              <View style={styles.balanceModalShortfall}>
                <Text style={styles.shortfallLabel}>Shortfall:</Text>
                <Text style={styles.shortfallAmount}>
                  {formatCurrency(Math.max(0, chatRatePerMinute - userBalance))}
                </Text>
              </View>
            </View>

            <View style={styles.balanceModalFooter}>
              <TouchableOpacity
                style={styles.balanceModalButtonCancel}
                onPress={() => {
                  // Close modal but keep chat/calls disabled until balance is added
                  setShowBalanceModal(false);
                  console.log('[Chat] User closed modal - chat/calls still disabled due to insufficient balance');
                }}
              >
                <Text style={styles.balanceModalButtonText}>Not Now</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.balanceModalButtonAdd}
                onPress={() => {
                  setShowBalanceModal(false);
                  router.push('/wallet');
                }}
              >
                <Plus size={16} color={tc("#FFFFFF")} style={{ marginRight: 4 }} />
                <Text style={styles.balanceModalButtonAddText}>Add Balance</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  dayChipRow: { alignItems: 'center', marginVertical: 10 },
  dayChip: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#6B7280',
    fontFamily: 'Inter-Regular'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB',
  },
  backButton: {
    marginRight: 12,
  },
  expertInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  expertImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.2)'
  },
  expertName: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 4,
  },
  statusText: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#10B981',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  callButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  videoCallButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  moreButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rateInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF3C7',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  rateText: {
    fontSize: 12,
    color: '#92400E',
    fontFamily: 'Inter-Medium',
  },
  content: {
    flex: 1,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    minHeight: '100%',
  },
  emptyState: {
    minHeight: 300,
    justifyContent: 'center',
    alignItems: 'center'
  },
  emptyStateText: {
    fontSize: 14,
    color: '#9CA3AF',
    fontFamily: 'Inter-Regular'
  },
  messageBubble: {
    maxWidth: '75%',
    padding: 12,
    borderRadius: 16,
    marginBottom: 12,
  },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#2563EB',
    borderBottomRightRadius: 4,
  },
  expertMessage: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  messageText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    lineHeight: 20,
  },
  userMessageText: {
    color: '#FFFFFF',
  },
  expertMessageText: {
    color: '#1F2937',
  },
  timestamp: {
    fontSize: 10,
    fontFamily: 'Inter-Regular',
    marginTop: 4,
  },
  userTimestamp: {
    color: '#E0E7FF',
  },
  expertTimestamp: {
    color: '#9CA3AF',
  },
  imageWrapper: {
    width: '100%',
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 8,
  },
  messageImage: {
    width: '100%',
    height: 150,
    borderRadius: 8,
    marginBottom: 8,
  },
  pendingBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingVertical: 8,
  },
  pendingRow: {
    paddingHorizontal: 12,
    gap: 10,
  },
  pendingItem: {
    paddingTop: 6,
    paddingRight: 6,
  },
  pendingThumb: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },
  pendingFile: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  pendingFileName: {
    fontSize: 10,
    color: '#374151',
    textAlign: 'center',
    marginTop: 4,
  },
  pendingRemove: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(17, 24, 39, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingStatus: {
    fontSize: 12,
    color: '#2563EB',
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  attachErrorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#FECACA',
  },
  attachErrorText: {
    flex: 1,
    fontSize: 13,
    color: '#B91C1C',
  },
  attachmentBubble: {
    padding: 4,
    overflow: 'hidden',
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
    width: 222,
  },
  photoGridSingle: {
    width: 230,
  },
  photoSingle: {
    width: 230,
    height: 230,
    borderRadius: 14,
    overflow: 'hidden',
  },
  photoTile: {
    width: 109,
    height: 109,
    borderRadius: 10,
    overflow: 'hidden',
  },
  photoImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#E5E7EB',
  },
  photoMore: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoMoreText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    marginTop: 4,
    minWidth: 210,
    maxWidth: 250,
  },
  fileCardSender: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  fileCardReceiver: {
    backgroundColor: '#F3F4F6',
  },
  fileIcon: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  fileNameSender: {
    color: '#FFFFFF',
  },
  fileMeta: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  fileMetaSender: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  emojiPickerContainer: {
    maxHeight: '40%',
    backgroundColor: '#FFFFFF',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  emojiPickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  emojiPickerTitle: {
    fontSize: 14,
    fontFamily: 'Inter-Bold',
    color: '#1F2937',
  },
  emojiGridContent: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  emojiButton: {
    flex: 1,
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
    marginVertical: 3,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
  },
  emoji: {
    fontSize: 20,
    fontFamily: 'Inter-Regular',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    gap: 8,
  },
  input: {
    flex: 1,
    maxHeight: 100,
    backgroundColor: '#F3F4F6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#1F2937',
    textAlignVertical: 'center',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  chatInfoBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#F0F9FF',
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE',
  },
  chatStatusContainer: {
    flex: 1,
  },
  chatStatusLabel: {
    fontSize: 12,
    color: '#0369A1',
    fontFamily: 'Inter-SemiBold',
    marginBottom: 2,
  },
  chatStatusValue: {
    fontSize: 13,
    color: '#1E40AF',
    fontFamily: 'Inter-Medium',
  },
  chatMetaContainer: {
    alignItems: 'flex-end',
  },
  chatMeta: {
    fontSize: 11,
    color: '#0369A1',
    fontFamily: 'Inter-Medium',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  sheetIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetOptionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  sheetOptionHint: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  sheetCancel: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },
  sheetCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
  },
  balanceWarningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderLeftWidth: 4,
    borderLeftColor: '#EF4444',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    borderRadius: 6,
    gap: 8,
  },
  balanceWarningText: {
    flex: 1,
    fontSize: 13,
    color: '#991B1B',
    fontFamily: 'Inter-Regular',
  },
  topUpButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EF4444',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    gap: 4,
  },
  topUpButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: 'Inter-Bold',
  },
  disabledInput: {
    backgroundColor: '#E5E7EB',
    color: '#9CA3AF',
  },
  disabledButton: {
    opacity: 0.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  balanceModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    width: '100%',
    maxWidth: 320,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  balanceModalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  balanceModalTitle: {
    fontSize: 18,
    color: '#1F2937',
    marginTop: 12,
    fontFamily: 'Inter-Bold',
  },
  balanceModalBody: {
    marginBottom: 20,
  },
  balanceModalLabel: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 4,
    fontFamily: 'Inter-Regular',
  },
  balanceModalAmount: {
    fontSize: 20,
    color: '#2563EB',
    marginBottom: 16,
    fontFamily: 'Inter-Bold',
  },
  balanceModalShortfall: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
  },
  shortfallLabel: {
    fontSize: 12,
    color: '#7F1D1D',
    marginBottom: 4,
    fontFamily: 'Inter-Regular',
  },
  shortfallAmount: {
    fontSize: 16,
    color: '#EF4444',
    fontFamily: 'Inter-Bold',
  },
  balanceModalFooter: {
    flexDirection: 'row',
    gap: 12,
  },
  balanceModalButtonCancel: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
  },
  balanceModalButtonAdd: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  balanceModalButtonText: {
    fontSize: 14,
    color: '#374151',
    fontFamily: 'Inter-Bold',
  },
  balanceModalButtonAddText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontFamily: 'Inter-Bold',
  },
});
