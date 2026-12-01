import { DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { colors } from '@/constants/design';
import { SmsPaymentsProvider } from '@/hooks/use-sms-payments';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import {
  clearAutomaticNotificationSync,
  configureAutomaticNotificationSync,
} from '@/services/notification-monitor';

function NotificationSyncBridge() {
  const { user, isReady } = useAuth();

  useEffect(() => {
    if (Platform.OS !== 'android' || !isReady) return;
    let active = true;
    if (!user) {
      void clearAutomaticNotificationSync().catch((error: unknown) => {
        console.error('Unable to disable background payment notification sync.', error);
      });
      return () => { active = false; };
    }

    const configure = async (clearPrevious: boolean) => {
      try {
        if (clearPrevious) await clearAutomaticNotificationSync();
        const settings = await api.monitorSettings();
        if (active) {
          await configureAutomaticNotificationSync(user.id, settings.authorizedNotificationApps);
        }
      } catch (error) {
        if (active) console.error('Unable to configure background payment notification sync.', error);
      }
    };
    void configure(true);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void configure(false);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [isReady, user]);

  return null;
}

const appTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

export default function RootLayout() {
  return (
    <AuthProvider>
      <NotificationSyncBridge />
      <SmsPaymentsProvider>
        <ThemeProvider value={appTheme}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="splash" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="login" />
            <Stack.Screen name="register" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="payment-orders" />
          </Stack>
        </ThemeProvider>
      </SmsPaymentsProvider>
    </AuthProvider>
  );
}
