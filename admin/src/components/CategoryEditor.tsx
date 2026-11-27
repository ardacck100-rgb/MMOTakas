import { useState } from 'react';
import type { Category, FieldDef } from '../api/types';

const EMPTY_FIELD: FieldDef = { key: '', label: '', type: 'text', required: false };

/**
 * Kategori + dinamik ilan alanı düzenleyici.
 * Burada tanımlanan alanlar mobil uygulamadaki "ilan oluştur" formunda otomatik olarak belirir.
 */
export function CategoryEditor({ initial, onSubmit, busy }: { initial?: Partial<Category>; onSubmit: (c: Partial<Category>) => void; busy?: boolean }) {
  const [c, setC] = useState<Partial<Category>>({ kind: 'ITEM', icon: 'sword', hasUpgrade: false, fields: [], isActive: true, sortOrder: 0, ...initial });
  const fields = c.fields ?? [];
  const setField = (i: number, patch: Partial<FieldDef>) => setC({ ...c, fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          ...c,
          fields: fields.map((f) => ({
            ...f,
            options: f.type === 'select' ? (f.options ?? []).filter(Boolean) : undefined,
            min: f.type === 'number' && f.min !== undefined && !Number.isNaN(f.min) ? f.min : undefined,
            max: f.type === 'number' && f.max !== undefined && !Number.isNaN(f.max) ? f.max : undefined,
          })),
        });
      }}
    >
      <div className="form-row">
        <label>Ad<input required value={c.name ?? ''} onChange={(e) => setC({ ...c, name: e.target.value })} /></label>
        <label>Tür
          <select value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value as Category['kind'] })}>
            <option value="ITEM">Item</option>
            <option value="CURRENCY">Oyun parası</option>
            <option value="ACCOUNT">Hesap</option>
            <option value="SERVICE">Hizmet</option>
            <option value="OTHER">Diğer</option>
          </select>
        </label>
        <label>İkon (Material)<input value={c.icon ?? ''} onChange={(e) => setC({ ...c, icon: e.target.value })} placeholder="sword, cash, account-key…" /></label>
        <label>Sıra<input type="number" value={c.sortOrder ?? 0} onChange={(e) => setC({ ...c, sortOrder: Number(e.target.value) })} /></label>
      </div>
      <div className="row">
        <label className="inline"><input type="checkbox" checked={!!c.hasUpgrade} onChange={(e) => setC({ ...c, hasUpgrade: e.target.checked })} /> Upgrade seviyesi var (+7, +8…)</label>
        <label className="inline"><input type="checkbox" checked={c.isActive !== false} onChange={(e) => setC({ ...c, isActive: e.target.checked })} /> Aktif</label>
      </div>

      <div>
        <div className="row" style={{ marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>Dinamik ilan alanları</h3>
          <span className="spacer" />
          <button type="button" className="btn btn-sm" onClick={() => setC({ ...c, fields: [...fields, { ...EMPTY_FIELD }] })}>+ Alan ekle</button>
        </div>
        <div className="grid" style={{ gap: 8 }}>
          {fields.map((f, i) => (
            <div key={i} className="field-row">
              <input placeholder="anahtar (charLevel)" value={f.key} onChange={(e) => setField(i, { key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} required />
              <input placeholder="Etiket (Karakter seviyesi)" value={f.label} onChange={(e) => setField(i, { label: e.target.value })} required />
              <select value={f.type} onChange={(e) => setField(i, { type: e.target.value as FieldDef['type'] })}>
                <option value="text">Metin</option>
                <option value="number">Sayı</option>
                <option value="select">Seçim</option>
                <option value="boolean">Evet/Hayır</option>
              </select>
              {f.type === 'select' ? (
                <input placeholder="Seçenekler (virgülle)" value={(f.options ?? []).join(',')} onChange={(e) => setField(i, { options: e.target.value.split(',').map((s) => s.trimStart()) })} />
              ) : f.type === 'number' ? (
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input type="number" placeholder="min" value={f.min ?? ''} onChange={(e) => setField(i, { min: e.target.value === '' ? undefined : Number(e.target.value) })} style={{ width: '50%' }} />
                  <input type="number" placeholder="max" value={f.max ?? ''} onChange={(e) => setField(i, { max: e.target.value === '' ? undefined : Number(e.target.value) })} style={{ width: '50%' }} />
                </div>
              ) : (
                <span className="muted small">—</span>
              )}
              <label className="inline small"><input type="checkbox" checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked })} /> Zorunlu</label>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setC({ ...c, fields: fields.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          {!fields.length && <div className="muted small">Bu kategoride ek alan yok. Örn. hesap kategorisi için "Karakter seviyesi", "Sınıf" ekleyebilirsiniz.</div>}
        </div>
      </div>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
    </form>
  );
}
