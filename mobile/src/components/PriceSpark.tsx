import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme';
import { money } from '@/lib/format';

/** Hafif fiyat geçmişi grafiği (grafik kütüphanesi olmadan, düşük RAM) */
export function PriceSpark({ points, currency }: { points: { price: number; createdAt: string }[]; currency: string }) {
  if (points.length < 2) return null;
  const max = Math.max(...points.map((p) => p.price));
  const min = Math.min(...points.map((p) => p.price));
  const last = points[points.length - 1]!.price;
  const first = points[0]!.price;
  const diff = ((last - first) / first) * 100;
  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.range}>{money(min, currency)} – {money(max, currency)}</Text>
        <Text style={[styles.diff, { color: diff <= 0 ? colors.success : colors.danger }]}>{diff <= 0 ? '▼' : '▲'} {Math.abs(diff).toFixed(1)}%</Text>
      </View>
      <View style={styles.bars}>
        {points.slice(-24).map((p, i, arr) => (
          <View key={i} style={[styles.bar, { height: 8 + ((p.price - min) / (max - min || 1)) * 52, backgroundColor: i === arr.length - 1 ? colors.accent : 'rgba(124,77,255,0.55)' }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  range: { color: colors.textMuted, fontSize: 12 },
  diff: { fontWeight: '800', fontSize: 12 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 60 },
  bar: { flex: 1, borderRadius: 4 },
});
