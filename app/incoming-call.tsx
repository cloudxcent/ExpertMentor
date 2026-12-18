import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, Image, Dimensions, Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Phone, PhoneOff, AlertCircle } from 'lucide-react-native';
import { Audio } from 'expo-av';
import { callSignaling, CallSession } from '../utils/callSignaling';
import { auth } from '../config/firebase';
import { useThemeRefresh, themedStyles, tc } from '../utils/theme';
import Avatar from '../components/Avatar';

const { width, height } = Dimensions.get('window');

export default function IncomingCallScreen() {
  useThemeRefresh();
  const { callId, callerId, callerName, callerImage, callType } = useLocalSearchParams();
  const [callSession, setCallSession] = useState<CallSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const ringtoneSoundRef = useRef<any>(null);
  const statusUnsubscribeRef = useRef<(() => void) | null>(null);
  /** Set once the call is answered, declined or over, so leaving doesn't decline it again. */
  const handledRef = useRef(false);
  const missTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [endedMessage, setEndedMessage] = useState('');
  const sessionIdParam = Array.isArray(callId) ? callId[0] : callId;

  /** Unanswered calls stop ringing after this long, like a phone. */
  const RING_TIMEOUT_MS = 45_000;

  const leaveScreen = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  /** Stop ringing, show what happened for a moment, then close. */
  const finish = (message: string) => {
    handledRef.current = true;
    stopRingtone();
    if (missTimerRef.current) clearTimeout(missTimerRef.current);
    if (statusUnsubscribeRef.current) {
      statusUnsubscribeRef.current();
      statusUnsubscribeRef.current = null;
    }
    setEndedMessage(message);
    closeTimerRef.current = setTimeout(leaveScreen, 1500);
  };

  useEffect(() => {
    initializeIncomingCall();
    
    return () => {
      stopRingtone();
      if (statusUnsubscribeRef.current) {
        statusUnsubscribeRef.current();
      }
      if (missTimerRef.current) clearTimeout(missTimerRef.current);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (!handledRef.current && sessionIdParam) {
        callSignaling.rejectCall(sessionIdParam).catch(() => {});
      }
    };
  }, []);

  const initializeIncomingCall = async () => {
    try {
      // Get the call session details
      const sessionId = Array.isArray(callId) ? callId[0] : callId;
      const result = await callSignaling.getCallSession(sessionId);

      if (result.success && result.data) {
        setCallSession(result.data);
        console.log('[IncomingCall] Call session loaded:', result.data);

        // Play ringtone
        await playRingtone();

        // Listen for call status changes
        const unsubscribe = callSignaling.listenForCallStatus(
          sessionId,
          (call) => {
            console.log('[IncomingCall] Call status changed:', call.status);
            setCallSession(call);

            // The caller hung up (or the call ended elsewhere): stop ringing and close.
            if (call.status === 'cancelled' || call.status === 'ended') {
              finish('Call cancelled');
            } else if (call.status === 'missed') {
              finish('Missed call');
            }
          }
        );

        statusUnsubscribeRef.current = unsubscribe;

        // Nobody answered: mark it missed so both sides stop.
        missTimerRef.current = setTimeout(() => {
          if (handledRef.current) return;
          callSignaling.markCallAsMissed(sessionId).catch(() => {});
          finish('Missed call');
        }, RING_TIMEOUT_MS);

        // Already over by the time this screen opened.
        if (['cancelled', 'ended', 'missed', 'rejected'].includes(result.data.status)) {
          finish(result.data.status === 'missed' ? 'Missed call' : 'Call cancelled');
        }
      } else {
        Alert.alert('Error', 'Failed to load call details', [
          { text: 'OK', onPress: () => router.back() }
        ]);
      }
    } catch (error) {
      console.error('[IncomingCall] Error initializing:', error);
      Alert.alert('Error', 'Failed to initialize incoming call', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const playRingtone = async () => {
    try {
      // Set audio mode for receiving calls
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: false,
      });

      // Create a simple beep sound using Audio recording
      console.log('[IncomingCall] Playing ringtone');
      // In a real app, you'd load an actual ringtone file
      // For now, we'll just show the incoming call screen
    } catch (error) {
      console.error('[IncomingCall] Error playing ringtone:', error);
    }
  };

  const stopRingtone = async () => {
    try {
      if (ringtoneSoundRef.current) {
        await ringtoneSoundRef.current.unloadAsync();
      }
    } catch (error) {
      console.error('[IncomingCall] Error stopping ringtone:', error);
    }
  };

  const handleAcceptCall = async () => {
    try {
      const sessionId = Array.isArray(callId) ? callId[0] : callId;
      
      // Stop ringtone
      await stopRingtone();

      // Update call status to accepted
      handledRef.current = true;
      if (missTimerRef.current) clearTimeout(missTimerRef.current);
      const result = await callSignaling.acceptCall(sessionId);
      if (result.success) {
        console.log('[IncomingCall] Call accepted');
        
        // Request audio permissions
        const { status } = await Audio.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Required', 'Microphone access is needed for calls');
          return;
        }

        // Navigate to the call screen (replacing this one)
        statusUnsubscribeRef.current?.();
        statusUnsubscribeRef.current = null;
        router.replace({
          pathname: '/call/[expertId]',
          params: {
            expertId: Array.isArray(callerId) ? callerId[0] : callerId,
            expertName: callerName,
            expertImage: callerImage,
            callType: callType || 'audio',
            isIncoming: 'true',
            sessionId: sessionId,
            callRate: callSession?.callRate?.toString() || '0'
          }
        });
      } else {
        Alert.alert('Error', 'Failed to accept call');
      }
    } catch (error) {
      console.error('[IncomingCall] Error accepting call:', error);
      Alert.alert('Error', 'Failed to accept call');
    }
  };

  const handleRejectCall = async () => {
    try {
      const sessionId = Array.isArray(callId) ? callId[0] : callId;
      
      // Stop ringtone
      await stopRingtone();

      // Update call status to rejected
      handledRef.current = true;
      if (missTimerRef.current) clearTimeout(missTimerRef.current);
      const result = await callSignaling.rejectCall(sessionId);
      if (!result.success) console.warn('[IncomingCall] Could not mark call as declined');
      leaveScreen();
    } catch (error) {
      console.error('[IncomingCall] Error rejecting call:', error);
      Alert.alert('Error', 'Failed to reject call');
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <AlertCircle size={48} color={tc("#2563EB")} />
          <Text style={styles.loadingText}>Loading call...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (endedMessage) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Avatar
            uri={Array.isArray(callerImage) ? callerImage[0] : callerImage}
            name={Array.isArray(callerName) ? callerName[0] : callerName}
            style={styles.callerImage}
          />
          <Text style={styles.loadingText}>{endedMessage}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Caller Info */}
        <View style={styles.callerInfoSection}>
          <Avatar
            uri={Array.isArray(callerImage) ? callerImage[0] : callerImage}
            name={Array.isArray(callerName) ? callerName[0] : callerName}
            style={styles.callerImage}
          />
          <Text style={styles.callerName}>
            {Array.isArray(callerName) ? callerName[0] : (callerName || 'Unknown Caller')}
          </Text>
          <Text style={styles.callType}>
            {callType === 'video' ? 'Video Call' : 'Voice Call'}
          </Text>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          {/* Reject Button */}
          <TouchableOpacity
            style={styles.rejectButton}
            onPress={handleRejectCall}
          >
            <PhoneOff size={32} color={tc("#FFFFFF")} />
          </TouchableOpacity>

          {/* Accept Button */}
          <TouchableOpacity
            style={styles.acceptButton}
            onPress={handleAcceptCall}
          >
            <Phone size={32} color={tc("#FFFFFF")} />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: {
    flex: 1,
    backgroundColor: '#1F2937',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    height: '100%',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#FFFFFF',
  },
  callerInfoSection: {
    alignItems: 'center',
    marginBottom: 60,
  },
  callerImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    marginBottom: 24,
    borderWidth: 4,
    borderColor: '#3B82F6',
  },
  callerName: {
    fontSize: 28,
    fontFamily: 'Inter-Bold',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  callType: {
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#9CA3AF',
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 60,
    width: '100%',
  },
  rejectButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
  },
  acceptButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
