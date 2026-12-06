import { Stack } from 'expo-router';
import { useThemeRefresh } from '../../utils/theme';

export default function AuthLayout() {
  useThemeRefresh();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="welcome" />
      <Stack.Screen name="login" />
      <Stack.Screen name="verify-otp" />
      <Stack.Screen name="oauth-redirect" options={{ animation: 'none' }} />
      <Stack.Screen name="user-type-selection" />
      <Stack.Screen name="profile-setup" />
      <Stack.Screen name="reactivate-account" />
    </Stack>
  );
}
