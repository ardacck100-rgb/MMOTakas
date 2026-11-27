import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api } from '@/api/client';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let registeredToken: string | null = null;

/**
 * Push izinlerini ister, Expo push token'ı alır ve backend'e kaydeder.
 * EAS projectId yoksa (yerel geliştirme) sessizce atlar — uygulama içi bildirimler socket ile çalışmaya devam eder.
 */
export async function registerForPush() {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Genel',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#7C4DFF',
      });
    }
    const { status: existing } = await Notifications.getPermissionsAsync();
    const status = existing === 'granted' ? existing : (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (token !== registeredToken) {
      await api('/notifications/devices', { method: 'POST', body: { token, platform: Platform.OS } });
      registeredToken = token;
    }
    return token;
  } catch {
    return null;
  }
}

export async function unregisterPush() {
  if (!registeredToken) return;
  await api('/notifications/devices', { method: 'DELETE', body: { token: registeredToken } }).catch(() => undefined);
  registeredToken = null;
}

/** Bildirim verisinden uygulama içi rotayı üretir */
export function routeForNotification(data?: Record<string, unknown> | null): string | null {
  if (!data) return null;
  if (data.tradeId) return `/trade/${data.tradeId}`;
  if (data.offerId) return `/offer/${data.offerId}`;
  if (data.conversationId) return `/chat/${data.conversationId}`;
  if (data.listingId) return `/listing/${data.listingId}`;
  if (data.userId) return `/user/${data.userId}`;
  return '/notifications';
}
