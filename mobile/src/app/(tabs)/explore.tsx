import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { ListingCard } from '@/components/ListingCard';
import { FilterSheet } from '@/components/FilterSheet';
import { Chip, EmptyState, ErrorState, Loader } from '@/components/Common';
import { GameIcon } from '@/components/GameTile';
import { Avatar } from '@/components/Avatar';
import { PressableScale } from '@/components/PressableScale';
import { useListings, useSuggest, type ListingFilters } from '@/api/hooks';
import { useIsAuthed } from '@/store/auth';
import { colors, rarityColors } from '@/theme';
import { TAB_BAR_SPACE } from '@/lib/layout';

function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export default function ExploreScreen() {
  const { t } = useTranslation();
  const authed = useIsAuthed();
  const params = useLocalSearchParams<{ q?: string; type?: string; category?: string; itemId?: string; gameId?: string }>();
  const [text, setText] = useState(params.q ?? '');
  const [focused, setFocused] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [filters, setFilters] = useState<ListingFilters & { gameSlug?: string; categorySlug?: string }>({ sort: 'newest' });

  // Ana sayfadan gelen kısayol parametreleri
  useEffect(() => {
    setFilters((f) => ({
      ...f,
      type: (params.type as ListingFilters['type']) ?? f.type,
      categorySlug: params.category ?? undefined,
      itemId: params.itemId ?? undefined,
      gameId: params.gameId ?? f.gameId,
    }));
    if (params.q !== undefined) setText(params.q);
  }, [params.type, params.category, params.itemId, params.q, params.gameId]);

  const q = useDebounced(text.trim());
  const suggest = useSuggest(focused ? q : '');
  const { gameSlug: _gs, ...apiFilters } = filters;
  const list = useListings({ ...apiFilters, q: q || undefined });
  const activeCount = useMemo(
    () => ['gameId', 'serverId', 'type', 'acceptsTrade', 'minPrice', 'maxPrice', 'categorySlug', 'itemId', 'following'].filter((k) => filters[k as keyof typeof filters] !== undefined).length,
    [filters],
  );

  const showSuggest = focused && q.length >= 2 && !!suggest.data && (suggest.data.games.length + suggest.data.users.length + suggest.data.items.length > 0);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>{t('search.title')}</Text>
      </View>
      <View style={styles.searchRow}>
        <View style={styles.inputWrap}>
          <MaterialCommunityIcons name="magnify" size={22} color={colors.textMuted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t('search.placeholder')}
            placeholderTextColor={colors.textDim}
            style={styles.input}
            returnKeyType="search"
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            autoCorrect={false}
          />
          {!!text && <MaterialCommunityIcons name="close-circle" size={18} color={colors.textMuted} onPress={() => setText('')} />}
        </View>
        <PressableScale style={styles.filterBtn} onPress={() => setSheet(true)}>
          <MaterialCommunityIcons name="tune-variant" size={22} color="#fff" />
          {activeCount > 0 && <View style={styles.dot}><Text style={styles.dotText}>{activeCount}</Text></View>}
        </PressableScale>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} style={{ flexGrow: 0 }}>
        {authed && <Chip label={t('search.following')} icon="account-heart" selected={!!filters.following} onPress={() => setFilters((f) => ({ ...f, following: f.following ? undefined : true }))} />}
        {(['newest', 'price_asc', 'price_desc', 'popular'] as const).map((s) => (
          <Chip key={s} label={t(`search.sorts.${s}`)} selected={(filters.sort ?? 'newest') === s} onPress={() => setFilters((f) => ({ ...f, sort: s }))} />
        ))}
        {filters.categorySlug && <Chip label={`✕ ${filters.categorySlug}`} selected onPress={() => setFilters((f) => ({ ...f, categorySlug: undefined }))} />}
        {filters.itemId && <Chip label="✕ item" selected onPress={() => setFilters((f) => ({ ...f, itemId: undefined }))} />}
      </ScrollView>

      {showSuggest ? (
        <ScrollView style={styles.suggest} keyboardShouldPersistTaps="handled">
          {suggest.data!.games.map((g) => (
            <PressableScale key={g.id} style={styles.sRow} onPress={() => router.push(`/game/${g.slug}`)}>
              <GameIcon game={g} size={30} />
              <Text style={styles.sText}>{g.name}</Text>
              <Text style={styles.sKind}>{t('search.games')}</Text>
            </PressableScale>
          ))}
          {suggest.data!.items.map((it) => (
            <PressableScale key={it.id} style={styles.sRow} onPress={() => { setText(it.name); setFilters((f) => ({ ...f, itemId: it.id })); setFocused(false); }}>
              <MaterialCommunityIcons name="sword" size={22} color={rarityColors[it.rarity]} />
              <Text style={[styles.sText, { color: rarityColors[it.rarity] }]}>{it.name}</Text>
              <Text style={styles.sKind}>{it.game.name}</Text>
            </PressableScale>
          ))}
          {suggest.data!.users.map((u) => (
            <PressableScale key={u.id} style={styles.sRow} onPress={() => router.push(`/user/${u.username}`)}>
              <Avatar name={u.displayName} url={u.avatarUrl} size={30} />
              <Text style={styles.sText}>{u.displayName} <Text style={styles.sKind}>@{u.username}</Text></Text>
              <Text style={styles.sKind}>{t('search.users')}</Text>
            </PressableScale>
          ))}
        </ScrollView>
      ) : list.isLoading ? (
        <Loader />
      ) : list.error && !list.items.length ? (
        <ErrorState message={(list.error as Error).message} onRetry={() => list.refetch()} />
      ) : (
        <FlashList
          data={list.items}
          numColumns={2}
          keyExtractor={(l) => l.id}
          renderItem={({ item, index }) => (
            <View style={{ paddingLeft: index % 2 === 0 ? 16 : 6, paddingRight: index % 2 === 0 ? 6 : 16, paddingBottom: 12 }}>
              <ListingCard listing={item} />
            </View>
          )}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
          onEndReachedThreshold={0.6}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => list.refetch()}
          ListEmptyComponent={<EmptyState icon="magnify-close" title={t('search.noResults')} />}
          ListFooterComponent={list.isFetchingNextPage ? <Loader /> : <View style={{ height: TAB_BAR_SPACE }} />}
          keyboardDismissMode="on-drag"
        />
      )}

      <FilterSheet
        visible={sheet}
        value={filters}
        onClose={() => setSheet(false)}
        onApply={(f) => {
          setFilters(f);
          setSheet(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 8 },
  title: { color: colors.text, fontWeight: '900', fontSize: 28, letterSpacing: -0.5 },
  searchRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  inputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, height: 50 },
  input: { flex: 1, color: colors.text, fontSize: 15, height: 50 },
  filterBtn: { width: 50, height: 50, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 6, right: 6, backgroundColor: colors.accent, borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#000', fontSize: 10, fontWeight: '900' },
  quick: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  suggest: { marginHorizontal: 16, borderRadius: 16, backgroundColor: colors.bg2, borderWidth: 1, borderColor: colors.glassBorder },
  sRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder },
  sText: { flex: 1, color: colors.text, fontWeight: '600' },
  sKind: { color: colors.textMuted, fontSize: 11 },
});
