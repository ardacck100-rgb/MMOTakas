import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { TextInput } from 'react-native-paper';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Field } from '@/components/Field';
import { GradientButton, NeonTitle } from '@/components/Common';
import { api, errorMessage } from '@/api/client';
import { useAuth } from '@/store/auth';
import { useCaptcha } from '@/lib/useCaptcha';
import { colors } from '@/theme';
import type { Me } from '@/api/types';

export default function LoginScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const setSession = useAuth((s) => s.setSession);
  const { run, modal } = useCaptcha();
  const [form, setForm] = useState({ login: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await run((captchaToken) => api<{ user: Me; accessToken: string; refreshToken: string }>('/auth/login', { method: 'POST', body: { ...form, captchaToken } }));
      await setSession(r.accessToken, r.refreshToken, r.user);
      qc.clear();
      router.canGoBack() ? router.back() : router.replace('/');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Animated.View entering={FadeInDown.duration(500)} style={styles.hero}>
            <Text style={styles.logo}>⚔️</Text>
            <NeonTitle>MMOTakas</NeonTitle>
            <Text style={styles.title}>{t('auth.welcome')}</Text>
            <Text style={styles.sub}>{t('auth.welcomeSub')}</Text>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(120).duration(500)}>
            <GlassCard padding={18} blur>
              <View style={{ gap: 12 }}>
                <Field label={t('auth.loginField')} value={form.login} onChangeText={(v) => setForm({ ...form, login: v })} autoCapitalize="none" autoComplete="username" left={<TextInput.Icon icon="account" />} />
                <Field
                  label={t('auth.password')}
                  value={form.password}
                  onChangeText={(v) => setForm({ ...form, password: v })}
                  secureTextEntry={!show}
                  autoComplete="password"
                  left={<TextInput.Icon icon="lock" />}
                  right={<TextInput.Icon icon={show ? 'eye-off' : 'eye'} onPress={() => setShow(!show)} />}
                  onSubmitEditing={submit}
                />
                {!!error && <Text style={styles.error}>{error}</Text>}
                <GradientButton title={t('common.login')} icon="login" onPress={submit} loading={busy} disabled={!form.login || !form.password} />
                <Text style={styles.link} onPress={() => router.push('/auth/forgot')}>{t('auth.forgot')}</Text>
              </View>
            </GlassCard>
          </Animated.View>
          <Text style={styles.footer}>
            {t('auth.noAccount')} <Text style={styles.link} onPress={() => router.replace('/auth/register')}>{t('auth.register')}</Text>
          </Text>
          <Text style={[styles.footer, { marginTop: 8 }]} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
            {t('auth.guest')} →
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
      {modal}
    </Screen>
  );
}

export const authStyles = StyleSheet.create({
  container: { padding: 20, paddingTop: 40, gap: 20, flexGrow: 1, justifyContent: 'center' },
});

const styles = StyleSheet.create({
  ...authStyles,
  hero: { alignItems: 'center', gap: 6 },
  logo: { fontSize: 54 },
  title: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 12 },
  sub: { color: colors.textMuted, textAlign: 'center' },
  error: { color: colors.danger, fontWeight: '600' },
  link: { color: colors.primaryLight, fontWeight: '700', textAlign: 'center' },
  footer: { color: colors.textMuted, textAlign: 'center' },
});
