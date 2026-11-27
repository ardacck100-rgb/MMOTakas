import '@/i18n';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import * as Notifications from 'expo-notifications';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PaperProvider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useTranslation } from 'react-i18next';
import { theme, colors } from '@/theme';
import { queryClient, persistOptions } from '@/lib/queryClient';
import { useAuth } from '@/store/auth';
import { ensureFreshSession } from '@/api/client';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { registerForPush, routeForNotification } from '@/lib/notifications';
import { InAppToast } from '@/components/InAppToast';
import i18n from '@/i18n';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);

/** Açılış: güvenli depodan refresh token → yeni access token → socket + push */
function useBootstrap() {
  const accessToken = useAuth((s) => s.accessToken);
  const user = useAuth((s) => s.user);

  useEffect(() => {
    (async () => {
      try {
        const rt = await useAuth.getState().hydrate();
        if (rt) await ensureFreshSession();
      } finally {
        await SplashScreen.hideAsync().catch(() => undefined);
      }
    })();
  }, []);

  useEffect(() => {
    if (!accessToken) {
      disconnectSocket();
      return;
    }
    connectSocket();
    void registerForPush();
  }, [accessToken]);

  useEffect(() => {
    if (user?.locale && user.locale !== i18n.language) void i18n.changeLanguage(user.locale);
  }, [user?.locale]);

  // Push bildirimine dokunulunca ilgili ekrana git
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const route = routeForNotification(r.notification.request.content.data as Record<string, unknown>);
      if (route) router.push(route as never);
    });
    return () => sub.remove();
  }, []);
}

export default function RootLayout() {
  useBootstrap();
  const { t } = useTranslation();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
          <PaperProvider theme={theme} settings={{ icon: (props) => <MaterialCommunityIcons {...(props as object)} name={props.name as never} /> }}>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.bg },
                headerTintColor: colors.text,
                headerTitleStyle: { fontWeight: '800' },
                headerShadowVisible: false,
                contentStyle: { backgroundColor: colors.bg },
                animation: 'slide_from_right',
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="auth/login" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="auth/register" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="auth/forgot" options={{ title: t('auth.resetTitle') }} />
              <Stack.Screen name="listing/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="listing/new" options={{ title: t('create.title') }} />
              <Stack.Screen name="chat/[id]" options={{ title: t('chat.title') }} />
              <Stack.Screen name="offer/new" options={{ title: t('offer.newTitle'), presentation: 'modal' }} />
              <Stack.Screen name="offer/[id]" options={{ title: t('offer.title') }} />
              <Stack.Screen name="offers" options={{ title: t('offer.offers') }} />
              <Stack.Screen name="trade/[id]" options={{ title: t('trade.title') }} />
              <Stack.Screen name="trades" options={{ title: t('trade.trades') }} />
              <Stack.Screen name="user/[handle]" options={{ headerShown: false }} />
              <Stack.Screen name="game/[slug]" options={{ headerShown: false }} />
              <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
              <Stack.Screen name="favorites" options={{ title: t('profile.favorites') }} />
              <Stack.Screen name="my-listings" options={{ title: t('profile.myListings') }} />
              <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
              <Stack.Screen name="report" options={{ title: t('report.title'), presentation: 'modal' }} />
            </Stack>
            <InAppToast />
          </PaperProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
