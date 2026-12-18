import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, LayoutDashboard, Search, MessageCircle, User } from 'lucide-react-native';
import { useThemeRefresh, tc } from '../../utils/theme';
import { useViewMode } from '../../utils/useViewMode';
import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../config/firebase';
import { startEarningsSettlement } from '../../utils/sessionBilling';

/** Credits an expert's share of paid calls/chats to their wallet while signed in. */
function useEarningsSettlement() {
  useEffect(() => {
    let stop: (() => void) | null = null;
    const stopAuth = onAuthStateChanged(auth, (user) => {
      stop?.();
      stop = user ? startEarningsSettlement(user.uid) : null;
    });
    return () => {
      stopAuth();
      stop?.();
    };
  }, []);
}

export default function TabLayout() {
  useThemeRefresh();
  useEarningsSettlement();
  // Advice mode browses experts; Expert mode gets a dashboard and no expert search.
  const { mode } = useViewMode();
  const isExpert = mode === 'expert';
  // Phones with a gesture bar / home indicator need extra room under the labels.
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: tc('#FFFFFF', 'bg'),
          borderTopWidth: 1,
          borderTopColor: tc('#E5E7EB', 'border'),
          paddingTop: 8,
          // Room under the labels, plus the phone's gesture bar / home indicator.
          paddingBottom: 12 + insets.bottom,
          // 58px for icon + label (they need ~44), so nothing gets clipped.
          height: 78 + insets.bottom,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontFamily: 'Inter-Medium',
          marginTop: 2,
        },
        tabBarActiveTintColor: tc('#2563EB'),
        tabBarInactiveTintColor: tc('#9CA3AF'),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: isExpert ? 'Dashboard' : 'Home',
          tabBarIcon: ({ size, color }) =>
            isExpert ? <LayoutDashboard size={size} color={color} /> : <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Search',
          // Finding experts is for Advice mode only.
          href: isExpert ? null : undefined,
          tabBarIcon: ({ size, color }) => (
            <Search size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarIcon: ({ size, color }) => (
            <MessageCircle size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ size, color }) => (
            <User size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}