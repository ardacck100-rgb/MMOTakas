import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { onlineManager } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { colors } from '@/theme';

export function OfflineBanner() {
  const { t } = useTranslation();
  const [online, setOnline] = useState(onlineManager.isOnline());
  useEffect(() => onlineManager.subscribe(setOnline), []);
  if (online) return null;
  return (
    <Animated.View entering={FadeInUp} exiting={FadeOutUp} style={styles.bar}>
      <Text style={styles.text}>📡 {t('common.offline')}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: 'rgba(255,196,0,0.15)', paddingVertical: 6, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: 'rgba(255,196,0,0.3)' },
  text: { color: colors.warning, fontSize: 12, textAlign: 'center', fontWeight: '600' },
});
