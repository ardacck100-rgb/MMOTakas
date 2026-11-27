import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { Game } from '@/api/types';
import { colors, radius } from '@/theme';
import { PressableScale } from './PressableScale';

export function GameIcon({ game, size = 40 }: { game: Pick<Game, 'name' | 'shortName' | 'iconUrl' | 'color'>; size?: number }) {
  if (game.iconUrl) return <Image source={{ uri: game.iconUrl }} style={{ width: size, height: size, borderRadius: size * 0.28 }} cachePolicy="memory-disk" />;
  return (
    <LinearGradient colors={[game.color, `${game.color}55`]} style={{ width: size, height: size, borderRadius: size * 0.28, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '900', fontSize: size * 0.32 }}>{(game.shortName ?? game.name).slice(0, 3)}</Text>
    </LinearGradient>
  );
}

/** Ana sayfadaki popüler oyun kartı */
export function GameTile({ game }: { game: Game }) {
  const { t } = useTranslation();
  return (
    <PressableScale style={styles.tile} onPress={() => router.push(`/game/${game.slug}`)}>
      <LinearGradient colors={[`${game.color}55`, 'rgba(22,26,51,0.9)']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={StyleSheet.absoluteFill} />
      {game.coverUrl && <Image source={{ uri: game.coverUrl }} style={[StyleSheet.absoluteFill, { opacity: 0.35 }]} contentFit="cover" />}
      <GameIcon game={game} size={42} />
      <View style={{ marginTop: 10 }}>
        <Text style={styles.name} numberOfLines={1}>
          {game.name}
        </Text>
        <Text style={styles.sub}>{t('home.listings', { count: game.listingCount })}</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tile: { width: 132, height: 124, borderRadius: radius.lg, padding: 12, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder, justifyContent: 'space-between' },
  name: { color: colors.text, fontWeight: '800', fontSize: 14 },
  sub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
});
