import { type ReactNode, useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import { ActivityIndicator, Button } from 'react-native-paper';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { colors, gradients, radius } from '@/theme';
import { PressableScale } from './PressableScale';

export function SectionHeader({ title, action, onAction, icon }: { title: string; action?: string; onAction?: () => void; icon?: string }) {
  return (
    <View style={styles.section}>
      {icon && <MaterialCommunityIcons name={icon as never} size={18} color={colors.primaryLight} />}
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={{ flex: 1 }} />
      {action && (
        <Text style={styles.sectionAction} onPress={onAction} suppressHighlighting>
          {action} ›
        </Text>
      )}
    </View>
  );
}

export function EmptyState({ icon = 'treasure-chest', title, subtitle, action, onAction }: { icon?: string; title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name={icon as never} size={40} color={colors.primaryLight} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle && <Text style={styles.emptySub}>{subtitle}</Text>}
      {action && onAction && (
        <Button mode="contained-tonal" onPress={onAction} style={{ marginTop: 12 }}>
          {action}
        </Button>
      )}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return <EmptyState icon="alert-octagon-outline" title={t('common.error')} subtitle={message} action={onRetry ? t('common.retry') : undefined} onAction={onRetry} />;
}

export const Loader = () => (
  <View style={{ padding: 40, alignItems: 'center' }}>
    <ActivityIndicator color={colors.primaryLight} />
  </View>
);

/** Yükleme iskeleti (shimmer) — içerik gelene kadar düzenin oturmasını sağlar */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const o = useSharedValue(0.35);
  useEffect(() => {
    o.value = withRepeat(withTiming(0.8, { duration: 750 }), -1, true);
  }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.md }, style, a]} />;
}

export function GradientButton({
  title,
  onPress,
  icon,
  loading,
  disabled,
  style,
  colorsOverride,
  textStyle,
}: {
  title: string;
  onPress: () => void;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  colorsOverride?: readonly [string, string, ...string[]];
  textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <PressableScale onPress={onPress} disabled={disabled || loading} haptic style={[{ opacity: disabled ? 0.5 : 1 }, style]}>
      <LinearGradient colors={colorsOverride ?? gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gbtn}>
        {loading ? (
          <ActivityIndicator color="#fff" size={18} />
        ) : (
          <>
            {icon && <MaterialCommunityIcons name={icon as never} size={18} color="#fff" />}
            <Text style={[styles.gbtnText, textStyle]}>{title}</Text>
          </>
        )}
      </LinearGradient>
    </PressableScale>
  );
}

export function Chip({ label, selected, onPress, icon, color }: { label: string; selected?: boolean; onPress?: () => void; icon?: string; color?: string }) {
  const c = color ?? colors.primary;
  return (
    <PressableScale
      onPress={onPress}
      style={[styles.chip, selected ? { backgroundColor: `${c}33`, borderColor: c } : null]}
      scaleTo={0.94}
    >
      {icon && <MaterialCommunityIcons name={icon as never} size={14} color={selected ? '#fff' : colors.textMuted} />}
      <Text style={[styles.chipText, selected ? { color: '#fff' } : null]}>{label}</Text>
    </PressableScale>
  );
}

export function StatusPill({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.status, { backgroundColor: `${color}22`, borderColor: `${color}66` }]}>
      <Text style={[styles.statusText, { color }]}>{label}</Text>
    </View>
  );
}

export function KeyValue({ label, value, icon }: { label: string; value: ReactNode; icon?: string }) {
  return (
    <View style={styles.kv}>
      {icon && <MaterialCommunityIcons name={icon as never} size={16} color={colors.textMuted} />}
      <Text style={styles.kvLabel}>{label}</Text>
      <View style={{ flex: 1 }} />
      {typeof value === 'string' || typeof value === 'number' ? <Text style={styles.kvValue}>{value}</Text> : value}
    </View>
  );
}

export function NeonTitle({ children }: { children: string }) {
  return <Text style={styles.neon}>{children}</Text>;
}

const styles = StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, marginTop: 22, marginBottom: 10 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  sectionAction: { color: colors.primaryLight, fontWeight: '700', fontSize: 13 },
  empty: { alignItems: 'center', padding: 36, gap: 6 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(124,77,255,0.12)', marginBottom: 8 },
  emptyTitle: { color: colors.text, fontWeight: '700', fontSize: 16, textAlign: 'center' },
  emptySub: { color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
  gbtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 18, borderRadius: radius.md },
  gbtnText: { color: '#fff', fontWeight: '800', fontSize: 15, letterSpacing: 0.2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass },
  chipText: { color: colors.textMuted, fontWeight: '700', fontSize: 12 },
  status: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  statusText: { fontSize: 11, fontWeight: '800' },
  kv: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder },
  kvLabel: { color: colors.textMuted, fontSize: 13 },
  kvValue: { color: colors.text, fontWeight: '700', fontSize: 13 },
  neon: { color: colors.text, fontSize: 28, fontWeight: '900', letterSpacing: -0.5, textShadowColor: 'rgba(124,77,255,0.6)', textShadowRadius: 16 },
});
