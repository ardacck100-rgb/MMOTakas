import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Checkbox, Modal, Portal } from 'react-native-paper';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { ZoomIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { OfferLines } from '@/components/OfferLines';
import { Field } from '@/components/Field';
import { ErrorState, GradientButton, Loader, StatusPill } from '@/components/Common';
import { Avatar } from '@/components/Avatar';
import { Stars, TrustMeter } from '@/components/Trust';
import { PressableScale } from '@/components/PressableScale';
import { keys, useTrade } from '@/api/hooks';
import { api, errorMessage } from '@/api/client';
import { useMe } from '@/store/auth';
import { TRADE_COLORS } from '@/lib/status';
import { colors } from '@/theme';
import { timeAgo } from '@/lib/format';

export default function TradeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const me = useMe();
  const { data: tr, isLoading, error, refetch } = useTrade(id);
  const [modal, setModal] = useState<null | 'review' | 'cancel' | 'dispute'>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [scam, setScam] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const call = async (path: string, body?: object, done?: string) => {
    setBusy(true);
    try {
      await api(`/trades/${id}${path}`, { method: 'POST', body });
      await qc.invalidateQueries({ queryKey: keys.trade(id!) });
      qc.invalidateQueries({ queryKey: ['trades'] });
      qc.invalidateQueries({ queryKey: keys.myStats });
      setModal(null);
      setReason('');
      if (done) Alert.alert('✓', done);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <Screen edges={[]}><Loader /></Screen>;
  if (error || !tr) return <Screen edges={[]}><ErrorState message={(error as Error)?.message} onRetry={refetch} /></Screen>;

  const isA = tr.partyAId === me?.id;
  const other = isA ? tr.partyB : tr.partyA;
  const myConfirmed = isA ? tr.partyAConfirmed : tr.partyBConfirmed;
  const otherConfirmed = isA ? tr.partyBConfirmed : tr.partyAConfirmed;
  const myReview = tr.reviews.find((r) => r.authorId === me?.id);
  const otherReview = tr.reviews.find((r) => r.authorId !== me?.id);
  const canReview = ['COMPLETED', 'DISPUTED'].includes(tr.status) && !myReview;

  const steps = [
    { label: t('trade.steps.accepted'), done: true },
    { label: t('trade.steps.delivery'), done: myConfirmed || otherConfirmed || tr.status === 'COMPLETED' },
    { label: t('trade.steps.confirm'), done: tr.status === 'COMPLETED' },
    { label: t('trade.steps.review'), done: !!myReview },
  ];

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <View style={styles.row}>
          <StatusPill label={t(`trade.status.${tr.status}`)} color={TRADE_COLORS[tr.status] ?? colors.textMuted} />
          <View style={{ flex: 1 }} />
          <Text style={styles.meta}>{timeAgo(tr.createdAt)}</Text>
        </View>

        {/* İlerleme adımları */}
        <GlassCard>
          <View style={styles.steps}>
            {steps.map((s, i) => (
              <View key={s.label} style={styles.step}>
                <View style={[styles.stepDot, s.done && { backgroundColor: colors.success, borderColor: colors.success }]}>
                  {s.done ? <MaterialCommunityIcons name="check" size={14} color="#000" /> : <Text style={styles.stepNum}>{i + 1}</Text>}
                </View>
                <Text style={[styles.stepLabel, s.done && { color: colors.text }]} numberOfLines={2}>{s.label}</Text>
              </View>
            ))}
          </View>
        </GlassCard>

        <PressableScale onPress={() => router.push(`/user/${other.username}`)}>
          <GlassCard>
            <View style={styles.row}>
              <Avatar name={other.displayName} url={other.avatarUrl} size={46} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{other.displayName}</Text>
                <Stars value={other.ratingAvg} count={other.ratingCount} size={12} />
              </View>
              <TrustMeter score={other.trustScore} compact />
            </View>
          </GlassCard>
        </PressableScale>

        <OfferLines items={tr.offer.items} giveLabel={isA ? t('offer.give') : `${tr.partyA.displayName} verir`} wantLabel={isA ? t('offer.want') : 'Senden istenen'} currency={tr.listing?.currency} />

        {tr.status === 'IN_PROGRESS' && (
          <GlassCard glow={colors.success}>
            <View style={styles.confirmRow}>
              <ConfirmBadge label={me?.displayName ?? 'Sen'} ok={myConfirmed} />
              <MaterialCommunityIcons name="handshake" size={28} color={colors.gold} />
              <ConfirmBadge label={other.displayName} ok={otherConfirmed} />
            </View>
            <Text style={styles.hint}>{myConfirmed ? t('trade.waiting') : t('trade.confirmHint')}</Text>
            {!myConfirmed && (
              <GradientButton
                title={t('trade.confirm')}
                icon="check-decagram"
                loading={busy}
                colorsOverride={['#00C853', '#00897B']}
                onPress={() =>
                  Alert.alert(t('trade.confirm'), t('trade.confirmHint'), [
                    { text: t('common.cancel'), style: 'cancel' },
                    { text: t('common.confirm'), onPress: () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined); void call('/confirm'); } },
                  ])
                }
              />
            )}
          </GlassCard>
        )}

        {tr.status === 'CANCELLED' && tr.cancelReason && (
          <GlassCard><Text style={styles.hint}>❌ {tr.cancelReason}</Text></GlassCard>
        )}

        {canReview && (
          <Animated.View entering={ZoomIn}>
            <GradientButton title={t('trade.review')} icon="star" onPress={() => setModal('review')} colorsOverride={['#FFD54F', '#FF8F00']} />
          </Animated.View>
        )}

        {(myReview || otherReview) && (
          <GlassCard>
            {[myReview && { r: myReview, who: t('trade.reviewed') }, otherReview && { r: otherReview, who: other.displayName }].filter(Boolean).map((x) => {
              const { r, who } = x as { r: NonNullable<typeof myReview>; who: string };
              return (
                <View key={r.id} style={{ gap: 4, paddingVertical: 6 }}>
                  <View style={styles.row}><Text style={styles.meta}>{who}</Text><Stars value={r.rating} size={13} /></View>
                  {!!r.comment && <Text style={styles.comment}>{r.comment}</Text>}
                </View>
              );
            })}
          </GlassCard>
        )}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {tr.conversationId && <GradientButton style={{ flex: 1 }} title={t('trade.chat')} icon="message-text" onPress={() => router.push(`/chat/${tr.conversationId}`)} colorsOverride={['#2A2F55', '#1E2342']} />}
        </View>

        {tr.status === 'IN_PROGRESS' && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <GradientButton style={{ flex: 1 }} title={t('trade.cancel')} onPress={() => setModal('cancel')} colorsOverride={['#2A2F55', '#1E2342']} textStyle={{ fontSize: 13 }} />
            <GradientButton style={{ flex: 1 }} title={t('trade.dispute')} icon="alert" onPress={() => setModal('dispute')} colorsOverride={['#FF5370', '#C51162']} textStyle={{ fontSize: 13 }} />
          </View>
        )}
        {tr.status === 'COMPLETED' && <Text style={styles.link} onPress={() => setModal('dispute')}>⚠️ {t('trade.dispute')}</Text>}
        <Text style={[styles.meta, { textAlign: 'center' }]}>🔒 {t('trade.escrowSoon')}</Text>
      </ScrollView>

      <Portal>
        <Modal visible={modal === 'review'} onDismiss={() => setModal(null)} contentContainerStyle={styles.modal}>
          <Text style={styles.modalTitle}>{t('trade.reviewTitle', { name: other.displayName })}</Text>
          <View style={[styles.row, { justifyContent: 'center', gap: 6 }]}>
            {[1, 2, 3, 4, 5].map((n) => (
              <PressableScale key={n} haptic onPress={() => setRating(n)}>
                <MaterialCommunityIcons name={rating >= n ? 'star' : 'star-outline'} size={40} color={colors.gold} />
              </PressableScale>
            ))}
          </View>
          <Field label={t('trade.reviewComment')} value={comment} onChangeText={setComment} multiline maxLength={1000} />
          <View style={styles.row}>
            <Checkbox.Android status={scam ? 'checked' : 'unchecked'} onPress={() => setScam(!scam)} color={colors.danger} />
            <Text style={{ color: colors.danger, flex: 1 }} onPress={() => setScam(!scam)}>{t('trade.reportScam')}</Text>
          </View>
          <GradientButton title={t('common.send')} loading={busy} onPress={() => call('/review', { rating, comment: comment || undefined, reportScam: scam, scamReason: scam ? comment : undefined }, t('trade.reviewSent'))} />
        </Modal>
        <Modal visible={modal === 'cancel' || modal === 'dispute'} onDismiss={() => setModal(null)} contentContainerStyle={styles.modal}>
          <Text style={styles.modalTitle}>{modal === 'cancel' ? t('trade.cancel') : t('trade.dispute')}</Text>
          <Field label={modal === 'cancel' ? t('trade.cancelReason') : t('trade.disputeReason')} value={reason} onChangeText={setReason} multiline maxLength={2000} />
          <GradientButton
            title={t('common.confirm')}
            loading={busy}
            disabled={reason.trim().length < (modal === 'dispute' ? 10 : 3)}
            colorsOverride={['#FF5370', '#C51162']}
            onPress={() => (modal === 'cancel' ? call('/cancel', { reason }) : call('/dispute', { reason }, t('trade.disputeSent')))}
          />
        </Modal>
      </Portal>
    </Screen>
  );
}

function ConfirmBadge({ label, ok }: { label: string; ok: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 6, flex: 1 }}>
      <MaterialCommunityIcons name={ok ? 'check-circle' : 'clock-outline'} size={30} color={ok ? colors.success : colors.textMuted} />
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meta: { color: colors.textMuted, fontSize: 12 },
  name: { color: colors.text, fontWeight: '800', fontSize: 16 },
  steps: { flexDirection: 'row', justifyContent: 'space-between' },
  step: { alignItems: 'center', flex: 1, gap: 6 },
  stepDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' },
  stepNum: { color: colors.textMuted, fontWeight: '800', fontSize: 12 },
  stepLabel: { color: colors.textMuted, fontSize: 10, textAlign: 'center', fontWeight: '600' },
  confirmRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  hint: { color: colors.textMuted, textAlign: 'center', marginBottom: 12, lineHeight: 19 },
  comment: { color: colors.text, lineHeight: 20 },
  link: { color: colors.warning, textAlign: 'center', fontWeight: '700' },
  modal: { backgroundColor: colors.bg2, margin: 16, borderRadius: 24, padding: 20, gap: 14, borderWidth: 1, borderColor: colors.glassBorder },
  modalTitle: { color: colors.text, fontWeight: '900', fontSize: 18, textAlign: 'center' },
});
