import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '@/theme';

export function Avatar({ name, url, size = 40, online }: { name: string; url?: string | null; size?: number; online?: boolean }) {
  return (
    <View style={{ width: size, height: size }}>
      {url ? (
        <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} cachePolicy="memory-disk" transition={150} />
      ) : (
        <LinearGradient colors={gradients.neon} style={[styles.fallback, { width: size, height: size, borderRadius: size / 2 }]}>
          <Text style={[styles.letter, { fontSize: size * 0.42 }]}>{name.slice(0, 1).toUpperCase()}</Text>
        </LinearGradient>
      )}
      {online !== undefined && (
        <View
          style={[
            styles.dot,
            { width: size * 0.28, height: size * 0.28, borderRadius: size, backgroundColor: online ? colors.success : colors.textDim },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center' },
  letter: { color: '#fff', fontWeight: '800' },
  dot: { position: 'absolute', right: 0, bottom: 0, borderWidth: 2, borderColor: colors.bg },
});
