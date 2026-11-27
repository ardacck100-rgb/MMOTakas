import { StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router, useNavigation } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { EmptyState, Loader } from '@/components/Common';
import { PressableScale } from '@/components/PressableScale';
import { notificationIcon } from '@/components/InAppToast';
import { keys, useNotifications } from '@/api/hooks';
import { api } from '@/api/client';
import { routeForNotification } from '@/lib/notifications';
import { colors } from '@/theme';
import { timeAgo } from '@/lib/format';

const TYPE_COLORS: Record<string, string> = { NEW_OFFER: colors.gold, OFFER_UPDATE: colors.accent, MESSAGE: colors.primaryLight, PRICE_CHANGE: colors.success, TRADE_COMPLETED: colors.success, TRADE_UPDATE: colors.warning, REVIEW: colors.gold, BADGE: '#FF4081', LISTING_COMMENT: colors.accent };

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const nav = useNavigation();
  const qc = useQueryClient();
  const list = useNotifications();

  const markRead = async (ids?: string[]) => {
    await api('/notifications/read', { method: 'POST', body: { ids } }).catch(() => undefined);
    qc.invalidateQueries({ queryKey: keys.notifications });
  };

  useEffect(() => {
    nav.setOptions({
      headerRight: () => (list.unreadCount ? <MaterialCommunityIcons name="check-all" size={24} color={colors.primaryLight} onPress={() => markRead()} accessibilityLabel={t('notifications.markAll')} /> : null),
    });
  }, [list.unreadCount]); // eslint-disable-line react-hooks/exhaustive-deps

  if (list.isLoading) return <Screen edges={[]}><Loader /></Screen>;
  return (
    <Screen edges={['bottom']}>
      <FlashList
        data={list.items}
        keyExtractor={(n) => n.id}
        renderItem={({ item: n }) => {
          const c = TYPE_COLORS[n.type] ?? colors.textMuted;
          return (
            <PressableScale
              scaleTo={0.98}
              style={[styles.row, !n.readAt && styles.unread]}
              onPress={() => {
                if (!n.readAt) void markRead([n.id]);
                const r = routeForNotification(n.data);
                if (r && r !== '/notifications') router.push(r as never);
              }}
            >
              <View style={[styles.icon, { backgroundColor: `${c}22` }]}>
                <MaterialCommunityIcons name={notificationIcon(n.type) as never} size={20} color={c} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.title, !n.readAt && { color: '#fff' }]}>{n.title}</Text>
                <Text style={styles.body} numberOfLines={2}>{n.body}</Text>
                <Text style={styles.time}>{timeAgo(n.createdAt)}</Text>
              </View>
              {!n.readAt && <View style={styles.dot} />}
            </PressableScale>
          );
        }}
        onEndReached={() => list.hasNextPage && list.fetchNextPage()}
        refreshing={list.isRefetching}
        onRefresh={() => list.refetch()}
        ListEmptyComponent={<EmptyState icon="bell-sleep-outline" title={t('notifications.empty')} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder, alignItems: 'center' },
  unread: { backgroundColor: 'rgba(124,77,255,0.07)' },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontWeight: '700' },
  body: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  time: { color: colors.textDim, fontSize: 11 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
});
