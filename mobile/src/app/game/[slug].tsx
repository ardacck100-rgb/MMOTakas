import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { ListingCard } from '@/components/ListingCard';
import { GameIcon } from '@/components/GameTile';
import { Chip, EmptyState, ErrorState, GradientButton, Loader } from '@/components/Common';
import { PressableScale } from '@/components/PressableScale';
import { keys, useGame, useListings } from '@/api/hooks';
import { api } from '@/api/client';
import { useIsAuthed } from '@/store/auth';
import { colors } from '@/theme';

export default function GameScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const authed = useIsAuthed();
  const { data: g, isLoading, error, refetch } = useGame(slug);
  const [serverId, setServerId] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [type, setType] = useState<'SELL' | 'BUY' | 'TRADE' | undefined>();
  const list = useListings({ gameId: g?.id, serverId, categoryId, type }, !!g?.id);

  const follow = async () => {
    if (!authed) return router.push('/auth/login');
    await api(`/games/${g!.id}/follow`, { method: g!.isFollowing ? 'DELETE' : 'POST' });
    qc.invalidateQueries({ queryKey: keys.game(slug!) });
    qc.invalidateQueries({ queryKey: keys.games });
  };

  if (isLoading) return <Screen><Loader /></Screen>;
  if (error || !g) return <Screen><ErrorState message={(error as Error)?.message} onRetry={refetch} /></Screen>;

  const header = (
    <View>
      <View style={{ height: 210 + insets.top }}>
        {g.coverUrl ? <Image source={{ uri: g.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <LinearGradient colors={[`${g.color}CC`, `${g.color}44`, colors.bg]} style={StyleSheet.absoluteFill} />
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <PressableScale style={styles.roundBtn} onPress={() => router.back()}>
            <MaterialCommunityIcons name="arrow-left" size={22} color="#fff" />
          </PressableScale>
        </View>
        <View style={styles.heroBottom}>
          <GameIcon game={g} size={64} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{g.name}</Text>
            <Text style={styles.meta}>{t('home.listings', { count: g.listingCount })} · {t('game.followers', { count: g.followerCount })}</Text>
          </View>
          <GradientButton title={g.isFollowing ? t('game.following') : t('game.follow')} icon={g.isFollowing ? 'check' : 'plus'} onPress={follow} colorsOverride={g.isFollowing ? ['#2A2F55', '#1E2342'] : [g.color, `${g.color}AA`]} style={{ minWidth: 110 }} />
        </View>
      </View>
      {!!g.description && <Text style={styles.desc}>{g.description}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label={t('game.allServers')} selected={!serverId} onPress={() => setServerId(undefined)} icon="server" />
        {g.servers?.map((s) => <Chip key={s.id} label={s.name} selected={serverId === s.id} color={g.color} onPress={() => setServerId(serverId === s.id ? undefined : s.id)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {g.categories?.map((c) => <Chip key={c.id} label={c.name} icon={c.icon ?? undefined} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? undefined : c.id)} />)}
        {(['SELL', 'BUY', 'TRADE'] as const).map((ty) => <Chip key={ty} label={t(`listing.type.${ty}`)} selected={type === ty} color={colors.accent} onPress={() => setType(type === ty ? undefined : ty)} />)}
      </ScrollView>
    </View>
  );

  return (
    <Screen edges={[]}>
      <FlashList
        data={list.items}
        numColumns={2}
        keyExtractor={(l) => l.id}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => (
          <View style={{ paddingLeft: index % 2 === 0 ? 16 : 6, paddingRight: index % 2 === 0 ? 6 : 16, paddingBottom: 12 }}>
            <ListingCard listing={item} />
          </View>
        )}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        ListEmptyComponent={list.isLoading ? <Loader /> : <EmptyState icon="sword-cross" title={t('search.noResults')} />}
        ListFooterComponent={list.isFetchingNextPage ? <Loader /> : <View style={{ height: 40 }} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', left: 12 },
  roundBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  heroBottom: { position: 'absolute', left: 16, right: 16, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: '#fff', fontSize: 24, fontWeight: '900' },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  desc: { color: colors.textMuted, paddingHorizontal: 16, lineHeight: 20 },
  chips: { gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
});
