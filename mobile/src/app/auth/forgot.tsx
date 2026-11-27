import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Field } from '@/components/Field';
import { GradientButton } from '@/components/Common';
import { api, errorMessage } from '@/api/client';
import { colors } from '@/theme';

export default function ForgotScreen() {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState({ email: '', code: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const send = async () => {
    setBusy(true);
    setMsg('');
    try {
      await api('/auth/password/forgot', { method: 'POST', body: { email: form.email } });
      setStep(2);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    setBusy(true);
    setMsg('');
    try {
      await api('/auth/password/reset', { method: 'POST', body: form });
      setMsg(t('auth.resetDone'));
      setTimeout(() => router.replace('/auth/login'), 1200);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.sub}>{t('auth.resetSub')}</Text>
        <GlassCard>
          <View style={{ gap: 10 }}>
            <Field label={t('auth.email')} value={form.email} onChangeText={(v) => setForm({ ...form, email: v.trim() })} autoCapitalize="none" keyboardType="email-address" disabled={step === 2} />
            {step === 2 && (
              <>
                <Field label={t('auth.code')} value={form.code} onChangeText={(v) => setForm({ ...form, code: v.replace(/\D/g, '').slice(0, 6) })} keyboardType="number-pad" />
                <Field label={t('auth.newPassword')} value={form.password} onChangeText={(v) => setForm({ ...form, password: v })} secureTextEntry hint={t('auth.passwordHint')} />
              </>
            )}
            {!!msg && <Text style={{ color: colors.warning }}>{msg}</Text>}
            {step === 1 ? (
              <GradientButton title={t('auth.sendCode')} icon="email-fast" onPress={send} loading={busy} disabled={!form.email.includes('@')} />
            ) : (
              <GradientButton title={t('common.confirm')} icon="lock-reset" onPress={reset} loading={busy} disabled={form.code.length !== 6 || form.password.length < 8} />
            )}
          </View>
        </GlassCard>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({ sub: { color: colors.textMuted, fontSize: 15 } });
