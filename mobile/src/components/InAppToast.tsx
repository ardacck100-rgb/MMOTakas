import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { onInAppNotification } from '@/lib/socket';
import { routeForNotification } from '@/lib/notifications';
import type { AppNotification } from '@/api/types';
import { colors } from '@/theme';
import { PressableScale } from './PressableScale';

const ICONS: Record<string, string> = {
  NEW_OFFER: 'handshake',
  OFFER_UPDATE: 'swap-horizontal',
  MESSAGE: 'message-text',
  PRICE_CHANGE: 'tag-arrow-down',
  LISTING_COMMENT: 'comment-text-multiple',
  TRADE_UPDATE: 'progress-check',
  TRADE_COMPLETED: 'check-circle',
  REVIEW: 'star',
  BADGE: 'medal',
  SYSTEM: 'bell',
};
export const notificationIcon = (type: string) => ICONS[type] ?? 'bell';

/** Uygulama açıkken socket'ten gelen bildirimleri üstte kayan bir kart olarak gösterir */
export function InAppToast() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [current, setCurrent] = useState<AppNotification | null>(null);

  useEffect(
    () =>
      onInAppNotification((n) => {
        // Zaten o sohbetteysek mesaj bildirimi gösterme
        if (n.type === 'MESSAGE' && n.data?.conversationId && pathname.includes(String(n.data.conversationId))) return;
        setCurrent(n);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      }),
    [pathname],
  );

  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setCurrent(null), 4000);
    return () => clearTimeout(t);
  }, [current]);

  if (!current) return null;
  return (
    <Animated.View entering={FadeInUp.springify().damping(16)} exiting={FadeOutUp} style={[styles.wrap, { top: insets.top + 8 }]}>
      <PressableScale
        style={styles.card}
        onPress={() => {
          const r = routeForNotification(current.data);
          setCurrent(null);
          if (r) router.push(r as never);
        }}
      >
        <View style={styles.icon}>
          <MaterialCommunityIcons name={notificationIcon(current.type) as never} size={20} color={colors.primaryLight} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{current.title}</Text>
          <Text style={styles.body} numberOfLines={2}>{current.body}</Text>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 999 },
  card: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 18, backgroundColor: 'rgba(30,35,66,0.97)', borderWidth: 1, borderColor: 'rgba(179,136,255,0.35)', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16, elevation: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(124,77,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontWeight: '800' },
  body: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
});
