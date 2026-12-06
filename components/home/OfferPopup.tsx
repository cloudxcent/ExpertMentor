import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Gift, X } from 'lucide-react-native';
import { PromoOffer } from '../../utils/offers';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

interface Props {
  offer: PromoOffer | null;
  onClose: () => void;
}

/** Centered promo card shown on the home screen (once a day). */
export default function OfferPopup({ offer, onClose }: Props) {
  useThemeRefresh();
  if (!offer) return null;

  const use = () => {
    onClose();
    router.push(offer.href);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close offer" />
        <View style={styles.card}>
          <LinearGradient colors={[tc('#F59E0B', 'bg'), tc('#F97316', 'bg')]} style={styles.top}>
            <Pressable onPress={onClose} style={styles.close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <X size={20} color={tc("#FFFFFF")} />
            </Pressable>
            <View style={styles.giftCircle}>
              <Gift size={34} color={tc("#F97316")} />
            </View>
            <Text style={styles.badge}>{offer.badge}</Text>
          </LinearGradient>

          <View style={styles.body}>
            <Text style={styles.title}>{offer.title}</Text>
            <Text style={styles.description}>{offer.description}</Text>
            {offer.terms ? <Text style={styles.terms}>{offer.terms}</Text> : null}

            <Pressable onPress={use} style={styles.cta} accessibilityRole="button">
              <Text style={styles.ctaText}>{offer.cta}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onClose();
                router.push('/offers');
              }}
              style={styles.secondary}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryText}>See all offers</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  card: { width: '100%', maxWidth: 360, borderRadius: 24, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  top: { alignItems: 'center', paddingTop: 28, paddingBottom: 22 },
  close: { position: 'absolute', top: 14, right: 14 },
  giftCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    marginTop: 12,
    fontFamily: 'Inter-Bold',
    fontSize: 26,
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  body: { padding: 22, alignItems: 'center' },
  title: { fontFamily: 'Inter-Bold', fontSize: 20, color: '#0F172A', textAlign: 'center' },
  description: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    lineHeight: 22,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
  },
  terms: { fontFamily: 'Inter-Medium', fontSize: 12.5, color: '#94A3B8', marginTop: 8 },
  cta: {
    alignSelf: 'stretch',
    height: 50,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  ctaText: { fontFamily: 'Inter-SemiBold', fontSize: 16, color: '#FFFFFF' },
  secondary: { paddingVertical: 12 },
  secondaryText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: '#2563EB' },
});
