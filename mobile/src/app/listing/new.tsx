import { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Switch } from 'react-native-paper';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { GlassCard } from '@/components/Glass';
import { Field } from '@/components/Field';
import { Chip, GradientButton, Loader } from '@/components/Common';
import { GameIcon } from '@/components/GameTile';
import { PressableScale } from '@/components/PressableScale';
import { useCatalogItems, useGame, useGames, useListing } from '@/api/hooks';
import { api, errorMessage, upload } from '@/api/client';
import type { FieldDef, Listing, ListingType, Media } from '@/api/types';
import { colors, rarityColors } from '@/theme';

type MediaDraft = Media & { uploading?: boolean; localUri?: string };

interface Draft {
  gameId?: string;
  gameSlug?: string;
  serverId?: string | null;
  categoryId?: string | null;
  itemId?: string | null;
  type: ListingType;
  title: string;
  description: string;
  upgradeLevel?: number | null;
  quantity: string;
  price: string;
  currency: 'TRY' | 'USD' | 'EUR';
  acceptsTrade: boolean;
  tradeWants: string;
  attributes: Record<string, string | number | boolean>;
  media: MediaDraft[];
}

const EMPTY: Draft = { type: 'SELL', title: '', description: '', quantity: '1', price: '', currency: 'TRY', acceptsTrade: false, tradeWants: '', attributes: {}, media: [] };

/** Çok adımlı ilan oluşturma / düzenleme sihirbazı. Kategori alanları sunucudan dinamik gelir. */
export default function CreateListing() {
  const { t } = useTranslation();
  const nav = useNavigation();
  const qc = useQueryClient();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const existing = useListing(edit);
  const [step, setStep] = useState(edit ? 2 : 1);
  const [d, setD] = useState<Draft>(EMPTY);
  const [itemQ, setItemQ] = useState('');
  const [busy, setBusy] = useState(false);
  const games = useGames();
  const game = useGame(d.gameSlug);
  const items = useCatalogItems(d.gameId, itemQ || undefined, d.categoryId ?? undefined);
  const category = useMemo(() => game.data?.categories?.find((c) => c.id === d.categoryId), [game.data, d.categoryId]);
  const set = (patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch }));

  useEffect(() => nav.setOptions({ title: edit ? t('create.editTitle') : t('create.title') }), [edit, nav, t]);

  // Düzenleme modunda formu doldur
  useEffect(() => {
    const l = existing.data;
    if (!l) return;
    setD({
      gameId: l.gameId,
      gameSlug: l.game.slug,
      serverId: l.serverId,
      categoryId: l.categoryId,
      itemId: l.itemId,
      type: l.type,
      title: l.title,
      description: l.description,
      upgradeLevel: l.upgradeLevel,
      quantity: String(l.quantity),
      price: l.price !== null ? String(l.price) : '',
      currency: l.currency as Draft['currency'],
      acceptsTrade: l.acceptsTrade,
      tradeWants: l.tradeWants ?? '',
      attributes: l.attributes ?? {},
      media: l.media,
    });
  }, [existing.data]);

  const pick = async (kind: 'image' | 'video') => {
    const imgCount = d.media.filter((m) => m.type === 'IMAGE').length;
    if (kind === 'video' && d.media.some((m) => m.type === 'VIDEO')) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: kind === 'image' ? ['images'] : ['videos'],
      allowsMultipleSelection: kind === 'image',
      selectionLimit: Math.max(1, 10 - imgCount),
      quality: 0.85,
      videoMaxDuration: 120,
    });
    if (res.canceled) return;
    for (const asset of res.assets) {
      const tmp: MediaDraft = { url: asset.uri, localUri: asset.uri, type: kind === 'image' ? 'IMAGE' : 'VIDEO', uploading: true };
      setD((p) => ({ ...p, media: [...p.media, tmp] }));
      try {
        const r = await upload(kind === 'image' ? 'listing-image' : 'listing-video', { uri: asset.uri, name: asset.fileName ?? undefined, mimeType: asset.mimeType ?? undefined });
        setD((p) => ({ ...p, media: p.media.map((m) => (m.localUri === asset.uri ? { url: r.url, thumbUrl: r.thumbUrl, type: r.type === 'VIDEO' ? 'VIDEO' : 'IMAGE', width: r.width, height: r.height } : m)) }));
      } catch (e) {
        setD((p) => ({ ...p, media: p.media.filter((m) => m.localUri !== asset.uri) }));
        Alert.alert(t('common.error'), errorMessage(e));
      }
    }
  };

  const submit = async () => {
    if (d.media.some((m) => m.uploading)) return Alert.alert(t('create.uploading'));
    setBusy(true);
    try {
      const body = {
        ...(edit ? {} : { gameId: d.gameId }),
        serverId: d.serverId ?? null,
        categoryId: d.categoryId ?? null,
        itemId: d.itemId ?? null,
        type: d.type,
        title: d.title,
        description: d.description,
        upgradeLevel: category?.hasUpgrade && d.upgradeLevel != null ? d.upgradeLevel : null,
        quantity: Math.max(1, parseInt(d.quantity, 10) || 1),
        price: d.price ? Math.round(Number(d.price.replace(',', '.')) * 100) / 100 : null,
        currency: d.currency,
        acceptsTrade: d.type === 'TRADE' ? true : d.acceptsTrade,
        tradeWants: d.tradeWants || null,
        attributes: d.attributes,
        media: d.media.map(({ url, thumbUrl, type, width, height }) => ({ url, thumbUrl: thumbUrl ?? undefined, type, width: width ?? undefined, height: height ?? undefined })),
      };
      const l = edit ? await api<Listing>(`/listings/${edit}`, { method: 'PATCH', body }) : await api<Listing>('/listings', { method: 'POST', body });
      qc.invalidateQueries({ queryKey: ['listings'] });
      qc.invalidateQueries({ queryKey: ['home'] });
      if (edit) qc.invalidateQueries({ queryKey: ['listing', edit] });
      Alert.alert('🎉', edit ? t('create.updated') : l.status === 'PENDING_REVIEW' ? t('create.pendingReview') : t('create.published'));
      router.replace(`/listing/${l.id}`);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (edit && existing.isLoading) return <Screen><Loader /></Screen>;

  const step2Valid = d.title.trim().length >= 3 && (!category || category.fields.every((f) => !f.required || (d.attributes[f.key] !== undefined && d.attributes[f.key] !== '')));
  const step3Valid = d.type !== 'SELL' || !!d.price || d.acceptsTrade;

  return (
    <Screen edges={['bottom']}>
      {/* Adım göstergesi */}
      <View style={styles.steps}>
        {[t('create.step1'), t('create.step2'), t('create.step3')].map((label, i) => (
          <View key={label} style={styles.stepItem}>
            <View style={[styles.stepDot, step > i && styles.stepDotActive]}>
              {step > i + 1 ? <MaterialCommunityIcons name="check" size={14} color="#fff" /> : <Text style={styles.stepNum}>{i + 1}</Text>}
            </View>
            <Text style={[styles.stepLabel, step === i + 1 && { color: colors.text }]}>{label}</Text>
          </View>
        ))}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {step === 1 && (
            <Animated.View entering={FadeInRight} style={{ gap: 12 }}>
              <Text style={styles.h}>{t('create.chooseGame')}</Text>
              <View style={styles.gameGrid}>
                {games.data?.map((g) => (
                  <PressableScale
                    key={g.id}
                    style={[styles.gameCard, d.gameId === g.id && { borderColor: g.color, backgroundColor: `${g.color}22` }]}
                    onPress={() => {
                      set({ gameId: g.id, gameSlug: g.slug, serverId: null, categoryId: null, itemId: null, attributes: {} });
                      setStep(2);
                    }}
                  >
                    <GameIcon game={g} size={44} />
                    <Text style={styles.gameName} numberOfLines={2}>{g.name}</Text>
                  </PressableScale>
                ))}
              </View>
              {games.isLoading && <Loader />}
            </Animated.View>
          )}

          {step === 2 && (
            <Animated.View entering={FadeInRight} style={{ gap: 14 }}>
              {!game.data ? <Loader /> : (
                <>
                  <Text style={styles.h}>{t('create.listingType')}</Text>
                  <View style={styles.wrap}>
                    {(['SELL', 'BUY', 'TRADE'] as const).map((ty) => (
                      <Chip key={ty} label={t(`listing.type.${ty}`)} selected={d.type === ty} onPress={() => set({ type: ty, acceptsTrade: ty === 'TRADE' ? true : d.acceptsTrade })} icon={ty === 'SELL' ? 'cash' : ty === 'BUY' ? 'magnify' : 'swap-horizontal'} />
                    ))}
                  </View>

                  {!!game.data.servers?.length && (
                    <>
                      <Text style={styles.h}>{t('create.chooseServer')}</Text>
                      <View style={styles.wrap}>
                        {game.data.servers.map((s) => <Chip key={s.id} label={s.name} selected={d.serverId === s.id} onPress={() => set({ serverId: d.serverId === s.id ? null : s.id })} />)}
                      </View>
                    </>
                  )}

                  <Text style={styles.h}>{t('create.chooseCategory')}</Text>
                  <View style={styles.wrap}>
                    {game.data.categories?.map((c) => (
                      <Chip key={c.id} label={c.name} icon={c.icon ?? undefined} selected={d.categoryId === c.id} onPress={() => set({ categoryId: c.id, attributes: {}, itemId: null })} />
                    ))}
                  </View>

                  {category?.kind === 'ITEM' && (
                    <GlassCard>
                      <Text style={styles.label}>{t('create.item')}</Text>
                      <Field dense placeholder={t('create.itemSearch')} value={itemQ} onChangeText={setItemQ} />
                      <View style={[styles.wrap, { marginTop: 10 }]}>
                        {items.data?.slice(0, 12).map((it) => (
                          <Chip
                            key={it.id}
                            label={it.name}
                            color={rarityColors[it.rarity]}
                            selected={d.itemId === it.id}
                            onPress={() => set({ itemId: d.itemId === it.id ? null : it.id, title: d.title || it.name })}
                          />
                        ))}
                      </View>
                    </GlassCard>
                  )}

                  {category?.hasUpgrade && (
                    <GlassCard>
                      <Text style={styles.label}>{t('listing.upgrade')}: {d.upgradeLevel != null ? `+${d.upgradeLevel}` : '—'}</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                        {Array.from({ length: 16 }, (_, i) => i).map((n) => (
                          <Chip key={n} label={`+${n}`} color={colors.gold} selected={d.upgradeLevel === n} onPress={() => set({ upgradeLevel: d.upgradeLevel === n ? null : n })} />
                        ))}
                      </ScrollView>
                    </GlassCard>
                  )}

                  <Field label={t('create.titleLabel')} placeholder={t('create.titlePlaceholder')} value={d.title} onChangeText={(v) => set({ title: v })} maxLength={90} />
                  <Field label={t('listing.description')} placeholder={t('create.descPlaceholder')} value={d.description} onChangeText={(v) => set({ description: v })} multiline numberOfLines={5} maxLength={3000} style={{ minHeight: 110, backgroundColor: 'rgba(0,0,0,0.25)' }} />
                  <Field label={t('listing.quantity')} value={d.quantity} onChangeText={(v) => set({ quantity: v.replace(/\D/g, '') })} keyboardType="number-pad" />

                  {/* Dinamik kategori alanları */}
                  {category?.fields.map((f) => <DynamicField key={f.key} def={f} value={d.attributes[f.key]} onChange={(v) => set({ attributes: { ...d.attributes, [f.key]: v } })} />)}

                  <GradientButton title={t('common.next')} icon="arrow-right" onPress={() => setStep(3)} disabled={!step2Valid} />
                  {!edit && <Text style={styles.back} onPress={() => setStep(1)}>← {t('common.back')}</Text>}
                </>
              )}
            </Animated.View>
          )}

          {step === 3 && (
            <Animated.View entering={FadeInRight} style={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 2 }}>
                  <Field label={t('create.price')} value={d.price} onChangeText={(v) => set({ price: v.replace(/[^\d.,]/g, '') })} keyboardType="decimal-pad" />
                </View>
                <View style={{ flex: 1, justifyContent: 'center', gap: 6 }}>
                  <View style={styles.wrap}>
                    {(['TRY', 'USD', 'EUR'] as const).map((c) => <Chip key={c} label={c} selected={d.currency === c} onPress={() => set({ currency: c })} />)}
                  </View>
                </View>
              </View>
              <GlassCard>
                <View style={styles.switchRow}>
                  <Text style={styles.switchText}>{t('create.acceptsTrade')}</Text>
                  <Switch value={d.type === 'TRADE' || d.acceptsTrade} disabled={d.type === 'TRADE'} onValueChange={(v) => set({ acceptsTrade: v })} color={colors.primary} />
                </View>
                {(d.acceptsTrade || d.type === 'TRADE') && <Field dense placeholder={t('create.tradeWantsPlaceholder')} value={d.tradeWants} onChangeText={(v) => set({ tradeWants: v })} maxLength={200} />}
              </GlassCard>

              <Text style={styles.h}>{t('create.media')}</Text>
              <Text style={styles.hint}>{t('create.maxMedia')}</Text>
              <View style={styles.mediaGrid}>
                {d.media.map((m, i) => (
                  <Animated.View key={m.url + i} entering={FadeIn} style={styles.mediaItem}>
                    {m.type === 'VIDEO' ? (
                      <View style={[styles.mediaThumb, styles.videoThumb]}><MaterialCommunityIcons name="play-circle" size={34} color="#fff" /></View>
                    ) : (
                      <Image source={{ uri: m.thumbUrl ?? m.url }} style={styles.mediaThumb} contentFit="cover" />
                    )}
                    {m.uploading ? (
                      <View style={styles.mediaOverlay}><ActivityIndicator color="#fff" /></View>
                    ) : (
                      <PressableScale style={styles.mediaRemove} onPress={() => set({ media: d.media.filter((_, j) => j !== i) })}>
                        <MaterialCommunityIcons name="close" size={14} color="#fff" />
                      </PressableScale>
                    )}
                    {i === 0 && <Text style={styles.cover}>Kapak</Text>}
                  </Animated.View>
                ))}
                {d.media.filter((m) => m.type === 'IMAGE').length < 10 && (
                  <PressableScale style={[styles.mediaItem, styles.addMedia]} onPress={() => pick('image')}>
                    <MaterialCommunityIcons name="image-plus" size={26} color={colors.primaryLight} />
                    <Text style={styles.addText}>{t('create.addPhoto')}</Text>
                  </PressableScale>
                )}
                {!d.media.some((m) => m.type === 'VIDEO') && (
                  <PressableScale style={[styles.mediaItem, styles.addMedia]} onPress={() => pick('video')}>
                    <MaterialCommunityIcons name="video-plus" size={26} color={colors.accent} />
                    <Text style={styles.addText}>{t('create.addVideo')}</Text>
                  </PressableScale>
                )}
              </View>

              <GradientButton title={edit ? t('common.save') : t('create.publish')} icon="rocket-launch" onPress={submit} loading={busy} disabled={!step3Valid} colorsOverride={['#7C4DFF', '#00B8D4']} />
              <Text style={styles.back} onPress={() => setStep(2)}>← {t('common.back')}</Text>
            </Animated.View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function DynamicField({ def, value, onChange }: { def: FieldDef; value: unknown; onChange: (v: string | number | boolean) => void }) {
  const label = `${def.label}${def.required ? ' *' : ''}${def.unit ? ` (${def.unit})` : ''}`;
  if (def.type === 'boolean')
    return (
      <View style={styles.switchRow}>
        <Text style={styles.switchText}>{label}</Text>
        <Switch value={value === true} onValueChange={onChange} color={colors.primary} />
      </View>
    );
  if (def.type === 'select')
    return (
      <View style={{ gap: 8 }}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.wrap}>{def.options?.map((o) => <Chip key={o} label={o} selected={value === o} onPress={() => onChange(o)} />)}</View>
      </View>
    );
  return (
    <Field
      label={label}
      value={value === undefined ? '' : String(value)}
      keyboardType={def.type === 'number' ? 'number-pad' : 'default'}
      onChangeText={(v) => onChange(def.type === 'number' ? (v === '' ? '' : Number(v.replace(/\D/g, ''))) as number : v)}
      hint={def.type === 'number' && (def.min !== undefined || def.max !== undefined) ? `${def.min ?? ''} – ${def.max ?? ''}` : undefined}
    />
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder },
  stepItem: { alignItems: 'center', gap: 4 },
  stepDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassStrong },
  stepDotActive: { backgroundColor: colors.primary },
  stepNum: { color: '#fff', fontWeight: '800', fontSize: 12 },
  stepLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  h: { color: colors.text, fontWeight: '800', fontSize: 17 },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: -8 },
  label: { color: colors.textMuted, fontWeight: '700', fontSize: 13, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gameGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gameCard: { width: '31%', alignItems: 'center', gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass },
  gameName: { color: colors.text, fontWeight: '700', fontSize: 12, textAlign: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  switchText: { color: colors.text, fontWeight: '600', flex: 1 },
  mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  mediaItem: { width: 96, height: 96, borderRadius: 14, overflow: 'hidden' },
  mediaThumb: { width: '100%', height: '100%' },
  videoThumb: { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  mediaOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  mediaRemove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  cover: { position: 'absolute', bottom: 0, left: 0, right: 0, textAlign: 'center', backgroundColor: 'rgba(124,77,255,0.85)', color: '#fff', fontSize: 10, fontWeight: '800', paddingVertical: 2 },
  addMedia: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.glass },
  addText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  back: { color: colors.textMuted, textAlign: 'center', padding: 6 },
});
