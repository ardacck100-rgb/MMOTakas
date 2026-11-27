import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SegmentedButtons } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { ListingRow } from '@/components/ListingCard';
import { Avatar } from '@/components/Avatar';
import { GameIcon } from '@/components/GameTile';
import { EmptyState, Loader } from '@/components/Common';
import { TrustMeter, VerifiedTick } from '@/components/Trust';
import { PressableScale } from '@/components/PressableScale';
import { useFavorites, useFollowing } from '@/api/hooks';
import { colors } from '@/theme';

export default function FavoritesScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'listings' | 'sellers' | 'games'>('listings');
  const favs = useFavorites();
  const following = useFollowing();
  return (
    <Screen edges={['bottom']}>
      <View style={{ padding: 16 }}>
        <SegmentedButtons
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          buttons={[
            { value: 'listings', label: t('favorites.listings'), icon: 'heart' },
            { value: 'sellers', label: t('favorites.sellers'), icon: 'account-heart' },
            { value: 'games', label: t('favorites.games'), icon: 'gamepad-variant' },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 30 }}>
        {tab === 'listings' && (favs.isLoading ? <Loader /> : favs.items.length ? favs.items.map((l) => <ListingRow key={l.id} listing={l} />) : <EmptyState icon="heart-outline" title={t('common.empty')} />)}
        {tab === 'sellers' && (following.isLoading ? <Loader /> : following.data?.users.length ? following.data.users.map((u) => (
          <PressableScale key={u.id} style={styles.row} onPress={() => router.push(`/user/${u.username}`)}>
            <Avatar name={u.displayName} url={u.avatarUrl} size={44} online={u.isOnline} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={styles.name}>{u.displayName}</Text>
                {u.isVerified && <VerifiedTick size={13} />}
              </View>
              <Text style={styles.sub}>@{u.username} · ⭐ {u.ratingAvg.toFixed(1)}</Text>
            </View>
            <TrustMeter score={u.trustScore} compact />
          </PressableScale>
        )) : <EmptyState icon="account-heart-outline" title={t('common.empty')} />)}
        {tab === 'games' && (following.isLoading ? <Loader /> : following.data?.games.length ? following.data.games.map((g) => (
          <PressableScale key={g.id} style={styles.row} onPress={() => router.push(`/game/${g.slug}`)}>
            <GameIcon game={g} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{g.name}</Text>
              <Text style={styles.sub}>{t('home.listings', { count: g.listingCount })}</Text>
            </View>
          </PressableScale>
        )) : <EmptyState icon="gamepad-variant-outline" title={t('common.empty')} />)}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  name: { color: colors.text, fontWeight: '800' },
  sub: { color: colors.textMuted, fontSize: 12 },
});
