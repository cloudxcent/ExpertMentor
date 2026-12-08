import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Gift } from 'lucide-react-native';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { audienceFor, markOffersSeen, OfferAudience, PROMO_OFFERS } from '../../utils/offers';
import { viewModeOf } from '../../utils/userMode';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

/** "Offers for you" section at the top of Notifications. Opening it clears the bell badge. */
export default function OfferNotifications() {
  useThemeRefresh();
  const [audience, setAudience] = useState<OfferAudience | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let type: string | undefined;
      try {
        const uid = auth.currentUser?.uid;
        if (uid) type = viewModeOf((await getDoc(doc(db, 'profiles', uid))).data());
      } catch {}
      const a = audienceFor(type);
      if (cancelled) return;
      setAudience(a);
      markOffersSeen(a);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!audience) return null;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Gift size={18} color={tc("#F97316")} />
        <Text style={styles.title}>Offers for you</Text>
        <Pressable onPress={() => router.push('/offers')} hitSlop={8}>
          <Text style={styles.link}>See all</Text>
        </Pressable>
      </View>
      {PROMO_OFFERS[audience].map((offer) => (
        <Pressable
          key={offer.id}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
          onPress={() => router.push(offer.href)}
          accessibilityRole="button"
          accessibilityLabel={`${offer.title}. ${offer.description}`}
        >
          <View style={styles.badge}>
            <Text style={styles.badgeText} numberOfLines={2}>
              {offer.badge}
            </Text>
          </View>
          <View style={styles.body}>
            <Text style={styles.cardTitle}>{offer.title}</Text>
            <Text style={styles.description}>{offer.description}</Text>
            <View style={styles.footer}>
              {offer.terms ? <Text style={styles.terms}>{offer.terms}</Text> : <View />}
              <Pressable onPress={() => router.push(offer.href)} style={styles.use} accessibilityRole="button">
                <Text style={styles.useText}>Use now</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themedStyles({
  section: { paddingHorizontal: 16, paddingTop: 16 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 8 },
  title: { flex: 1, fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#1F2937' },
  link: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: '#2563EB' },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  badge: {
    width: 64,
    borderRadius: 10,
    backgroundColor: '#F97316',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  badgeText: { fontSize: 12, fontFamily: 'Inter-Bold', color: '#FFFFFF', textAlign: 'center' },
  body: { flex: 1 },
  cardTitle: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#1F2937' },
  description: { fontSize: 13, fontFamily: 'Inter-Regular', color: '#4B5563', marginTop: 2, lineHeight: 18 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  terms: { fontSize: 12, fontFamily: 'Inter-Medium', color: '#92400E' },
  use: { backgroundColor: '#2563EB', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  useText: { fontSize: 13, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
});
