import { StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';
import { EmptyState, Loader, Chip } from '@/components/Common';
import { PressableScale } from '@/components/PressableScale';
import { VerifiedTick } from '@/components/Trust';
import { useConversations } from '@/api/hooks';
import { useIsAuthed, useMe } from '@/store/auth';
import type { ConversationSummary } from '@/api/types';
import { colors } from '@/theme';
import { timeAgo } from '@/lib/format';
import { TAB_BAR_SPACE } from '@/lib/layout';

export default function MessagesScreen() {
  const { t } = useTranslation();
  const authed = useIsAuthed();
  const me = useMe();
  const list = useConversations();

  const preview = (c: ConversationSummary) => {
    const m = c.lastMessage;
    if (!m) return '';
    const prefix = m.senderId === me?.id ? '↪ ' : '';
    if (m.type === 'IMAGE') return prefix + t('chat.photo');
    if (m.type === 'FILE') return prefix + t('chat.file');
    if (m.type === 'OFFER') return '🤝 ' + t('chat.offerCard');
    return prefix + m.body;
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>{t('chat.title')}</Text>
        {authed && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label={t('offer.offers')} icon="handshake" onPress={() => router.push('/offers')} />
            <Chip label={t('trade.trades')} icon="progress-check" onPress={() => router.push('/trades')} />
          </View>
        )}
      </View>
      {!authed ? (
        <EmptyState icon="message-lock-outline" title={t('common.loginRequired')} action={t('common.login')} onAction={() => router.push('/auth/login')} />
      ) : list.isLoading ? (
        <Loader />
      ) : (
        <FlashList
          data={list.items}
          keyExtractor={(c) => c.id}
          renderItem={({ item: c }) => (
            <PressableScale style={styles.row} onPress={() => router.push(`/chat/${c.id}`)} scaleTo={0.98}>
              <Avatar name={c.other?.displayName ?? '?'} url={c.other?.avatarUrl} size={52} online={c.other?.isOnline} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.line}>
                  <Text style={[styles.name, c.unread > 0 && { color: '#fff' }]} numberOfLines={1}>{c.other?.displayName ?? '—'}</Text>
                  {c.other?.isVerified && <VerifiedTick size={13} />}
                  <View style={{ flex: 1 }} />
                  <Text style={[styles.time, c.unread > 0 && { color: colors.accent }]}>{timeAgo(c.lastMessageAt)}</Text>
                </View>
                {c.listing && (
                  <View style={styles.line}>
                    <MaterialCommunityIcons name="tag" size={12} color={colors.primaryLight} />
                    <Text style={styles.listing} numberOfLines={1}>{c.listing.title}</Text>
                  </View>
                )}
                <View style={styles.line}>
                  <Text style={[styles.preview, c.unread > 0 && styles.previewUnread]} numberOfLines={1}>{preview(c)}</Text>
                  {c.muted && <MaterialCommunityIcons name="bell-off" size={14} color={colors.textDim} />}
                  {c.unread > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{c.unread > 99 ? '99+' : c.unread}</Text></View>}
                </View>
              </View>
              {c.listing?.media[0] && <Image source={{ uri: c.listing.media[0].thumbUrl ?? c.listing.media[0].url }} style={styles.thumb} />}
            </PressableScale>
          )}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          refreshing={list.isRefetching}
          onRefresh={() => list.refetch()}
          ListEmptyComponent={<EmptyState icon="message-text-outline" title={t('chat.empty')} />}
          ListFooterComponent={<View style={{ height: TAB_BAR_SPACE }} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 10 },
  title: { color: colors.text, fontWeight: '900', fontSize: 28, letterSpacing: -0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { color: colors.text, fontWeight: '700', fontSize: 15, maxWidth: '60%' },
  time: { color: colors.textDim, fontSize: 11 },
  listing: { color: colors.primaryLight, fontSize: 12, flex: 1 },
  preview: { color: colors.textMuted, fontSize: 13, flex: 1 },
  previewUnread: { color: colors.text, fontWeight: '700' },
  badge: { backgroundColor: colors.primary, borderRadius: 10, minWidth: 20, height: 20, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  thumb: { width: 44, height: 44, borderRadius: 10 },
});
