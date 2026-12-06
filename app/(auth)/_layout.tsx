import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="welcome" />
      <Stack.Screen name="login" />
      <Stack.Screen name="verify-otp" />
      <Stack.Screen name="email-login" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="user-type-selection" />
      <Stack.Screen name="profile-setup" />
    </Stack>
  );
}
