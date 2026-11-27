import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Checkbox, TextInput } from 'react-native-paper';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Field } from '@/components/Field';
import { GradientButton, NeonTitle } from '@/components/Common';
import { api, ApiError, errorMessage } from '@/api/client';
import { useAuth } from '@/store/auth';
import { useCaptcha } from '@/lib/useCaptcha';
import { colors } from '@/theme';
import type { Me } from '@/api/types';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const setSession = useAuth((s) => s.setSession);
  const { run, modal } = useCaptcha();
  const [form, setForm] = useState({ username: '', email: '', password: '', displayName: '' });
  const [terms, setTerms] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const pwOk = form.password.length >= 8 && /\d/.test(form.password) && /[a-zA-ZğüşıöçĞÜŞİÖÇ]/.test(form.password);
  const userOk = /^[a-zA-Z0-9_.]{3,20}$/.test(form.username);

  const submit = async () => {
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const r = await run((captchaToken) =>
        api<{ user: Me; accessToken: string; refreshToken: string }>('/auth/register', {
          method: 'POST',
          body: { ...form, displayName: form.displayName || undefined, acceptTerms: terms, captchaToken, website: '' },
        }),
      );
      await setSession(r.accessToken, r.refreshToken, r.user);
      qc.clear();
      router.replace('/settings?verify=email');
    } catch (e) {
      if (e instanceof ApiError && e.details?.fieldErrors) {
        const fe = e.details.fieldErrors as Record<string, string[]>;
        setErrors(Object.fromEntries(Object.entries(fe).map(([k, v]) => [k, Array.isArray(v) ? v[0]! : String(v)])));
      }
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Animated.View entering={FadeInDown.duration(450)} style={{ alignItems: 'center', gap: 6 }}>
            <NeonTitle>{t('auth.createAccount')}</NeonTitle>
            <Text style={styles.sub}>{t('auth.registerSub')}</Text>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(100).duration(450)}>
            <GlassCard padding={18} blur>
              <View style={{ gap: 6 }}>
                <Field label={t('auth.username')} value={form.username} onChangeText={(v) => setForm({ ...form, username: v.trim() })} autoCapitalize="none" left={<TextInput.Icon icon="at" />} error={errors.username || (!!form.username && !userOk && '3-20 karakter: harf, rakam, _ .')} />
                <Field label={t('auth.email')} value={form.email} onChangeText={(v) => setForm({ ...form, email: v.trim() })} autoCapitalize="none" keyboardType="email-address" autoComplete="email" left={<TextInput.Icon icon="email" />} error={errors.email} />
                <Field label={`${t('auth.displayName')} (${t('common.optional')})`} value={form.displayName} onChangeText={(v) => setForm({ ...form, displayName: v })} left={<TextInput.Icon icon="card-account-details" />} error={errors.displayName} />
                <Field
                  label={t('auth.password')}
                  value={form.password}
                  onChangeText={(v) => setForm({ ...form, password: v })}
                  secureTextEntry={!show}
                  autoComplete="new-password"
                  left={<TextInput.Icon icon="lock" />}
                  right={<TextInput.Icon icon={show ? 'eye-off' : 'eye'} onPress={() => setShow(!show)} />}
                  error={errors.password}
                  hint={t('auth.passwordHint')}
                />
                <View style={styles.pwBar}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={[styles.pwSeg, { backgroundColor: form.password.length > i * 4 + 3 ? (pwOk ? colors.success : colors.warning) : 'rgba(255,255,255,0.1)' }]} />
                  ))}
                </View>
                <View style={styles.terms}>
                  <Checkbox.Android status={terms ? 'checked' : 'unchecked'} onPress={() => setTerms(!terms)} color={colors.primary} />
                  <Text style={styles.termsText} onPress={() => setTerms(!terms)}>{t('auth.acceptTerms')}</Text>
                </View>
                {!!error && <Text style={styles.error}>{error}</Text>}
                <GradientButton title={t('auth.register')} icon="account-plus" onPress={submit} loading={busy} disabled={!userOk || !form.email || !pwOk || !terms} />
              </View>
            </GlassCard>
          </Animated.View>
          <Text style={styles.footer}>
            {t('auth.haveAccount')} <Text style={styles.link} onPress={() => router.replace('/auth/login')}>{t('common.login')}</Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
      {modal}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingTop: 30, gap: 20, flexGrow: 1, justifyContent: 'center' },
  sub: { color: colors.textMuted, textAlign: 'center' },
  pwBar: { flexDirection: 'row', gap: 6, marginTop: 2 },
  pwSeg: { flex: 1, height: 4, borderRadius: 2 },
  terms: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  termsText: { color: colors.textMuted, flex: 1, fontSize: 13 },
  error: { color: colors.danger, fontWeight: '600' },
  link: { color: colors.primaryLight, fontWeight: '700' },
  footer: { color: colors.textMuted, textAlign: 'center' },
});
