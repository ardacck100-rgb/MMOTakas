import { useState } from 'react';
import type { Game } from '../api/types';
import { uploadFile } from '../api/client';
import { useToast } from '../components/ui';

export function GameForm({ initial, onSubmit, busy }: { initial?: Partial<Game>; onSubmit: (g: Partial<Game>) => void; busy?: boolean }) {
  const toast = useToast();
  const [g, setG] = useState<Partial<Game>>({ color: '#7C4DFF', isActive: true, sortOrder: 0, ...initial });
  const upload = async (field: 'iconUrl' | 'coverUrl', file?: File) => {
    if (!file) return;
    try {
      const r = await uploadFile('listing-image', file);
      setG((p) => ({ ...p, [field]: r.url }));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const clean = (v?: string | null) => (v ? v : null);
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          name: g.name,
          shortName: clean(g.shortName),
          description: clean(g.description),
          color: g.color,
          currencyName: clean(g.currencyName),
          iconUrl: clean(g.iconUrl),
          coverUrl: clean(g.coverUrl),
          isActive: g.isActive,
          sortOrder: g.sortOrder,
          ...(initial ? {} : g.slug ? { slug: g.slug } : {}),
        });
      }}
    >
      <div className="form-row">
        <label>Oyun adı<input required value={g.name ?? ''} onChange={(e) => setG({ ...g, name: e.target.value })} /></label>
        <label>Kısa ad<input value={g.shortName ?? ''} onChange={(e) => setG({ ...g, shortName: e.target.value })} placeholder="KO, MT2…" /></label>
      </div>
      <div className="form-row">
        <label>Oyun parası adı<input value={g.currencyName ?? ''} onChange={(e) => setG({ ...g, currencyName: e.target.value })} placeholder="Gold, Yang…" /></label>
        <label>Tema rengi
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input type="color" value={g.color} onChange={(e) => setG({ ...g, color: e.target.value.toUpperCase() })} style={{ width: 48, padding: 2 }} />
            <input value={g.color} onChange={(e) => setG({ ...g, color: e.target.value })} />
          </div>
        </label>
        <label>Sıra<input type="number" value={g.sortOrder ?? 0} onChange={(e) => setG({ ...g, sortOrder: Number(e.target.value) })} /></label>
      </div>
      <label>Açıklama<textarea value={g.description ?? ''} onChange={(e) => setG({ ...g, description: e.target.value })} /></label>
      <div className="form-row">
        <label>İkon {g.iconUrl && <img src={g.iconUrl} className="thumb" alt="" />}<input type="file" accept="image/*" onChange={(e) => upload('iconUrl', e.target.files?.[0])} /></label>
        <label>Kapak görseli {g.coverUrl && <img src={g.coverUrl} className="thumb" alt="" />}<input type="file" accept="image/*" onChange={(e) => upload('coverUrl', e.target.files?.[0])} /></label>
      </div>
      <label className="inline"><input type="checkbox" checked={g.isActive !== false} onChange={(e) => setG({ ...g, isActive: e.target.checked })} /> Aktif (uygulamada görünür)</label>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
    </form>
  );
}
