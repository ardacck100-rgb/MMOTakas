import { type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { colors, gradients, radius } from '@/theme';

/**
 * Glassmorphism kart. Varsayılan olarak yarı saydam gradyan + ince kenarlık kullanır (ucuz, düşük RAM).
 * `blur` verilirse gerçek arka plan bulanıklaştırma uygulanır (başlık / tab bar gibi az sayıda yüzey için).
 */
export function GlassCard({
  children,
  style,
  blur = false,
  intensity = 30,
  padding = 16,
  glow,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  blur?: boolean;
  intensity?: number;
  padding?: number;
  glow?: string;
}) {
  const content = <View style={{ padding }}>{children}</View>;
  return (
    <View style={[styles.wrap, glow ? { shadowColor: glow, shadowOpacity: 0.45, shadowRadius: 18, elevation: 6 } : null, style]}>
      {blur && Platform.OS !== 'web' ? (
        <BlurView intensity={intensity} tint="dark" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
      ) : null}
      <LinearGradient colors={gradients.card} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
    overflow: 'hidden',
    backgroundColor: 'rgba(22,26,51,0.55)',
  },
});
