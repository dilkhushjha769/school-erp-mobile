import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Lexend_400Regular, Lexend_500Medium, Lexend_600SemiBold } from '@expo-google-fonts/lexend';
import { Store } from '../store';

export default function Root() {
  const [ready, error] = useFonts({ Lexend_400Regular, Lexend_500Medium, Lexend_600SemiBold });
  if (!ready && !error) return null;
  return (
    <SafeAreaProvider>
      <Store>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: 'fade_from_bottom', animationDuration: 200 }} />
      </Store>
    </SafeAreaProvider>
  );
}
