import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import Constants from 'expo-constants';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { List } from 'react-native-paper';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Field } from '@/components/Field';
import { Avatar } from '@/components/Avatar';
import { Chip, GradientButton } from '@/components/Common';
import { PressableScale } from '@/components/PressableScale';
import { keys, useMe } from '@/api/hooks';
import { api, errorMessage, upload } from '@/api/client';
import { useAuth } from '@/store/auth';
import { unregisterPush } from '@/lib/notifications';
import { disconnectSocket } from '@/lib/socket';
import i18n, { LANGUAGES } from '@/i18n';
import { colors } from '@/theme';

type Section = null | 'profile' | 'email' | 'phone' | 'password';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { verify } = useLocalSearchParams<{ verify?: string }>();
  const me = useMe().data;
  const { refreshToken, clear } = useAuth();
  const [open, setOpen] = useState<Section>(verify === 'email' ? 'email' : null);
  const [profile, setProfile] = useState({ displayName: '', bio: '' });
  const [phone, setPhone] = useState('+90');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (me) setProfile({ displayName: me.displayName, bio: me.bio ?? '' });
  }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: keys.me });
      if (ok) Alert.alert('✓', ok);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const changeAvatar = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (r.canceled) return;
    const a = r.assets[0]!;
    await run(async () => {
      const up = await upload('avatar', { uri: a.uri, name: a.fileName ?? undefined, mimeType: a.mimeType ?? undefined });
      await api('/users/me', { method: 'PATCH', body: { avatarUrl: up.url } });
    });
  };

  const logout = async (all = false) => {
    await unregisterPush();
    if (all) await api('/auth/logout-all', { method: 'POST' }).catch(() => undefined);
    else await api('/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => undefined);
    disconnectSocket();
    await clear();
    qc.clear();
    router.replace('/');
  };

  const sectionHeader = (key: Exclude<Section, null>, icon: string, title: string, right?: React.ReactNode) => (
    <PressableScale style={styles.item} onPress={() => { setOpen(open === key ? null : key); setCode(''); setSentTo(''); }} scaleTo={0.98}>
      <MaterialCommunityIcons name={icon as never} size={22} color={colors.primaryLight} />
      <Text style={styles.itemText}>{title}</Text>
      {right}
      <MaterialCommunityIcons name={open === key ? 'chevron-up' : 'chevron-down'} size={22} color={colors.textMuted} />
    </PressableScale>
  );

  if (!me) return <Screen edges={[]}><View /></Screen>;

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <GlassCard>
          <View style={styles.row}>
            <PressableScale onPress={changeAvatar}>
              <Avatar name={me.displayName} url={me.avatarUrl} size={64} />
              <View style={styles.camera}><MaterialCommunityIcons name="camera" size={14} color="#fff" /></View>
            </PressableScale>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{me.displayName}</Text>
              <Text style={styles.sub}>{me.email}</Text>
            </View>
          </View>
        </GlassCard>

        <Text style={styles.group}>{t('settings.account')}</Text>
        <GlassCard padding={4}>
          {sectionHeader('profile', 'account-edit', t('settings.editProfile'))}
          {open === 'profile' && (
            <View style={styles.panel}>
              <Field label={t('auth.displayName')} value={profile.displayName} onChangeText={(v) => setProfile({ ...profile, displayName: v })} maxLength={40} />
              <Field label={t('settings.bio')} value={profile.bio} onChangeText={(v) => setProfile({ ...profile, bio: v })} multiline maxLength={500} />
              <GradientButton title={t('common.save')} loading={busy} onPress={() => run(() => api('/users/me', { method: 'PATCH', body: profile }), t('common.done'))} />
            </View>
          )}
        </GlassCard>

        <Text style={styles.group}>{t('settings.security')}</Text>
        <GlassCard padding={4}>
          {sectionHeader('email', 'email-check', t('settings.verifyEmail'), me.emailVerified ? <Text style={styles.ok}>{t('settings.verified')}</Text> : <Text style={styles.warn}>!</Text>)}
          {open === 'email' && !me.emailVerified && (
            <View style={styles.panel}>
              {sentTo ? <Text style={styles.sub}>{t('settings.codeSent', { to: sentTo })}</Text> : null}
              <GradientButton title={t('auth.sendCode')} icon="email-fast" loading={busy && !sentTo} onPress={() => run(async () => setSentTo((await api<{ sentTo: string }>('/auth/email/send', { method: 'POST' })).sentTo))} colorsOverride={['#2A2F55', '#1E2342']} />
              <Field label={t('auth.code')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" />
              <GradientButton title={t('common.confirm')} disabled={code.length !== 6} loading={busy && !!sentTo} onPress={() => run(() => api('/auth/email/verify', { method: 'POST', body: { code } }), t('settings.verified'))} />
            </View>
          )}
          {sectionHeader('phone', 'cellphone-check', t('settings.verifyPhone'), me.phoneVerified ? <Text style={styles.ok}>{t('settings.verified')}</Text> : <Text style={styles.warn}>!</Text>)}
          {open === 'phone' && (
            <View style={styles.panel}>
              <Field label={t('settings.phone')} value={phone} onChangeText={(v) => setPhone(v.replace(/[^\d+]/g, ''))} keyboardType="phone-pad" />
              <GradientButton title={t('auth.sendCode')} icon="message-processing" onPress={() => run(async () => setSentTo((await api<{ sentTo: string }>('/auth/phone/send', { method: 'POST', body: { phone } })).sentTo))} colorsOverride={['#2A2F55', '#1E2342']} />
              {!!sentTo && (
                <>
                  <Text style={styles.sub}>{t('settings.codeSent', { to: sentTo })}</Text>
                  <Field label={t('auth.code')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" />
                  <GradientButton title={t('common.confirm')} disabled={code.length !== 6} loading={busy} onPress={() => run(() => api('/auth/phone/verify', { method: 'POST', body: { code } }), t('settings.verified'))} />
                </>
              )}
            </View>
          )}
          {sectionHeader('password', 'lock-reset', t('settings.changePassword'))}
          {open === 'password' && (
            <View style={styles.panel}>
              <Field label={t('settings.currentPassword')} value={pw.currentPassword} onChangeText={(v) => setPw({ ...pw, currentPassword: v })} secureTextEntry />
              <Field label={t('auth.newPassword')} value={pw.newPassword} onChangeText={(v) => setPw({ ...pw, newPassword: v })} secureTextEntry hint={t('auth.passwordHint')} />
              <GradientButton
                title={t('common.save')}
                loading={busy}
                disabled={!pw.currentPassword || pw.newPassword.length < 8}
                onPress={() =>
                  run(async () => {
                    await api('/auth/password/change', { method: 'POST', body: pw });
                    Alert.alert('✓', t('settings.passwordChanged'));
                    await logout();
                  })
                }
              />
            </View>
          )}
        </GlassCard>

        <Text style={styles.group}>{t('settings.language')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {LANGUAGES.map((l) => (
            <Chip
              key={l.code}
              label={l.label}
              selected={i18n.language === l.code}
              onPress={() => {
                void i18n.changeLanguage(l.code);
                void api('/users/me', { method: 'PATCH', body: { locale: l.code } }).catch(() => undefined);
              }}
            />
          ))}
        </View>

        <GlassCard padding={4}>
          <List.Item title={t('settings.logout')} titleStyle={{ color: colors.danger, fontWeight: '700' }} left={(p) => <List.Icon {...p} icon="logout" color={colors.danger} />} onPress={() => logout()} />
          <List.Item title={t('settings.logoutAll')} titleStyle={{ color: colors.textMuted }} left={(p) => <List.Icon {...p} icon="devices" color={colors.textMuted} />} onPress={() => logout(true)} />
        </GlassCard>
        <Text style={[styles.sub, { textAlign: 'center' }]}>{t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { color: colors.text, fontWeight: '900', fontSize: 18 },
  sub: { color: colors.textMuted, fontSize: 13 },
  camera: { position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
  group: { color: colors.textMuted, fontWeight: '800', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  itemText: { color: colors.text, fontWeight: '700', flex: 1 },
  ok: { color: colors.success, fontWeight: '700', fontSize: 12 },
  warn: { color: colors.warning, fontWeight: '900', fontSize: 16, paddingHorizontal: 6 },
  panel: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
});
