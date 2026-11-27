import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { OfferItem } from '@/api/types';
import { colors } from '@/theme';
import { compact, money } from '@/lib/format';

/** Teklif kalemlerini (vereceklerim / istediklerim) iki sütunlu olarak gösterir */
export function OfferLines({ items, giveLabel, wantLabel, currency = 'TRY' }: { items: OfferItem[]; giveLabel: string; wantLabel: string; currency?: string }) {
  const give = items.filter((i) => i.side === 'GIVE');
  const want = items.filter((i) => i.side === 'WANT');
  const Col = ({ list, label, color, icon }: { list: OfferItem[]; label: string; color: string; icon: string }) => (
    <View style={[styles.col, { borderColor: `${color}55` }]}>
      <View style={styles.head}>
        <MaterialCommunityIcons name={icon as never} size={16} color={color} />
        <Text style={[styles.label, { color }]}>{label}</Text>
      </View>
      {list.length === 0 && <Text style={styles.none}>—</Text>}
      {list.map((i) => (
        <View key={i.id} style={styles.line}>
          {i.listing?.media[0]?.thumbUrl ? <Image source={{ uri: i.listing.media[0].thumbUrl }} style={styles.thumb} /> : <MaterialCommunityIcons name="cube-outline" size={20} color={colors.textMuted} />}
          <View style={{ flex: 1 }}>
            <Text style={styles.desc} numberOfLines={2} onPress={i.listingId ? () => router.push(`/listing/${i.listingId}`) : undefined}>
              {i.quantity > 1 ? `${compact(i.quantity)}× ` : ''}{i.description}
            </Text>
            {i.amount != null && <Text style={styles.amount}>{money(i.amount, currency)}</Text>}
          </View>
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.wrap}>
      <Col list={give} label={giveLabel} color={colors.success} icon="arrow-up-circle" />
      <MaterialCommunityIcons name="swap-horizontal-bold" size={22} color={colors.gold} style={{ alignSelf: 'center' }} />
      <Col list={want} label={wantLabel} color={colors.accent} icon="arrow-down-circle" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 6 },
  col: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 10, gap: 8, backgroundColor: 'rgba(0,0,0,0.2)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontWeight: '800', fontSize: 11, textTransform: 'uppercase' },
  none: { color: colors.textDim },
  line: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  thumb: { width: 28, height: 28, borderRadius: 6 },
  desc: { color: colors.text, fontSize: 13, fontWeight: '600' },
  amount: { color: colors.gold, fontSize: 12, fontWeight: '800' },
});
