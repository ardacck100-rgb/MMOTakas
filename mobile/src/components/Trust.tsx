import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@/theme';
import { trustColor } from '@/lib/format';
import type { BadgeT } from '@/api/types';

/** Güven puanı göstergesi (0-100) */
export function TrustMeter({ score, compact = false }: { score: number; compact?: boolean }) {
  const c = trustColor(score);
  if (compact) {
    return (
      <View style={[styles.pill, { borderColor: `${c}66`, backgroundColor: `${c}1A` }]}>
        <MaterialCommunityIcons name="shield-check" size={12} color={c} />
        <Text style={[styles.pillText, { color: c }]}>{score}</Text>
      </View>
    );
  }
  return (
    <View>
      <View style={styles.row}>
        <MaterialCommunityIcons name="shield-check" size={16} color={c} />
        <Text style={[styles.score, { color: c }]}>{score}</Text>
        <Text style={styles.max}>/100</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(4, score)}%`, backgroundColor: c }]} />
      </View>
    </View>
  );
}

export function LevelBadge({ level }: { level: number }) {
  return (
    <View style={styles.level}>
      <Text style={styles.levelText}>Lv {level}</Text>
    </View>
  );
}

export function VerifiedTick({ size = 14 }: { size?: number }) {
  return <MaterialCommunityIcons name="check-decagram" size={size} color="#448AFF" />;
}

export function Stars({ value, size = 14, count }: { value: number; size?: number; count?: number }) {
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((i) => (
        <MaterialCommunityIcons
          key={i}
          name={value >= i ? 'star' : value >= i - 0.5 ? 'star-half-full' : 'star-outline'}
          size={size}
          color={colors.gold}
        />
      ))}
      {count !== undefined && <Text style={[styles.max, { marginLeft: 4 }]}>({count})</Text>}
    </View>
  );
}

export function BadgeRow({ badges, max = 6 }: { badges: BadgeT[]; max?: number }) {
  return (
    <View style={[styles.row, { flexWrap: 'wrap', gap: 6 }]}>
      {badges.slice(0, max).map((b) => (
        <View key={b.code} style={[styles.badge, { borderColor: `${b.color}66`, backgroundColor: `${b.color}1F` }]}>
          <MaterialCommunityIcons name={b.icon as never} size={13} color={b.color} />
          <Text style={[styles.badgeText, { color: b.color }]}>{b.name}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  score: { fontWeight: '800', fontSize: 18 },
  max: { color: colors.textMuted, fontSize: 12 },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', marginTop: 6, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  pillText: { fontSize: 11, fontWeight: '800' },
  level: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: 'rgba(124,77,255,0.25)', borderWidth: 1, borderColor: 'rgba(179,136,255,0.5)' },
  levelText: { color: colors.primaryLight, fontSize: 10, fontWeight: '800' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
