import { useCallback } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Badge } from 'react-native-paper';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { ListingCard } from '@/components/ListingCard';
import { GameTile, GameIcon } from '@/components/GameTile';
import { SectionHeader, Skeleton, ErrorState, Chip } from '@/components/Common';
import { Avatar } from '@/components/Avatar';
import { TrustMeter, VerifiedTick } from '@/components/Trust';
import { PressableScale } from '@/components/PressableScale';
import { useHome, useNotifications } from '@/api/hooks';
import { useMe } from '@/store/auth';
import { colors, rarityColors } from '@/theme';
import { money, timeAgo } from '@/lib/format';
import { TAB_BAR_SPACE } from '@/lib/layout';

const CATEGORY_SHORTCUTS = [
  { icon: 'sword', key: 'item', label: 'Item' },
  { icon: 'cash-multiple', key: 'oyun-parasi', label: 'Gold / Yang' },
  { icon: 'account-key', key: 'hesap', label: 'Hesap' },
  { icon: 'account-hard-hat', key: 'hizmet', label: 'Boost' },
];

export default function HomeScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const { data, isLoading, error, refetch, isRefetching } = useHome();
  const { unreadCount } = useNotifications();
  const { width } = useWindowDimensions();
  const cardW = Math.min(180, (width - 16 * 2 - 12) / 2);
  const onRefresh = useCallback(() => void refetch(), [refetch]);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} tintColor={colors.primaryLight} colors={[colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Başlık */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brand}>⚔️ MMOTakas</Text>
            <Text style={styles.greeting}>{me ? t('home.greeting', { name: me.displayName }) : t('home.greetingGuest')}</Text>
          </View>
          <PressableScale style={styles.iconBtn} onPress={() => router.push(me ? '/notifications' : '/auth/login')}>
            <MaterialCommunityIcons name="bell-outline" size={22} color={colors.text} />
            {unreadCount > 0 && <Badge style={styles.badge} size={16}>{unreadCount > 9 ? '9+' : unreadCount}</Badge>}
          </PressableScale>
          {me ? (
            <PressableScale onPress={() => router.push('/(tabs)/profile')}>
              <Avatar name={me.displayName} url={me.avatarUrl} size={40} />
            </PressableScale>
          ) : (
            <Chip label={t('common.login')} icon="login" selected onPress={() => router.push('/auth/login')} />
          )}
        </View>

        {/* Arama çubuğu */}
        <PressableScale style={{ marginHorizontal: 16 }} onPress={() => router.push('/(tabs)/explore')}>
          <GlassCard padding={14} style={styles.search}>
            <View style={styles.searchRow}>
              <MaterialCommunityIcons name="magnify" size={22} color={colors.textMuted} />
              <Text style={styles.searchText}>{t('home.searchPlaceholder')}</Text>
              <MaterialCommunityIcons name="tune-variant" size={20} color={colors.primaryLight} />
            </View>
          </GlassCard>
        </PressableScale>

        {/* Kategori kısayolları */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats}>
          {CATEGORY_SHORTCUTS.map((c) => (
            <Chip key={c.key} label={c.label} icon={c.icon} onPress={() => router.push({ pathname: '/(tabs)/explore', params: { category: c.key } })} />
          ))}
          <Chip label={t('listing.type.TRADE')} icon="swap-horizontal" color={colors.warning} onPress={() => router.push({ pathname: '/(tabs)/explore', params: { type: 'TRADE' } })} />
          <Chip label={t('listing.type.BUY')} icon="magnify-scan" color={colors.accent} onPress={() => router.push({ pathname: '/(tabs)/explore', params: { type: 'BUY' } })} />
        </ScrollView>

        {error && !data ? <ErrorState message={(error as Error).message} onRetry={onRefresh} /> : null}

        {/* Popüler oyunlar */}
        <SectionHeader title={t('home.popularGames')} icon="gamepad-variant" />
        {isLoading ? (
          <View style={styles.hRow}>{[0, 1, 2].map((i) => <Skeleton key={i} style={{ width: 132, height: 124 }} />)}</View>
        ) : (
          <FlatList
            horizontal
            data={data?.popularGames ?? []}
            keyExtractor={(g) => g.id}
            renderItem={({ item, index }) => (
              <Animated.View entering={FadeInDown.delay(index * 50)}>
                <GameTile game={item} />
              </Animated.View>
            )}
            contentContainerStyle={styles.hRow}
            showsHorizontalScrollIndicator={false}
          />
        )}

        {/* Öne çıkanlar */}
        {!!data?.featured.length && (
          <>
            <SectionHeader title={t('home.featured')} icon="star-four-points" />
            <FlatList
              horizontal
              data={data.featured}
              keyExtractor={(l) => l.id}
              renderItem={({ item }) => <ListingCard listing={item} width={cardW} />}
              contentContainerStyle={styles.hRow}
              showsHorizontalScrollIndicator={false}
            />
          </>
        )}

        {/* Trend itemler */}
        {!!data?.trendingItems.length && (
          <>
            <SectionHeader title={t('home.trending')} icon="fire" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
              {data.trendingItems.map((it, i) => (
                <PressableScale key={it.id} onPress={() => router.push({ pathname: '/(tabs)/explore', params: { itemId: it.id, q: it.name } })}>
                  <GlassCard padding={12} style={{ width: 160 }}>
                    <Text style={styles.trendRank}>#{i + 1}</Text>
                    <Text style={[styles.trendName, { color: rarityColors[it.rarity] }]} numberOfLines={1}>{it.name}</Text>
                    <Text style={styles.trendGame} numberOfLines={1}>{it.game.name}</Text>
                    <View style={styles.trendRow}>
                      <MaterialCommunityIcons name="trending-up" size={14} color={colors.success} />
                      <Text style={styles.trendMeta}>{t('home.listings', { count: it.listings })}</Text>
                    </View>
                    {it.minPrice !== null && <Text style={styles.trendPrice}>{t('home.from', { price: money(it.minPrice) })}</Text>}
                  </GlassCard>
                </PressableScale>
              ))}
            </ScrollView>
          </>
        )}

        {/* En yeni ilanlar */}
        <SectionHeader title={t('home.latest')} icon="lightning-bolt" action={t('common.seeAll')} onAction={() => router.push('/(tabs)/explore')} />
        <View style={styles.grid}>
          {isLoading
            ? [0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ width: cardW, height: 240 }} />)
            : data?.latest.map((l, i) => (
                <Animated.View key={l.id} entering={FadeInDown.delay(Math.min(i, 6) * 40)} style={{ width: cardW }}>
                  <ListingCard listing={l} />
                </Animated.View>
              ))}
        </View>

        {/* Son takaslar */}
        {!!data?.recentTrades.length && (
          <>
            <SectionHeader title={t('home.recentTrades')} icon="handshake" />
            <GlassCard style={{ marginHorizontal: 16 }} padding={6}>
              {data.recentTrades.slice(0, 6).map((tr) => (
                <PressableScale key={tr.id} style={styles.tradeRow} onPress={() => tr.listing && router.push(`/listing/${tr.listing.id}`)}>
                  {tr.listing && <GameIcon game={{ name: tr.listing.game.name, color: tr.listing.game.color, iconUrl: tr.listing.game.iconUrl }} size={34} />}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tradeTitle} numberOfLines={1}>{tr.listing?.title ?? '—'}</Text>
                    <Text style={styles.tradeSub} numberOfLines={1}>{t('home.tradedBetween', { a: tr.partyA.displayName, b: tr.partyB.displayName })}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {tr.listing?.price != null && <Text style={styles.tradePrice}>{money(tr.listing.price, tr.listing.currency)}</Text>}
                    <Text style={styles.tradeSub}>{timeAgo(tr.completedAt)}</Text>
                  </View>
                </PressableScale>
              ))}
            </GlassCard>
          </>
        )}

        {/* Öne çıkan satıcılar */}
        {!!data?.featuredSellers.length && (
          <>
            <SectionHeader title={t('home.topSellers')} icon="crown" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
              {data.featuredSellers.map((s) => (
                <PressableScale key={s.id} onPress={() => router.push(`/user/${s.username}`)}>
                  <GlassCard padding={14} style={{ width: 130, alignItems: 'center' }}>
                    <View style={{ alignItems: 'center', gap: 6 }}>
                      <Avatar name={s.displayName} url={s.avatarUrl} size={52} />
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <Text style={styles.sellerName} numberOfLines={1}>{s.displayName}</Text>
                        {s.isVerified && <VerifiedTick size={12} />}
                      </View>
                      <TrustMeter score={s.trustScore} compact />
                      <Text style={styles.tradeSub}>⭐ {s.ratingAvg.toFixed(1)} · {s.completedTrades} {t('profile.trades').toLowerCase()}</Text>
                    </View>
                  </GlassCard>
                </PressableScale>
              ))}
            </ScrollView>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14 },
  brand: { color: colors.primaryLight, fontWeight: '900', fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase' },
  greeting: { color: colors.text, fontWeight: '800', fontSize: 21, marginTop: 2 },
  iconBtn: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  badge: { position: 'absolute', top: 4, right: 4, backgroundColor: colors.danger },
  search: { borderRadius: 18 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchText: { flex: 1, color: colors.textMuted, fontSize: 15 },
  cats: { gap: 8, paddingHorizontal: 16, paddingTop: 14 },
  hRow: { gap: 12, paddingHorizontal: 16, flexDirection: 'row' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 },
  trendRank: { color: colors.primaryLight, fontWeight: '900', fontSize: 12 },
  trendName: { fontWeight: '800', fontSize: 15, marginTop: 2 },
  trendGame: { color: colors.textMuted, fontSize: 11 },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  trendMeta: { color: colors.success, fontSize: 11, fontWeight: '700' },
  trendPrice: { color: colors.accent, fontSize: 12, fontWeight: '700', marginTop: 2 },
  tradeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  tradeTitle: { color: colors.text, fontWeight: '700', fontSize: 13 },
  tradeSub: { color: colors.textMuted, fontSize: 11 },
  tradePrice: { color: colors.success, fontWeight: '800', fontSize: 13 },
  sellerName: { color: colors.text, fontWeight: '700', fontSize: 13, maxWidth: 90 },
});
