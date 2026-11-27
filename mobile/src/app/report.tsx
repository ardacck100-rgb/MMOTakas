import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { Field } from '@/components/Field';
import { Chip, GradientButton } from '@/components/Common';
import { api, errorMessage, upload } from '@/api/client';
import { colors } from '@/theme';

const TYPES = ['SCAM', 'FAKE_LISTING', 'SPAM', 'ABUSE', 'OTHER'] as const;

export default function ReportScreen() {
  const { t } = useTranslation();
  const { userId, listingId, tradeId, messageId } = useLocalSearchParams<{ userId?: string; listingId?: string; tradeId?: string; messageId?: string }>();
  const [type, setType] = useState<(typeof TYPES)[number]>(listingId ? 'FAKE_LISTING' : 'SCAM');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const addEvidence = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    try {
      const a = r.assets[0]!;
      const up = await upload('evidence', { uri: a.uri, name: a.fileName ?? undefined, mimeType: a.mimeType ?? undefined });
      setEvidence((e) => [...e, up.url]);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      await api('/reports', { method: 'POST', body: { type, reason, targetUserId: userId, listingId, tradeId, messageId, evidence } });
      Alert.alert('✓', t('report.sent'));
      router.back();
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>{t('report.type')}</Text>
        <View style={styles.wrap}>
          {TYPES.map((ty) => <Chip key={ty} label={t(`report.types.${ty}`)} selected={type === ty} color={ty === 'SCAM' ? colors.danger : undefined} onPress={() => setType(ty)} />)}
        </View>
        <Field label={t('report.reason')} value={reason} onChangeText={setReason} multiline maxLength={2000} style={{ minHeight: 120, backgroundColor: 'rgba(0,0,0,0.25)' }} />
        <View style={styles.wrap}>
          {evidence.map((u) => <Image key={u} source={{ uri: u }} style={styles.thumb} />)}
          {evidence.length < 10 && <Chip label={t('report.evidence')} icon="image-plus" onPress={addEvidence} />}
        </View>
        <GradientButton title={t('common.send')} icon="flag" onPress={submit} loading={busy} disabled={reason.trim().length < 10} colorsOverride={['#FF5370', '#C51162']} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textMuted, fontWeight: '700', fontSize: 12, textTransform: 'uppercase' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: 10 },
});
