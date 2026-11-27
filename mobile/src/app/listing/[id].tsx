import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Gallery } from '@/components/Gallery';
import { PriceSpark } from '@/components/PriceSpark';
import { TypePill, ListingCard } from '@/components/ListingCard';
import { ErrorState, GradientButton, KeyValue, Loader, SectionHeader, StatusPill } from '@/components/Common';
import { Avatar } from '@/components/Avatar';
import { BadgeRow, LevelBadge, Stars, TrustMeter, VerifiedTick } from '@/components/Trust';
import { PressableScale } from '@/components/PressableScale';
import { GameIcon } from '@/components/GameTile';
import { keys, useListing, usePriceHistory, useSimilar, useToggleFavorite } from '@/api/hooks';
import { api, errorMessage } from '@/api/client';
import { useIsAuthed } from '@/store/auth';
import { colors, rarityColors } from '@/theme';
import { compact, money, timeAgo } from '@/lib/format';

const STATUS_COLORS: Record<string, string> = { ACTIVE: colors.success, RESERVED: colors.warning, SOLD: colors.accent, EXPIRED: colors.textMuted, REMOVED: colors.danger, PENDING_REVIEW: colors.warning };

export default function ListingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const authed = useIsAuthed();
  const { data: l, isLoading, error, refetch } = useListing(id);
  const history = usePriceHistory(id);
  const similar = useSimilar(id);
  const fav = useToggleFavorite();

  const requireAuth = (fn: () => void) => () => (authed ? fn() : router.push('/auth/login'));

  const ownerAction = async (path: string, body?: object, confirmMsg?: string) => {
    const go = async () => {
      try {
        await api(`/listings/${id}${path}`, { method: 'POST', body });
        await qc.invalidateQueries({ queryKey: keys.listing(id!) });
        qc.invalidateQueries({ queryKey: ['listings'] });
        if (path === '/bump') Alert.alert('✓', t('listing.bumped'));
      } catch (e) {
        Alert.alert(t('common.error'), errorMessage(e));
      }
    };
    if (confirmMsg) Alert.alert(confirmMsg, '', [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.confirm'), style: 'destructive', onPress: go }]);
    else await go();
  };

  const openDirect = async () => {
    try {
      const c = await api<{ id: string }>('/conversations/direct', { method: 'POST', body: { userId: l!.seller.id, listingId: l!.id } });
      router.push(`/chat/${c.id}`);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };

  const openPublicChat = async () => {
    try {
      const c = await api<{ id: string }>(`/listings/${id}/chat`);
      router.push({ pathname: '/chat/[id]', params: { id: c.id, public: '1', title: l?.title } });
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };

  if (isLoading) return <Screen><Loader /></Screen>;
  if (error || !l) return <Screen><ErrorState message={(error as Error)?.message} onRetry={refetch} /></Screen>;

  const rarity = l.item?.rarity;
  const attrs = Object.entries(l.attributes ?? {});
  const fieldLabel = (key: string) => l.category?.fields.find((f) => f.key === key)?.label ?? key;

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        {/* Medya */}
        {l.media.length ? (
          <Gallery media={l.media} />
        ) : (
          <LinearGradient colors={[`${l.game.color}AA`, colors.bg]} style={{ height: 260, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialCommunityIcons name={(l.category?.icon as never) ?? 'sword-cross'} size={72} color="rgba(255,255,255,0.85)" />
          </LinearGradient>
        )}
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <PressableScale style={styles.roundBtn} onPress={() => router.back()}>
            <MaterialCommunityIcons name="arrow-left" size={22} color="#fff" />
          </PressableScale>
          <View style={{ flex: 1 }} />
          <PressableScale style={styles.roundBtn} onPress={() => Share.share({ message: `${l.title} — MMOTakas\nmmotakas://listing/${l.id}` })}>
            <MaterialCommunityIcons name="share-variant" size={20} color="#fff" />
          </PressableScale>
          {!l.isOwner && (
            <PressableScale style={styles.roundBtn} haptic onPress={requireAuth(() => fav.mutate({ id: l.id, on: !l.isFavorited }))}>
              <MaterialCommunityIcons name={l.isFavorited ? 'heart' : 'heart-outline'} size={22} color={l.isFavorited ? colors.danger : '#fff'} />
            </PressableScale>
          )}
        </View>

        <View style={styles.body}>
          {/* Başlık */}
          <Animated.View entering={FadeInUp.duration(350)} style={{ gap: 8 }}>
            <View style={styles.row}>
              <TypePill type={l.type} />
              {l.status !== 'ACTIVE' && <StatusPill label={t(`listing.status.${l.status}`)} color={STATUS_COLORS[l.status] ?? colors.textMuted} />}
              {l.acceptsTrade && <StatusPill label={`⇄ ${t('listing.acceptsTrade')}`} color={colors.warning} />}
              <View style={{ flex: 1 }} />
              <Text style={styles.meta}>{timeAgo(l.bumpedAt)}</Text>
            </View>
            <Text style={[styles.title, rarity ? { color: rarityColors[rarity] } : null]}>
              {l.upgradeLevel && !l.title.includes(`+${l.upgradeLevel}`) ? <Text style={{ color: colors.gold }}>+{l.upgradeLevel} </Text> : null}
              {l.title}
            </Text>
            <Text style={styles.price}>{l.price !== null ? money(l.price, l.currency) : t('listing.negotiable')}</Text>
            <View style={styles.row}>
              <MaterialCommunityIcons name="eye-outline" size={14} color={colors.textMuted} />
              <Text style={styles.meta}>{t('listing.views', { count: l.viewCount })}</Text>
              <MaterialCommunityIcons name="heart-outline" size={14} color={colors.textMuted} style={{ marginLeft: 10 }} />
              <Text style={styles.meta}>{t('listing.favorites', { count: l.favoriteCount })}</Text>
            </View>
          </Animated.View>

          {/* Oyun / sunucu bilgisi */}
          <GlassCard>
            <PressableScale style={styles.row} onPress={() => router.push(`/game/${l.game.slug}`)}>
              <GameIcon game={l.game} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={styles.gameName}>{l.game.name}</Text>
                <Text style={styles.meta}>{l.server?.name ?? '—'}{l.category ? ` · ${l.category.name}` : ''}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
            </PressableScale>
            <View style={{ marginTop: 6 }}>
              {l.item && <KeyValue icon="sword" label="Item" value={<Text style={{ color: rarityColors[l.item.rarity], fontWeight: '800' }}>{l.item.name}</Text>} />}
              {l.upgradeLevel != null && <KeyValue icon="arrow-up-bold-hexagon-outline" label={t('listing.upgrade')} value={`+${l.upgradeLevel}`} />}
              <KeyValue icon="counter" label={t('listing.quantity')} value={compact(l.quantity)} />
              {attrs.map(([k, v]) => (
                <KeyValue key={k} icon="tag-outline" label={fieldLabel(k)} value={typeof v === 'boolean' ? (v ? t('common.yes') : t('common.no')) : String(v)} />
              ))}
              {l.tradeWants && <KeyValue icon="swap-horizontal" label={t('listing.tradeWants')} value={l.tradeWants} />}
            </View>
          </GlassCard>

          {!!l.description && (
            <GlassCard>
              <Text style={styles.cardTitle}>{t('listing.description')}</Text>
              <Text style={styles.desc} selectable>{l.description}</Text>
            </GlassCard>
          )}

          {/* Satıcı kartı */}
          <PressableScale onPress={() => router.push(`/user/${l.seller.username}`)}>
            <GlassCard glow={colors.primary}>
              <Text style={styles.cardTitle}>{t('listing.seller')}</Text>
              <View style={styles.row}>
                <Avatar name={l.seller.displayName} url={l.seller.avatarUrl} size={52} />
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.row}>
                    <Text style={styles.sellerName}>{l.seller.displayName}</Text>
                    {l.seller.isVerified && <VerifiedTick />}
                    <LevelBadge level={l.seller.level} />
                  </View>
                  <Stars value={l.seller.ratingAvg} count={l.seller.ratingCount} />
                  <Text style={styles.meta}>{l.seller.completedTrades} {t('profile.trades').toLowerCase()} · {t('listing.activeListings', { count: l.seller.activeListings ?? 0 })}</Text>
                </View>
                <View style={{ width: 80 }}>
                  <TrustMeter score={l.seller.trustScore} />
                </View>
              </View>
              {!!l.seller.badges.length && <View style={{ marginTop: 12 }}><BadgeRow badges={l.seller.badges} max={4} /></View>}
              <View style={[styles.row, { marginTop: 10, gap: 12 }]}>
                {l.seller.emailVerified && <Text style={styles.verify}>📧 {t('profile.emailVerified')}</Text>}
                {l.seller.phoneVerified && <Text style={styles.verify}>📱 {t('profile.phoneVerified')}</Text>}
              </View>
            </GlassCard>
          </PressableScale>

          {!!history.data && history.data.length > 1 && (
            <GlassCard>
              <Text style={styles.cardTitle}>{t('listing.priceHistory')}</Text>
              <PriceSpark points={history.data} currency={l.currency} />
            </GlassCard>
          )}

          <PressableScale onPress={openPublicChat}>
            <GlassCard>
              <View style={styles.row}>
                <MaterialCommunityIcons name="forum-outline" size={22} color={colors.accent} />
                <Text style={[styles.gameName, { flex: 1 }]}>{t('listing.publicChat')}</Text>
                <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
              </View>
            </GlassCard>
          </PressableScale>

          <View style={styles.safety}>
            <MaterialCommunityIcons name="shield-alert-outline" size={18} color={colors.warning} />
            <Text style={styles.safetyText}>{t('listing.safetyTip')}</Text>
          </View>

          {!l.isOwner && (
            <Pressable onPress={requireAuth(() => router.push({ pathname: '/report', params: { listingId: l.id } }))}>
              <Text style={styles.report}>🚩 {t('common.report')}</Text>
            </Pressable>
          )}
        </View>

        {!!similar.data?.length && (
          <>
            <SectionHeader title={t('listing.similar')} icon="cards-outline" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
              {similar.data.map((s) => <ListingCard key={s.id} listing={s} width={170} />)}
            </ScrollView>
          </>
        )}
      </ScrollView>

      {/* Alt aksiyon çubuğu */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 10 }]}>
        {l.isOwner ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <OwnerBtn icon="pencil" label={t('common.edit')} onPress={() => router.push({ pathname: '/listing/new', params: { edit: l.id } })} />
            {l.status === 'ACTIVE' && <OwnerBtn icon="arrow-up-bold-circle" label={t('listing.bump')} onPress={() => ownerAction('/bump')} />}
            {l.status === 'ACTIVE' && <OwnerBtn icon="lock-clock" label={t('listing.markReserved')} onPress={() => ownerAction('/status', { status: 'RESERVED' })} />}
            {['ACTIVE', 'RESERVED'].includes(l.status) && <OwnerBtn icon="check-circle" label={t('listing.markSold')} onPress={() => ownerAction('/status', { status: 'SOLD' })} />}
            {['RESERVED', 'EXPIRED'].includes(l.status) && <OwnerBtn icon="refresh" label={t('listing.reactivate')} onPress={() => ownerAction('/status', { status: 'ACTIVE' })} />}
            {l.status !== 'REMOVED' && <OwnerBtn icon="delete" label={t('listing.remove')} danger onPress={() => ownerAction('/status', { status: 'REMOVED' }, t('listing.removeConfirm'))} />}
          </ScrollView>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PressableScale style={styles.msgBtn} onPress={requireAuth(openDirect)}>
              <MaterialCommunityIcons name="message-text-outline" size={20} color={colors.text} />
              <Text style={styles.msgText}>{t('listing.message')}</Text>
            </PressableScale>
            <GradientButton
              style={{ flex: 1 }}
              title={t('listing.makeOffer')}
              icon="handshake"
              disabled={l.status !== 'ACTIVE'}
              onPress={requireAuth(() => router.push({ pathname: '/offer/new', params: { listingId: l.id } }))}
            />
          </View>
        )}
      </View>
    </Screen>
  );
}

function OwnerBtn({ icon, label, onPress, danger }: { icon: string; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <PressableScale style={[styles.ownerBtn, danger && { borderColor: `${colors.danger}88` }]} onPress={onPress}>
      <MaterialCommunityIcons name={icon as never} size={18} color={danger ? colors.danger : colors.primaryLight} />
      <Text style={[styles.ownerText, danger && { color: colors.danger }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 8 },
  roundBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  body: { padding: 16, gap: 14, marginTop: -16, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  title: { color: colors.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.3, lineHeight: 30 },
  price: { color: colors.accent, fontSize: 28, fontWeight: '900' },
  meta: { color: colors.textMuted, fontSize: 12 },
  gameName: { color: colors.text, fontWeight: '800', fontSize: 15 },
  cardTitle: { color: colors.textMuted, fontWeight: '800', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  desc: { color: colors.text, lineHeight: 22, fontSize: 15 },
  sellerName: { color: colors.text, fontWeight: '800', fontSize: 16 },
  verify: { color: colors.success, fontSize: 12, fontWeight: '600' },
  safety: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,196,0,0.08)', borderWidth: 1, borderColor: 'rgba(255,196,0,0.25)' },
  safetyText: { color: colors.warning, flex: 1, fontSize: 12, lineHeight: 18 },
  report: { color: colors.textMuted, textAlign: 'center', padding: 8 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: 'rgba(11,13,23,0.96)', borderTopWidth: 1, borderColor: colors.glassBorder },
  msgBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, borderRadius: 14, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
  msgText: { color: colors.text, fontWeight: '700' },
  ownerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  ownerText: { color: colors.text, fontWeight: '700', fontSize: 13 },
});
