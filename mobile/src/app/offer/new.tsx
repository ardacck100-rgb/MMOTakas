import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Field } from '@/components/Field';
import { Chip, GradientButton } from '@/components/Common';
import { ListingRow } from '@/components/ListingCard';
import { useListing, useMyListings, useOffer } from '@/api/hooks';
import { api, errorMessage } from '@/api/client';
import type { Offer } from '@/api/types';
import { colors } from '@/theme';

interface Line {
  listingId?: string | null;
  description: string;
  quantity: string;
  amount: string;
}
const emptyLine = (): Line => ({ description: '', quantity: '1', amount: '' });

/** Teklif oluştur / karşı teklif ver */
export default function NewOffer() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { listingId, counter } = useLocalSearchParams<{ listingId?: string; counter?: string }>();
  const listing = useListing(listingId);
  const original = useOffer(counter);
  const myListings = useMyListings('ACTIVE');
  const [give, setGive] = useState<Line[]>([emptyLine()]);
  const [want, setWant] = useState<Line[]>([]);
  const [message, setMessage] = useState('');
  const [hours, setHours] = useState(48);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(false);

  // İlan üzerinden açıldıysa "istediklerim"e ilanı otomatik ekle, fiyatı öner
  useEffect(() => {
    const l = listing.data;
    if (!l) return;
    setWant([{ listingId: l.id, description: l.title, quantity: String(l.quantity), amount: '' }]);
    if (l.price !== null && l.type !== 'TRADE') setGive([{ description: `${l.price} ${l.currency}`, quantity: '1', amount: String(l.price) }]);
  }, [listing.data]);

  // Karşı teklif: tarafları ters çevir
  useEffect(() => {
    const o = original.data;
    if (!o) return;
    const toLine = (i: Offer['items'][number]): Line => ({ listingId: i.listingId, description: i.description, quantity: String(i.quantity), amount: i.amount != null ? String(i.amount) : '' });
    setGive(o.items.filter((i) => i.side === 'WANT').map(toLine));
    setWant(o.items.filter((i) => i.side === 'GIVE').map(toLine));
  }, [original.data]);

  const clean = (lines: Line[]) =>
    lines
      .filter((l) => l.description.trim())
      .map((l) => ({ listingId: l.listingId ?? null, description: l.description.trim(), quantity: Math.max(1, parseInt(l.quantity, 10) || 1), amount: l.amount ? Number(l.amount.replace(',', '.')) : null }));

  const submit = async () => {
    const body = { give: clean(give), want: clean(want), message: message || undefined, expiresInHours: hours };
    if (!body.give.length && !body.want.length) return Alert.alert(t('offer.atLeastOne'));
    setBusy(true);
    try {
      const o = counter
        ? await api<Offer>(`/offers/${counter}/counter`, { method: 'POST', body })
        : await api<Offer>('/offers', { method: 'POST', body: { ...body, listingId: listingId ?? null } });
      qc.invalidateQueries({ queryKey: ['offers'] });
      Alert.alert('🤝', t('offer.sent'));
      router.replace(`/offer/${o.id}`);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // Not: bileşen olarak değil fonksiyon olarak çağrılır; aksi halde her render'da yeniden mount olur ve klavye odağı kaybolur.
  const renderLines = (lines: Line[], setLines: (l: Line[]) => void, color: string) => (
    <View style={{ gap: 10 }}>
      {lines.map((l, i) => (
        <View key={i} style={[styles.line, { borderColor: `${color}44` }]}>
          <View style={{ flex: 1, gap: 6 }}>
            <Field dense label={t('offer.lineDesc')} value={l.description} onChangeText={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, description: v } : x)))} disabled={!!l.listingId} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ width: 90 }}>
                <Field dense label={t('listing.quantity')} value={l.quantity} keyboardType="number-pad" onChangeText={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: v.replace(/\D/g, '') } : x)))} />
              </View>
              <View style={{ flex: 1 }}>
                <Field dense label={t('offer.amount')} value={l.amount} keyboardType="decimal-pad" onChangeText={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, amount: v.replace(/[^\d.,]/g, '') } : x)))} />
              </View>
            </View>
          </View>
          <MaterialCommunityIcons name="close-circle" size={22} color={colors.textMuted} onPress={() => setLines(lines.filter((_, j) => j !== i))} />
        </View>
      ))}
      <Chip label={t('offer.addLine')} icon="plus" onPress={() => setLines([...lines, emptyLine()])} />
    </View>
  );

  return (
    <Screen edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
          {listing.data && <ListingRow listing={listing.data as never} />}

          <GlassCard>
            <View style={styles.sectionHead}>
              <MaterialCommunityIcons name="arrow-up-circle" size={20} color={colors.success} />
              <Text style={[styles.h, { color: colors.success }]}>{t('offer.give')}</Text>
            </View>
            {renderLines(give, setGive, colors.success)}
            {!!myListings.items.length && (
              <View style={{ marginTop: 10 }}>
                <Chip label={t('offer.myListings')} icon="package-variant" selected={picker} onPress={() => setPicker(!picker)} />
                {picker && (
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {myListings.items.slice(0, 10).map((l) => (
                      <Chip
                        key={l.id}
                        label={`${l.upgradeLevel ? `+${l.upgradeLevel} ` : ''}${l.title}`}
                        selected={give.some((g) => g.listingId === l.id)}
                        onPress={() =>
                          setGive((g) => (g.some((x) => x.listingId === l.id) ? g.filter((x) => x.listingId !== l.id) : [...g.filter((x) => x.description.trim()), { listingId: l.id, description: l.title, quantity: '1', amount: '' }]))
                        }
                      />
                    ))}
                  </View>
                )}
              </View>
            )}
          </GlassCard>

          <GlassCard>
            <View style={styles.sectionHead}>
              <MaterialCommunityIcons name="arrow-down-circle" size={20} color={colors.accent} />
              <Text style={[styles.h, { color: colors.accent }]}>{t('offer.want')}</Text>
            </View>
            {renderLines(want, setWant, colors.accent)}
          </GlassCard>

          <Field label={t('offer.message')} placeholder={t('offer.messagePlaceholder')} value={message} onChangeText={setMessage} multiline maxLength={1000} style={{ minHeight: 90, backgroundColor: 'rgba(0,0,0,0.25)' }} />

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>{t('offer.duration')}</Text>
            <View style={styles.wrap}>
              {[6, 24, 48, 72, 168].map((h) => <Chip key={h} label={t('offer.hours', { count: h })} selected={hours === h} onPress={() => setHours(h)} />)}
            </View>
          </View>

          <GradientButton title={counter ? t('offer.counter') : t('offer.send')} icon="send" onPress={submit} loading={busy} colorsOverride={['#FFB300', '#FF6F00']} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  h: { fontWeight: '900', fontSize: 15 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, borderRadius: 14, borderWidth: 1, backgroundColor: 'rgba(0,0,0,0.15)' },
  label: { color: colors.textMuted, fontWeight: '700', fontSize: 12, textTransform: 'uppercase' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
