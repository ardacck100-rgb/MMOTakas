import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { ListingRow } from '@/components/ListingCard';
import { Chip, EmptyState, Loader, StatusPill } from '@/components/Common';
import { useMyListings } from '@/api/hooks';
import { LISTING_COLORS } from '@/lib/status';
import { colors } from '@/theme';

const STATUSES = ['ACTIVE', 'PENDING_REVIEW', 'RESERVED', 'SOLD', 'EXPIRED', 'REMOVED'] as const;

export default function MyListings() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('ACTIVE');
  const list = useMyListings(status);
  return (
    <Screen edges={['bottom']}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16 }} style={{ flexGrow: 0 }}>
        {STATUSES.map((s) => <Chip key={s} label={t(`listing.status.${s}`)} selected={status === s} color={LISTING_COLORS[s]} onPress={() => setStatus(s)} />)}
      </ScrollView>
      {list.isLoading ? <Loader /> : (
        <FlashList
          data={list.items}
          keyExtractor={(l) => l.id}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
              <ListingRow listing={item} right={<StatusPill label={t(`listing.status.${item.status}`)} color={LISTING_COLORS[item.status] ?? colors.textMuted} />} />
            </View>
          )}
          onEndReached={() => list.hasNextPage && list.fetchNextPage()}
          refreshing={list.isRefetching}
          onRefresh={() => list.refetch()}
          ListEmptyComponent={<EmptyState icon="package-variant" title={t('common.empty')} action={t('create.title')} onAction={() => router.push('/listing/new')} />}
        />
      )}
    </Screen>
  );
}
