import '../utils/suppressErrors';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { FONTS } from '../constants/Typography';
import * as SplashScreen from 'expo-splash-screen';
import AuthWrapper from '../components/AuthWrapper';
import NavigationHandler from '../components/NavigationHandler';
import { DARK, ThemeProvider, useTheme } from '../utils/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    [FONTS.regular]: Inter_400Regular,
    [FONTS.medium]: Inter_500Medium,
    [FONTS.semibold]: Inter_600SemiBold,
    [FONTS.bold]: Inter_700Bold,
    [FONTS.extrabold]: Inter_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <ThemeProvider>
      <ThemedApp />
    </ThemeProvider>
  );
}

const navDark = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: DARK.page, card: DARK.surface, border: DARK.border, text: DARK.text, primary: '#60A5FA' },
};
const navLight = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: '#F8FAFC' } };

function ThemedApp() {
  const { scheme } = useTheme();
  return (
    <NavigationThemeProvider value={scheme === 'dark' ? navDark : navLight}>
    <AuthWrapper>
      <NavigationHandler />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ headerShown: false }} />
        <Stack.Screen name="profile-edit" options={{ headerShown: false }} />
        <Stack.Screen name="quick-actions" options={{ headerShown: false }} />
        <Stack.Screen name="incoming-call" options={{ headerShown: false, animationEnabled: false }} />
        <Stack.Screen name="+not-found" />
      </Stack>
      <StatusBar style={scheme === 'dark' ? 'light' : 'auto'} />
    </AuthWrapper>
    </NavigationThemeProvider>
  );
}
