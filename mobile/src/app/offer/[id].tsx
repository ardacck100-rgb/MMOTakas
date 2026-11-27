import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { OfferLines } from '@/components/OfferLines';
import { ErrorState, GradientButton, Loader, StatusPill } from '@/components/Common';
import { Avatar } from '@/components/Avatar';
import { TrustMeter } from '@/components/Trust';
import { PressableScale } from '@/components/PressableScale';
import { keys, useOffer } from '@/api/hooks';
import { api, errorMessage } from '@/api/client';
import { useMe } from '@/store/auth';
import { colors } from '@/theme';
import { timeAgo } from '@/lib/format';
import { OFFER_COLORS } from '@/lib/status';


function remaining(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3_600_000);
  return h >= 24 ? `${Math.floor(h / 24)}g ${h % 24}s` : h > 0 ? `${h}s ${Math.floor((ms % 3_600_000) / 60000)}dk` : `${Math.ceil(ms / 60000)}dk`;
}

export default function OfferDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const me = useMe();
  const { data: o, isLoading, error, refetch } = useOffer(id);

  const act = async (action: 'accept' | 'reject' | 'cancel', confirmMsg?: string) => {
    const go = async () => {
      try {
        const r = await api<{ id: string }>(`/offers/${id}/${action}`, { method: 'POST' });
        await qc.invalidateQueries({ queryKey: keys.offer(id!) });
        qc.invalidateQueries({ queryKey: ['offers'] });
        if (action === 'accept') router.replace(`/trade/${r.id}`);
      } catch (e) {
        Alert.alert(t('common.error'), errorMessage(e));
      }
    };
    if (confirmMsg) Alert.alert(confirmMsg, '', [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.confirm'), onPress: go }]);
    else void go();
  };

  if (isLoading) return <Screen edges={[]}><Loader /></Screen>;
  if (error || !o) return <Screen edges={[]}><ErrorState message={(error as Error)?.message} onRetry={refetch} /></Screen>;

  const incoming = o.toUserId === me?.id;
  const counterpart = incoming ? o.fromUser : o.toUser;
  const left = remaining(o.expiresAt);
  const pending = o.status === 'PENDING' && !!left;

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <View style={styles.row}>
          <StatusPill label={t(`offer.status.${o.status}`)} color={OFFER_COLORS[o.status] ?? colors.textMuted} />
          {o.parentOfferId && <StatusPill label={`🔁 ${t('offer.counter')}`} color={colors.accent} />}
          <View style={{ flex: 1 }} />
          <Text style={styles.meta}>{timeAgo(o.createdAt)}</Text>
        </View>

        <PressableScale onPress={() => router.push(`/user/${counterpart.username}`)}>
          <GlassCard>
            <View style={styles.row}>
              <Avatar name={counterpart.displayName} url={counterpart.avatarUrl} size={46} />
              <View style={{ flex: 1 }}>
                <Text style={styles.meta}>{incoming ? '← ' + t('offer.inbox') : '→ ' + t('offer.outbox')}</Text>
                <Text style={styles.name}>{counterpart.displayName}</Text>
                <Text style={styles.meta}>⭐ {counterpart.ratingAvg.toFixed(1)} ({counterpart.ratingCount}) · Lv {counterpart.level}</Text>
              </View>
              <TrustMeter score={counterpart.trustScore} compact />
            </View>
          </GlassCard>
        </PressableScale>

        {o.listing && (
          <PressableScale onPress={() => router.push(`/listing/${o.listing!.id}`)}>
            <GlassCard>
              <View style={styles.row}>
                <MaterialCommunityIcons name="tag" size={18} color={o.listing.game.color} />
                <Text style={[styles.name, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{o.listing.title}</Text>
                <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
              </View>
            </GlassCard>
          </PressableScale>
        )}

        {/* "Vereceklerim" teklifi yapan açısından; alıcı için etiketleri çeviriyoruz */}
        <OfferLines
          items={o.items}
          giveLabel={incoming ? `${o.fromUser.displayName} verir` : t('offer.give')}
          wantLabel={incoming ? 'Senden istenen' : t('offer.want')}
          currency={o.listing?.currency}
        />

        {!!o.message && (
          <GlassCard>
            <Text style={styles.label}>{t('offer.message')}</Text>
            <Text style={styles.msg}>{o.message}</Text>
          </GlassCard>
        )}

        {pending && (
          <View style={styles.timer}>
            <MaterialCommunityIcons name="timer-sand" size={18} color={colors.warning} />
            <Text style={{ color: colors.warning, fontWeight: '700' }}>{t('offer.expiresIn', { time: left })}</Text>
          </View>
        )}

        {pending && incoming && (
          <View style={{ gap: 10 }}>
            <GradientButton title={t('offer.accept')} icon="check-bold" onPress={() => act('accept', t('offer.acceptConfirm'))} colorsOverride={['#00C853', '#00897B']} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GradientButton style={{ flex: 1 }} title={t('offer.counter')} icon="swap-horizontal" onPress={() => router.push({ pathname: '/offer/new', params: { counter: o.id } })} colorsOverride={['#2A2F55', '#1E2342']} />
              <GradientButton style={{ flex: 1 }} title={t('offer.reject')} icon="close" onPress={() => act('reject')} colorsOverride={['#FF5370', '#C51162']} />
            </View>
          </View>
        )}
        {pending && !incoming && <GradientButton title={t('offer.withdraw')} icon="undo" onPress={() => act('cancel')} colorsOverride={['#2A2F55', '#1E2342']} />}
        {o.trade && <GradientButton title={t('offer.goTrade')} icon="arrow-right" onPress={() => router.push(`/trade/${o.trade!.id}`)} />}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meta: { color: colors.textMuted, fontSize: 12 },
  name: { color: colors.text, fontWeight: '800', fontSize: 16 },
  label: { color: colors.textMuted, fontWeight: '800', fontSize: 11, textTransform: 'uppercase', marginBottom: 6 },
  msg: { color: colors.text, lineHeight: 21 },
  timer: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,196,0,0.08)' },
});
