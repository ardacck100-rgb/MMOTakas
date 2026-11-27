import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { Listing } from '@/api/types';
import { colors, radius, rarityColors } from '@/theme';
import { money, timeAgo } from '@/lib/format';
import { PressableScale } from './PressableScale';
import { TrustMeter, VerifiedTick } from './Trust';

const TYPE_COLORS = { SELL: colors.success, BUY: colors.accent, TRADE: colors.warning } as const;

export const TypePill = ({ type }: { type: Listing['type'] }) => {
  const { t } = useTranslation();
  const c = TYPE_COLORS[type];
  return (
    <View style={[styles.pill, { backgroundColor: `${c}26`, borderColor: `${c}66` }]}>
      <Text style={[styles.pillText, { color: c }]}>{t(`listing.type.${type}`)}</Text>
    </View>
  );
};

function Thumb({ listing, height }: { listing: Listing; height: number }) {
  const m = listing.media[0];
  if (m && m.type === 'IMAGE') {
    return (
      <Image
        source={{ uri: m.thumbUrl ?? m.url }}
        style={{ width: '100%', height }}
        contentFit="cover"
        transition={200}
        cachePolicy="memory-disk"
        recyclingKey={listing.id}
      />
    );
  }
  // Görsel yoksa oyun rengiyle zarif bir yer tutucu
  return (
    <LinearGradient colors={[`${listing.game.color}AA`, `${listing.game.color}22`]} style={[styles.placeholder, { height }]}>
      <MaterialCommunityIcons name={(listing.category?.icon as never) ?? 'sword-cross'} size={36} color="rgba(255,255,255,0.85)" />
      <Text style={styles.placeholderText} numberOfLines={1}>
        {listing.game.shortName ?? listing.game.name}
      </Text>
    </LinearGradient>
  );
}

/** Izgara görünümü için ilan kartı */
export const ListingCard = memo(function ListingCard({ listing, width }: { listing: Listing; width?: number }) {
  const { t } = useTranslation();
  const rarity = listing.item?.rarity;
  return (
    <PressableScale style={[styles.card, width ? { width } : { flex: 1 }]} onPress={() => router.push(`/listing/${listing.id}`)}>
      <View>
        <Thumb listing={listing} height={118} />
        <View style={styles.topRow}>
          <TypePill type={listing.type} />
          {listing.isFavorited && <MaterialCommunityIcons name="heart" size={18} color={colors.danger} />}
        </View>
        {!!listing.upgradeLevel && (
          <View style={styles.upgrade}>
            <Text style={styles.upgradeText}>+{listing.upgradeLevel}</Text>
          </View>
        )}
      </View>
      <View style={styles.body}>
        <Text style={styles.game} numberOfLines={1}>
          <Text style={{ color: listing.game.color }}>● </Text>
          {listing.game.shortName ?? listing.game.name}
          {listing.server ? ` · ${listing.server.name}` : ''}
        </Text>
        <Text style={[styles.title, rarity ? { color: rarityColors[rarity] } : null]} numberOfLines={2}>
          {listing.title}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price} numberOfLines={1}>
            {listing.price !== null ? money(listing.price, listing.currency) : listing.acceptsTrade ? '⇄ ' + t('listing.type.TRADE') : '—'}
          </Text>
          {listing.acceptsTrade && listing.price !== null && <MaterialCommunityIcons name="swap-horizontal" size={14} color={colors.warning} />}
        </View>
        <View style={styles.sellerRow}>
          <Text style={styles.seller} numberOfLines={1}>
            @{listing.seller.username}
          </Text>
          {listing.seller.isVerified && <VerifiedTick size={12} />}
          <View style={{ flex: 1 }} />
          <TrustMeter score={listing.seller.trustScore} compact />
        </View>
        <Text style={styles.time}>{timeAgo(listing.bumpedAt)}</Text>
      </View>
    </PressableScale>
  );
});

/** Yatay liste satırı */
export const ListingRow = memo(function ListingRow({ listing, right }: { listing: Listing; right?: React.ReactNode }) {
  return (
    <PressableScale style={styles.row} onPress={() => router.push(`/listing/${listing.id}`)}>
      <View style={styles.rowThumb}>
        <Thumb listing={listing} height={72} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.title} numberOfLines={1}>
          {listing.upgradeLevel && !listing.title.includes(`+${listing.upgradeLevel}`) ? `+${listing.upgradeLevel} ` : ''}
          {listing.title}
        </Text>
        <Text style={styles.game} numberOfLines={1}>
          {listing.game.name}
          {listing.server ? ` · ${listing.server.name}` : ''}
        </Text>
        <View style={[styles.sellerRow, { gap: 8 }]}>
          <TypePill type={listing.type} />
          <Text style={styles.price}>{money(listing.price, listing.currency)}</Text>
        </View>
      </View>
      {right}
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: 'rgba(22,26,51,0.8)',
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  placeholderText: { color: 'rgba(255,255,255,0.9)', fontWeight: '800', fontSize: 12, letterSpacing: 1 },
  topRow: { position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  upgrade: { position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderColor: colors.gold },
  upgradeText: { color: colors.gold, fontWeight: '900', fontSize: 12 },
  body: { padding: 10, gap: 4 },
  game: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  title: { color: colors.text, fontSize: 14, fontWeight: '700', lineHeight: 18 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  price: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seller: { color: colors.textMuted, fontSize: 11, maxWidth: 90 },
  time: { color: colors.textDim, fontSize: 10 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  pillText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 10, borderRadius: radius.md, backgroundColor: 'rgba(22,26,51,0.7)', borderWidth: 1, borderColor: colors.glassBorder },
  rowThumb: { width: 72, height: 72, borderRadius: 10, overflow: 'hidden' },
});
