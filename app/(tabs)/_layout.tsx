import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Search, MessageCircle, User } from 'lucide-react-native';
import { useThemeRefresh, tc } from '../../utils/theme';

export default function TabLayout() {
  useThemeRefresh();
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
          title: 'Home',
          tabBarIcon: ({ size, color }) => (
            <Home size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Search',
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