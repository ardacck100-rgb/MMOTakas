import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Modal, Portal, Switch } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import type { ListingFilters } from '@/api/hooks';
import { useGame, useGames } from '@/api/hooks';
import { colors } from '@/theme';
import { Chip, GradientButton } from './Common';
import { Field } from './Field';

/** Gelişmiş arama filtreleri: oyun, sunucu, tür, takas, fiyat aralığı, sıralama */
export function FilterSheet({ visible, value, onClose, onApply }: { visible: boolean; value: ListingFilters & { gameSlug?: string }; onClose: () => void; onApply: (f: ListingFilters & { gameSlug?: string }) => void }) {
  const { t } = useTranslation();
  const [f, setF] = useState(value);
  const games = useGames();
  const game = useGame(f.gameSlug);
  useEffect(() => {
    if (visible) setF(value);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onClose} contentContainerStyle={styles.sheet}>
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>{t('common.filters')}</Text>

          <Text style={styles.label}>{t('search.game')}</Text>
          <View style={styles.wrap}>
            <Chip label={t('common.all')} selected={!f.gameId} onPress={() => set({ gameId: undefined, gameSlug: undefined, serverId: undefined })} />
            {games.data?.map((g) => (
              <Chip key={g.id} label={g.shortName ?? g.name} color={g.color} selected={f.gameId === g.id} onPress={() => set({ gameId: g.id, gameSlug: g.slug, serverId: undefined })} />
            ))}
          </View>

          {!!game.data?.servers?.length && f.gameId && (
            <>
              <Text style={styles.label}>{t('search.server')}</Text>
              <View style={styles.wrap}>
                <Chip label={t('game.allServers')} selected={!f.serverId} onPress={() => set({ serverId: undefined })} />
                {game.data.servers.map((s) => (
                  <Chip key={s.id} label={s.name} selected={f.serverId === s.id} onPress={() => set({ serverId: s.id })} />
                ))}
              </View>
            </>
          )}

          <Text style={styles.label}>{t('search.type')}</Text>
          <View style={styles.wrap}>
            <Chip label={t('common.all')} selected={!f.type} onPress={() => set({ type: undefined })} />
            {(['SELL', 'BUY', 'TRADE'] as const).map((ty) => (
              <Chip key={ty} label={t(`listing.type.${ty}`)} selected={f.type === ty} onPress={() => set({ type: ty })} />
            ))}
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>{t('search.tradeOnly')}</Text>
            <Switch value={!!f.acceptsTrade} onValueChange={(v) => set({ acceptsTrade: v || undefined })} color={colors.primary} />
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label={t('search.minPrice')} keyboardType="numeric" value={f.minPrice?.toString() ?? ''} onChangeText={(v) => set({ minPrice: v ? Number(v.replace(',', '.')) || undefined : undefined })} dense />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={t('search.maxPrice')} keyboardType="numeric" value={f.maxPrice?.toString() ?? ''} onChangeText={(v) => set({ maxPrice: v ? Number(v.replace(',', '.')) || undefined : undefined })} dense />
            </View>
          </View>

          <Text style={styles.label}>{t('search.sort')}</Text>
          <View style={styles.wrap}>
            {(['newest', 'price_asc', 'price_desc', 'popular'] as const).map((s) => (
              <Chip key={s} label={t(`search.sorts.${s}`)} selected={(f.sort ?? 'newest') === s} onPress={() => set({ sort: s })} />
            ))}
          </View>
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <GradientButton title={t('common.reset')} colorsOverride={['#2A2F55', '#1E2342']} onPress={() => onApply({ q: value.q, sort: 'newest' })} />
          </View>
          <View style={{ flex: 2 }}>
            <GradientButton title={t('common.apply')} icon="check" onPress={() => onApply(f)} />
          </View>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.bg2, margin: 12, marginTop: 'auto', borderRadius: 24, padding: 18, maxHeight: '88%', borderWidth: 1, borderColor: colors.glassBorder },
  title: { color: colors.text, fontWeight: '900', fontSize: 20 },
  label: { color: colors.textMuted, fontWeight: '700', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { color: colors.text, fontWeight: '600' },
});
