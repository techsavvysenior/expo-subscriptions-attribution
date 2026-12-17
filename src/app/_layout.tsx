import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppServicesProvider } from '@/state/AppServicesProvider';
import { dark, light, type Theme, ThemeContext } from '@/ui/theme';

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = useMemo<Theme>(() => ({ scheme, colors: scheme === 'dark' ? dark : light }), [scheme]);

  return (
    <SafeAreaProvider>
      <ThemeContext.Provider value={theme}>
        <AppServicesProvider>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.colors.background },
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
            <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
            <Stack.Screen name="privacy" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          </Stack>
        </AppServicesProvider>
      </ThemeContext.Provider>
    </SafeAreaProvider>
  );
}
