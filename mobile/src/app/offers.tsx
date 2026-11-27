import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SegmentedButtons } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';
import { EmptyState, Loader, StatusPill } from '@/components/Common';
import { PressableScale } from '@/components/PressableScale';
import { useOffers } from '@/api/hooks';
import { colors } from '@/theme';
import { timeAgo } from '@/lib/format';
import { OFFER_COLORS } from '@/lib/status';

export default function OffersScreen() {
  const { t } = useTranslation();
  const [box, setBox] = useState<'incoming' | 'outgoing'>('incoming');
  const list = useOffers(box);
  return (
    <Screen edges={['bottom']}>
      <View style={{ padding: 16 }}>
        <SegmentedButtons
          value={box}
          onValueChange={(v) => setBox(v as typeof box)}
          buttons={[{ value: 'incoming', label: t('offer.inbox'), icon: 'inbox-arrow-down' }, { value: 'outgoing', label: t('offer.outbox'), icon: 'send' }]}
        />
      </View>
      {list.isLoading ? <Loader /> : (
        <FlashList
          data={list.items}
          keyExtractor={(o) => o.id}
          renderItem={({ item: o }) => {
            const u = box === 'incoming' ? o.fromUser : o.toUser;
            const lines = o.items.length;
            return (
              <PressableScale style={styles.row} onPress={() => router.push(`/offer/${o.id}`)} scaleTo={0.98}>
                <Avatar name={u.displayName} url={u.avatarUrl} size={44} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.name}>{u.displayName}</Text>
                  <Text style={styles.sub} numberOfLines={1}>{o.listing?.title ?? `${lines} kalem`}</Text>
                  <Text style={styles.time}>{timeAgo(o.createdAt)}</Text>
                </View>
                <StatusPill label={t(`offer.status.${o.status}`)} color={OFFER_COLORS[o.status] ?? colors.textMuted} />
                <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textDim} />
              </PressableScale>
            );
          }}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          refreshing={list.isRefetching}
          onRefresh={() => list.refetch()}
          ListEmptyComponent={<EmptyState icon="handshake-outline" title={t('common.empty')} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginHorizontal: 16, marginBottom: 10, borderRadius: 16, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  name: { color: colors.text, fontWeight: '800' },
  sub: { color: colors.textMuted, fontSize: 13 },
  time: { color: colors.textDim, fontSize: 11 },
});
