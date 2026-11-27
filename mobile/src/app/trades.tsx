import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';
import { Chip, EmptyState, Loader, StatusPill } from '@/components/Common';
import { PressableScale } from '@/components/PressableScale';
import { useTrades } from '@/api/hooks';
import { useMe } from '@/store/auth';
import { TRADE_COLORS } from '@/lib/status';
import { colors } from '@/theme';
import { timeAgo } from '@/lib/format';

export default function TradesScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const [status, setStatus] = useState<string | undefined>();
  const list = useTrades(status);
  return (
    <Screen edges={['bottom']}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16 }} style={{ flexGrow: 0 }}>
        <Chip label={t('common.all')} selected={!status} onPress={() => setStatus(undefined)} />
        {(['IN_PROGRESS', 'COMPLETED', 'DISPUTED', 'CANCELLED'] as const).map((s) => (
          <Chip key={s} label={t(`trade.status.${s}`)} selected={status === s} color={TRADE_COLORS[s]} onPress={() => setStatus(s)} />
        ))}
      </ScrollView>
      {list.isLoading ? <Loader /> : (
        <FlashList
          data={list.items}
          keyExtractor={(x) => x.id}
          renderItem={({ item: tr }) => {
            const other = tr.partyAId === me?.id ? tr.partyB : tr.partyA;
            return (
              <PressableScale style={styles.row} onPress={() => router.push(`/trade/${tr.id}`)} scaleTo={0.98}>
                <Avatar name={other.displayName} url={other.avatarUrl} size={44} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.name}>{other.displayName}</Text>
                  <Text style={styles.sub} numberOfLines={1}>{tr.listing?.title ?? tr.offer.items.map((i) => i.description).join(' · ')}</Text>
                  <Text style={styles.time}>{timeAgo(tr.createdAt)}</Text>
                </View>
                <StatusPill label={t(`trade.status.${tr.status}`)} color={TRADE_COLORS[tr.status] ?? colors.textMuted} />
              </PressableScale>
            );
          }}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          refreshing={list.isRefetching}
          onRefresh={() => list.refetch()}
          ListEmptyComponent={<EmptyState icon="progress-check" title={t('common.empty')} />}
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
