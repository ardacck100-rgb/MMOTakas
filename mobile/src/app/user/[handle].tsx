import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SegmentedButtons } from 'react-native-paper';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Avatar } from '@/components/Avatar';
import { ListingCard } from '@/components/ListingCard';
import { EmptyState, ErrorState, GradientButton, Loader } from '@/components/Common';
import { BadgeRow, LevelBadge, Stars, TrustMeter, VerifiedTick } from '@/components/Trust';
import { PressableScale } from '@/components/PressableScale';
import { keys, useListings, useUser, useUserReviews } from '@/api/hooks';
import { api, errorMessage } from '@/api/client';
import { useIsAuthed, useMe } from '@/store/auth';
import { colors, gradients } from '@/theme';
import { timeAgo } from '@/lib/format';

export default function UserProfile() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const authed = useIsAuthed();
  const me = useMe();
  const { data: u, isLoading, error, refetch } = useUser(handle);
  const [tab, setTab] = useState<'listings' | 'reviews' | 'badges'>('listings');
  const listings = useListings({ sellerId: u?.id }, !!u?.id && tab === 'listings');
  const reviews = useUserReviews(tab === 'reviews' ? u?.id : undefined);

  const toggleFollow = async () => {
    if (!authed) return router.push('/auth/login');
    try {
      await api(`/users/${u!.id}/follow`, { method: u!.isFollowing ? 'DELETE' : 'POST' });
      qc.invalidateQueries({ queryKey: keys.user(handle!) });
      qc.invalidateQueries({ queryKey: ['favorites', 'following'] });
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };
  const message = async () => {
    if (!authed) return router.push('/auth/login');
    try {
      const c = await api<{ id: string }>('/conversations/direct', { method: 'POST', body: { userId: u!.id } });
      router.push(`/chat/${c.id}`);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };

  if (isLoading) return <Screen><Loader /></Screen>;
  if (error || !u) return <Screen><ErrorState message={(error as Error)?.message} onRetry={refetch} /></Screen>;
  const isMe = me?.id === u.id;
  const dist = u.stats?.ratingDistribution ?? {};
  const maxDist = Math.max(1, ...Object.values(dist));

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <LinearGradient colors={['rgba(124,77,255,0.55)', colors.bg]} style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16 }}>
          <View style={styles.row}>
            <PressableScale style={styles.roundBtn} onPress={() => router.back()}>
              <MaterialCommunityIcons name="arrow-left" size={22} color="#fff" />
            </PressableScale>
            <View style={{ flex: 1 }} />
            {!isMe && (
              <PressableScale style={styles.roundBtn} onPress={() => (authed ? router.push({ pathname: '/report', params: { userId: u.id } }) : router.push('/auth/login'))}>
                <MaterialCommunityIcons name="flag-outline" size={20} color="#fff" />
              </PressableScale>
            )}
          </View>
          <View style={{ alignItems: 'center', gap: 6, marginTop: 6 }}>
            <Avatar name={u.displayName} url={u.avatarUrl} size={92} online={u.isOnline} />
            <View style={styles.row}>
              <Text style={styles.name}>{u.displayName}</Text>
              {u.isVerified && <VerifiedTick size={20} />}
            </View>
            <View style={styles.row}>
              <Text style={styles.handle}>@{u.username}</Text>
              <LevelBadge level={u.level} />
              {u.role !== 'USER' && <Text style={styles.staff}>{u.role === 'ADMIN' ? '🛡️ Admin' : '🛡️ Mod'}</Text>}
            </View>
            <Text style={styles.meta}>
              {u.isOnline ? `🟢 ${t('common.online')}` : u.lastSeenAt ? t('common.lastSeen', { time: timeAgo(u.lastSeenAt) }) : ''} · {t('profile.memberSince', { date: new Date(u.createdAt).toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'tr-TR', { month: 'long', year: 'numeric' }) })}
            </Text>
            {!!u.bio && <Text style={styles.bio}>{u.bio}</Text>}
          </View>
        </LinearGradient>

        <View style={{ paddingHorizontal: 16, gap: 14 }}>
          <View style={styles.statsRow}>
            {[
              { v: u.completedTrades, l: t('profile.trades') },
              { v: u.stats?.followers ?? 0, l: t('profile.followers') },
              { v: u.stats?.activeListings ?? 0, l: t('profile.listings') },
            ].map((s) => (
              <View key={s.l} style={styles.stat}>
                <Text style={styles.statV}>{s.v}</Text>
                <Text style={styles.statL}>{s.l}</Text>
              </View>
            ))}
          </View>

          <GlassCard>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('profile.trust')}</Text>
                <TrustMeter score={u.trustScore} />
              </View>
              <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: colors.glassBorder, marginHorizontal: 12 }} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.label}>{t('profile.rating')}</Text>
                <Text style={styles.ratingBig}>{u.ratingAvg.toFixed(1)}</Text>
                <Stars value={u.ratingAvg} count={u.ratingCount} size={12} />
              </View>
            </View>
            <View style={[styles.row, { marginTop: 12, gap: 14, flexWrap: 'wrap' }]}>
              <Text style={[styles.verify, !u.emailVerified && styles.unverified]}>📧 {t('profile.emailVerified')}</Text>
              <Text style={[styles.verify, !u.phoneVerified && styles.unverified]}>📱 {t('profile.phoneVerified')}</Text>
              {u.isVerified && <Text style={styles.verify}>✔️ {t('profile.verified')}</Text>}
            </View>
          </GlassCard>

          {!isMe && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GradientButton style={{ flex: 1 }} title={u.isFollowing ? t('profile.unfollow') : t('profile.follow')} icon={u.isFollowing ? 'account-check' : 'account-plus'} onPress={toggleFollow} colorsOverride={u.isFollowing ? ['#2A2F55', '#1E2342'] : gradients.primary} />
              <GradientButton style={{ flex: 1 }} title={t('listing.message')} icon="message-text" onPress={message} colorsOverride={['#00B8D4', '#0091EA']} />
            </View>
          )}

          <SegmentedButtons
            value={tab}
            onValueChange={(v) => setTab(v as typeof tab)}
            buttons={[
              { value: 'listings', label: t('profile.listings') },
              { value: 'reviews', label: t('profile.reviews') },
              { value: 'badges', label: t('profile.badges').split(' ')[0]! },
            ]}
          />

          {tab === 'listings' && (
            listings.isLoading ? <Loader /> : listings.items.length ? (
              <View style={styles.grid}>
                {listings.items.map((l) => <View key={l.id} style={{ width: '48%' }}><ListingCard listing={l} /></View>)}
              </View>
            ) : <EmptyState icon="package-variant" title={t('common.empty')} />
          )}

          {tab === 'reviews' && (
            <View style={{ gap: 10 }}>
              <GlassCard>
                {[5, 4, 3, 2, 1].map((r) => (
                  <View key={r} style={[styles.row, { marginBottom: 4 }]}>
                    <Text style={styles.meta}>{r}★</Text>
                    <View style={styles.distTrack}><View style={[styles.distFill, { width: `${((dist[r] ?? 0) / maxDist) * 100}%` }]} /></View>
                    <Text style={[styles.meta, { width: 26, textAlign: 'right' }]}>{dist[r] ?? 0}</Text>
                  </View>
                ))}
              </GlassCard>
              {reviews.isLoading ? <Loader /> : reviews.items.length === 0 ? <EmptyState icon="star-outline" title={t('profile.noReviews')} /> : reviews.items.map((r) => (
                <GlassCard key={r.id} padding={14}>
                  <View style={styles.row}>
                    {r.author && <Avatar name={r.author.displayName} url={r.author.avatarUrl} size={32} />}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reviewer}>{r.author?.displayName}</Text>
                      <Stars value={r.rating} size={12} />
                    </View>
                    <Text style={styles.meta}>{timeAgo(r.createdAt)}</Text>
                  </View>
                  {!!r.comment && <Text style={styles.comment}>{r.comment}</Text>}
                  {r.trade?.listing && <Text style={styles.reviewListing} onPress={() => router.push(`/listing/${r.trade!.listing!.id}`)}>🏷️ {r.trade.listing.title}</Text>}
                </GlassCard>
              ))}
            </View>
          )}

          {tab === 'badges' && (u.badges.length ? (
            <View style={{ gap: 10 }}>
              <BadgeRow badges={u.badges} max={50} />
              {u.badges.map((b) => (
                <View key={b.code} style={[styles.row, styles.badgeLine]}>
                  <MaterialCommunityIcons name={b.icon as never} size={26} color={b.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.reviewer, { color: b.color }]}>{b.name}</Text>
                    <Text style={styles.meta}>{b.description}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : <EmptyState icon="medal-outline" title={t('common.empty')} />)}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roundBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontWeight: '900', fontSize: 24 },
  handle: { color: colors.textMuted },
  staff: { color: colors.primaryLight, fontWeight: '800', fontSize: 12 },
  meta: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  bio: { color: colors.text, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 6 },
  stat: { alignItems: 'center' },
  statV: { color: colors.text, fontSize: 22, fontWeight: '900' },
  statL: { color: colors.textMuted, fontSize: 12 },
  label: { color: colors.textMuted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', marginBottom: 6 },
  ratingBig: { color: colors.gold, fontSize: 26, fontWeight: '900' },
  verify: { color: colors.success, fontSize: 12, fontWeight: '700' },
  unverified: { color: colors.textDim, textDecorationLine: 'line-through' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  distTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  distFill: { height: 8, backgroundColor: colors.gold, borderRadius: 4 },
  reviewer: { color: colors.text, fontWeight: '800' },
  comment: { color: colors.text, marginTop: 8, lineHeight: 20 },
  reviewListing: { color: colors.primaryLight, fontSize: 12, marginTop: 8 },
  badgeLine: { padding: 12, borderRadius: 14, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
});
