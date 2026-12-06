import AsyncStorage from '@react-native-async-storage/async-storage';

export type OfferAudience = 'client' | 'expert';

export interface PromoOffer {
  id: string;
  title: string;
  description: string;
  /** Short badge text, e.g. "FREE" or "20% OFF". */
  badge: string;
  terms?: string;
  cta: string;
  /** Where the CTA takes the user. */
  href: '/(tabs)/search' | '/offers' | '/wallet';
}

/** Offers currently running. Mirrors the cards on the Offers screen. */
export const PROMO_OFFERS: Record<OfferAudience, PromoOffer[]> = {
  client: [
    {
      id: 'welcome-chat',
      title: 'Welcome offer',
      description: 'Your first 2 minutes of chat are FREE with any expert.',
      badge: 'FREE',
      terms: 'First session only',
      cta: 'Find an expert',
      href: '/(tabs)/search',
    },
    {
      id: 'first-call',
      title: 'Call starter',
      description: 'Get 1 minute FREE on your first audio or video call.',
      badge: '1 MIN FREE',
      terms: 'One-time offer',
      cta: 'Book a call',
      href: '/(tabs)/search',
    },
    {
      id: 'weekend',
      title: 'Weekend special',
      description: '20% OFF on all sessions every Saturday and Sunday.',
      badge: '20% OFF',
      terms: 'Sat–Sun only',
      cta: 'View offers',
      href: '/offers',
    },
  ],
  expert: [
    {
      id: 'client-magnet',
      title: 'Client magnet',
      description: 'Offer the first 2 minutes of chat FREE to get discovered by new clients.',
      badge: 'BOOST',
      cta: 'View offers',
      href: '/offers',
    },
    {
      id: 'top-performer',
      title: 'Top performer bonus',
      description: 'Complete 20 sessions this month and earn a ₹500 bonus.',
      badge: '₹500',
      cta: 'View offers',
      href: '/offers',
    },
  ],
};

export const audienceFor = (userType?: string): OfferAudience => (userType === 'expert' ? 'expert' : 'client');

const POPUP_KEY = 'offerPopupLastShown';
const SEEN_KEY = 'offerNotificationsSeen';

const today = () => new Date().toISOString().slice(0, 10);

/** The home popup appears at most once a day. */
export async function shouldShowOfferPopup(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(POPUP_KEY)) !== today();
  } catch {
    return false;
  }
}

export async function markOfferPopupShown(): Promise<void> {
  try {
    await AsyncStorage.setItem(POPUP_KEY, today());
  } catch {}
}

/** Number of offers the user hasn't seen in Notifications yet (drives the bell badge). */
export async function getUnseenOfferCount(audience: OfferAudience): Promise<number> {
  try {
    const seen: string[] = JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) || '[]');
    return PROMO_OFFERS[audience].filter((o) => !seen.includes(o.id)).length;
  } catch {
    return 0;
  }
}

export async function markOffersSeen(audience: OfferAudience): Promise<void> {
  try {
    const seen: string[] = JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) || '[]');
    const next = Array.from(new Set([...seen, ...PROMO_OFFERS[audience].map((o) => o.id)]));
    await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {}
}
