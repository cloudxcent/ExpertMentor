import React, { useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BadgeCheck, MessagesSquare, Wallet } from 'lucide-react-native';
import { authColors, authFonts } from '../../components/auth/theme';

import { INTRO_SEEN_KEY } from '../../utils/introStorage';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

const SLIDES = [
  {
    key: 'experts',
    Icon: BadgeCheck,
    tint: '#2563EB',
    bg: '#DBEAFE',
    title: 'Verified experts for everything',
    body: 'Astrologers, career coaches, lawyers, doctors, tutors and more — all ID-verified and rated by real users.',
  },
  {
    key: 'connect',
    Icon: MessagesSquare,
    tint: '#7C3AED',
    bg: '#EDE9FE',
    title: 'Chat, call or video — instantly',
    body: 'See who’s online right now and connect in seconds, or book a time that suits you.',
  },
  {
    key: 'pay',
    Icon: Wallet,
    tint: '#059669',
    bg: '#D1FAE5',
    title: 'Pay only for the minutes you use',
    body: 'Every expert shows their per-minute price upfront. Your first consultation is on us.',
  },
];

export default function WelcomeScreen() {
  useThemeRefresh();
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const isLast = index === SLIDES.length - 1;

  const finish = async () => {
    await AsyncStorage.setItem(INTRO_SEEN_KEY, '1');
    router.replace('/(auth)/login');
  };

  const next = () => {
    if (isLast) return finish();
    listRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(i);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        {!isLast && (
          <Pressable onPress={finish} hitSlop={12} accessibilityRole="button">
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <LinearGradient colors={[tc(item.bg, 'bg'), tc('#FFFFFF', 'bg')]} style={styles.art}>
              <View style={[styles.iconRing, { borderColor: item.tint + '33' }]}>
                <View style={[styles.iconCircle, { backgroundColor: item.tint }]}>
                  <item.Icon size={48} color={tc("#FFFFFF")} strokeWidth={2} />
                </View>
              </View>
            </LinearGradient>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        )}
      />

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        <Pressable
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
          onPress={next}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{isLast ? 'Get started' : 'Next'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  topBar: { height: 44, paddingHorizontal: 24, alignItems: 'flex-end', justifyContent: 'center' },
  skip: { fontFamily: authFonts.semibold, fontSize: 15, color: authColors.textMuted },
  slide: { paddingHorizontal: 28, alignItems: 'center' },
  art: {
    width: '100%',
    aspectRatio: 1.1,
    maxHeight: 340,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    marginBottom: 36,
  },
  iconRing: { padding: 18, borderRadius: 999, borderWidth: 14 },
  iconCircle: { width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center' },
  title: {
    fontFamily: authFonts.bold,
    fontSize: 26,
    lineHeight: 32,
    color: authColors.text,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  body: {
    fontFamily: authFonts.regular,
    fontSize: 15.5,
    lineHeight: 23,
    color: authColors.textMuted,
    textAlign: 'center',
    marginTop: 12,
  },
  footer: { paddingHorizontal: 24, paddingBottom: 16 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 24 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: authColors.border },
  dotActive: { width: 24, backgroundColor: authColors.primary },
  button: {
    height: 54,
    borderRadius: 14,
    backgroundColor: authColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: authFonts.semibold, fontSize: 16, color: '#FFFFFF' },
});
