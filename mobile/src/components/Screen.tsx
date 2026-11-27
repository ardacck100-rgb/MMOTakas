import { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, gradients } from '@/theme';
import { OfflineBanner } from './OfflineBanner';

/** Tüm ekranların ortak zemini: koyu gradyan + neon ışıltı + güvenli alan */
export function Screen({ children, edges = ['top'], style }: { children: ReactNode; edges?: Edge[]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={styles.root}>
      <LinearGradient colors={gradients.screen} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <View style={[styles.glow, { backgroundColor: colors.primary, top: -120, left: -80 }]} />
      <View style={[styles.glow, { backgroundColor: colors.accent, top: 40, right: -140, opacity: 0.08 }]} />
      <SafeAreaView edges={edges} style={[styles.safe, style]}>
        <OfflineBanner />
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  safe: { flex: 1 },
  glow: { position: 'absolute', width: 320, height: 320, borderRadius: 160, opacity: 0.16 },
});
