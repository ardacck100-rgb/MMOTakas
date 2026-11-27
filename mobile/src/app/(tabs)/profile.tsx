import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/Common';
import { LevelBadge, TrustMeter, VerifiedTick } from '@/components/Trust';
import { PressableScale } from '@/components/PressableScale';
import { useMe, useMyStats, useNotifications } from '@/api/hooks';
import { useIsAuthed } from '@/store/auth';
import { colors, gradients } from '@/theme';
import { TAB_BAR_SPACE } from '@/lib/layout';

export default function ProfileTab() {
  const { t } = useTranslation();
  const authed = useIsAuthed();
  const me = useMe();
  const stats = useMyStats();
  const { unreadCount } = useNotifications();

  if (!authed) {
    return (
      <Screen>
        <EmptyState icon="account-circle-outline" title={t('common.loginRequired')} subtitle={t('auth.welcomeSub')} action={t('common.login')} onAction={() => router.push('/auth/login')} />
      </Screen>
    );
  }
  const u = me.data;
  const s = stats.data;
  const progress = s ? Math.min(1, (s.xp - s.currentLevelXp) / Math.max(1, s.nextLevelXp - s.currentLevelXp)) : 0;

  const menu = [
    { icon: 'package-variant-closed', label: t('profile.myListings'), to: '/my-listings', badge: s?.activeListings },
    { icon: 'handshake-outline', label: t('profile.myOffers'), to: '/offers', badge: s?.pendingIncoming, hot: true },
    { icon: 'progress-check', label: t('profile.myTrades'), to: '/trades', badge: s?.activeTrades, hot: true },
    { icon: 'heart-outline', label: t('profile.favorites'), to: '/favorites' },
    { icon: 'bell-outline', label: t('profile.notifications'), to: '/notifications', badge: unreadCount, hot: true },
    { icon: 'cog-outline', label: t('profile.settings'), to: '/settings' },
  ];

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: TAB_BAR_SPACE }} refreshControl={<RefreshControl refreshing={me.isRefetching} onRefresh={() => { void me.refetch(); void stats.refetch(); }} tintColor={colors.primaryLight} />}>
        <GlassCard padding={0} glow={colors.primary}>
          <LinearGradient colors={['rgba(124,77,255,0.45)', 'rgba(0,229,255,0.08)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 18 }}>
            <View style={styles.row}>
              <Avatar name={u?.displayName ?? '?'} url={u?.avatarUrl} size={72} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.row}>
                  <Text style={styles.name} numberOfLines={1}>{u?.displayName}</Text>
                  {u?.isVerified && <VerifiedTick size={18} />}
                </View>
                <Text style={styles.handle}>@{u?.username}</Text>
                <View style={styles.row}>
                  <LevelBadge level={s?.level ?? u?.level ?? 1} />
                  {u?.emailVerified && <MaterialCommunityIcons name="email-check" size={16} color={colors.success} />}
                  {u?.phoneVerified && <MaterialCommunityIcons name="cellphone-check" size={16} color={colors.success} />}
                </View>
              </View>
              <PressableScale onPress={() => u && router.push(`/user/${u.username}`)} style={styles.viewBtn}>
                <MaterialCommunityIcons name="eye" size={18} color="#fff" />
              </PressableScale>
            </View>
            {/* XP çubuğu */}
            <View style={{ marginTop: 16 }}>
              <View style={styles.xpTrack}>
                <LinearGradient colors={gradients.neon} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.xpFill, { width: `${Math.max(3, progress * 100)}%` }]} />
              </View>
              <Text style={styles.xpText}>{s ? `${s.xp} XP · ${t('profile.xpToNext', { xp: s.nextLevelXp - s.xp })}` : ' '}</Text>
            </View>
          </LinearGradient>
        </GlassCard>

        <View style={styles.statsRow}>
          <GlassCard style={{ flex: 1 }} padding={12}>
            <Text style={styles.statLabel}>{t('profile.trust')}</Text>
            <TrustMeter score={s?.trustScore ?? u?.trustScore ?? 0} />
          </GlassCard>
          <GlassCard style={{ flex: 1 }} padding={12}>
            <Text style={styles.statLabel}>{t('profile.rating')}</Text>
            <Text style={styles.statValue}>⭐ {(u?.ratingAvg ?? 0).toFixed(1)}</Text>
            <Text style={styles.statSub}>{u?.ratingCount ?? 0} · {u?.completedTrades ?? 0} {t('profile.trades').toLowerCase()}</Text>
          </GlassCard>
        </View>

        {(!u?.emailVerified || !u?.phoneVerified) && (
          <PressableScale onPress={() => router.push('/settings')}>
            <View style={styles.verifyCta}>
              <MaterialCommunityIcons name="shield-plus" size={22} color={colors.warning} />
              <Text style={styles.verifyText}>{!u?.emailVerified ? t('settings.verifyEmail') : t('settings.verifyPhone')} → +{!u?.emailVerified ? 10 : 15} {t('profile.trust').toLowerCase()}</Text>
            </View>
          </PressableScale>
        )}

        <GlassCard padding={4}>
          {menu.map((m, i) => (
            <PressableScale key={m.to} style={[styles.menuItem, i < menu.length - 1 && styles.menuBorder]} onPress={() => router.push(m.to as never)} scaleTo={0.98}>
              <View style={styles.menuIcon}><MaterialCommunityIcons name={m.icon as never} size={20} color={colors.primaryLight} /></View>
              <Text style={styles.menuLabel}>{m.label}</Text>
              {!!m.badge && <View style={[styles.badge, m.hot && { backgroundColor: colors.danger }]}><Text style={styles.badgeText}>{m.badge}</Text></View>}
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textDim} />
            </PressableScale>
          ))}
        </GlassCard>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: colors.text, fontWeight: '900', fontSize: 21, flexShrink: 1 },
  handle: { color: colors.textMuted },
  viewBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  xpTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.35)', overflow: 'hidden' },
  xpFill: { height: 8, borderRadius: 4 },
  xpText: { color: colors.textMuted, fontSize: 11, marginTop: 6 },
  statsRow: { flexDirection: 'row', gap: 12 },
  statLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', marginBottom: 6 },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '900' },
  statSub: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
  verifyCta: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,196,0,0.08)', borderWidth: 1, borderColor: 'rgba(255,196,0,0.3)' },
  verifyText: { color: colors.warning, fontWeight: '700', flex: 1 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  menuBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder },
  menuIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: 'rgba(124,77,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  menuLabel: { color: colors.text, fontWeight: '700', flex: 1, fontSize: 15 },
  badge: { backgroundColor: colors.primary, borderRadius: 10, minWidth: 22, height: 22, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontWeight: '900', fontSize: 11 },
});
