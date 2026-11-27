import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import type { Category, Game, Item, Server } from '../api/types';
import { Modal, Spinner, StatusChip, useToast } from '../components/ui';
import { CategoryEditor } from '../components/CategoryEditor';
import { useIsAdmin } from '../components/auth';
import { GameForm } from './GameForm';

type Tab = 'servers' | 'categories' | 'items' | 'settings';

export default function GameDetail() {
  const { id = '' } = useParams();
  const [tab, setTab] = useState<Tab>('servers');
  const { data: game, isLoading } = useQuery({ queryKey: ['admin-game', id], queryFn: () => api<Game>(`/admin/games/${id}`) });
  if (isLoading || !game) return <Spinner />;
  return (
    <>
      <div className="page-header">
        <div className="row">
          <Link to="/games" className="btn btn-ghost btn-sm">← Oyunlar</Link>
          <span className="dot" style={{ background: game.color, width: 14, height: 14 }} />
          <h1 style={{ margin: 0 }}>{game.name}</h1>
          {!game.isActive && <span className="chip chip-warning">Pasif</span>}
        </div>
      </div>
      <div className="tabs">
        {([['servers', `🖥️ Sunucular (${game.servers?.length})`], ['categories', `🗂️ Kategoriler (${game.categories?.length})`], ['items', '⚔️ Item kataloğu'], ['settings', '⚙️ Ayarlar']] as [Tab, string][]).map(([t, l]) => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{l}</button>
        ))}
      </div>
      {tab === 'servers' && <ServersTab game={game} />}
      {tab === 'categories' && <CategoriesTab game={game} />}
      {tab === 'items' && <ItemsTab game={game} />}
      {tab === 'settings' && <SettingsTab game={game} />}
    </>
  );
}

function useRun(keys: unknown[][]) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => {
      toast('Kaydedildi');
      keys.forEach((k) => qc.invalidateQueries({ queryKey: k }));
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
}

function ServersTab({ game }: { game: Game }) {
  const isAdmin = useIsAdmin();
  const run = useRun([['admin-game', game.id], ['admin-games']]);
  const [form, setForm] = useState({ name: '', region: '' });
  const [bulk, setBulk] = useState('');
  return (
    <div className="grid grid-2">
      <div className="card">
        <h2>Sunucular</h2>
        <table>
          <thead><tr><th>Ad</th><th>Bölge</th><th>İlan</th><th>Durum</th><th></th></tr></thead>
          <tbody>
            {game.servers?.map((s: Server) => (
              <tr key={s.id}>
                <td>{s.name}<div className="muted small">{s.slug}</div></td>
                <td>{s.region ?? '—'}</td>
                <td>{s._count?.listings ?? 0}</td>
                <td>{s.isActive ? <span className="chip chip-success">Aktif</span> : <span className="chip">Pasif</span>}</td>
                <td className="row" style={{ flexWrap: 'nowrap' }}>
                  {isAdmin && (
                    <>
                      <button className="btn btn-sm" onClick={() => run.mutate(() => api(`/admin/servers/${s.id}`, { method: 'PATCH', json: { isActive: !s.isActive } }))}>{s.isActive ? 'Pasifleştir' : 'Aktifleştir'}</button>
                      <button className="btn btn-sm btn-danger" onClick={() => confirm(`${s.name} silinsin mi?`) && run.mutate(() => api(`/admin/servers/${s.id}`, { method: 'DELETE' }))}>✕</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!game.servers?.length && <div className="empty">Henüz sunucu yok</div>}
      </div>
      {isAdmin && (
        <div className="grid" style={{ alignContent: 'start' }}>
          <form className="card form" onSubmit={(e) => { e.preventDefault(); run.mutate(() => api(`/admin/games/${game.id}/servers`, { method: 'POST', json: { name: form.name, region: form.region || null } })); setForm({ name: '', region: '' }); }}>
            <h2>Sunucu ekle</h2>
            <div className="form-row">
              <label>Ad<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label>Bölge<input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} placeholder="TR, EU…" /></label>
            </div>
            <button className="btn btn-primary">Ekle</button>
          </form>
          <form className="card form" onSubmit={(e) => { e.preventDefault(); const names = bulk.split('\n').map((s) => s.trim()).filter(Boolean); run.mutate(() => api(`/admin/games/${game.id}/servers/bulk`, { method: 'POST', json: { names } })); setBulk(''); }}>
            <h2>Toplu ekle</h2>
            <textarea placeholder={'Her satıra bir sunucu\nZero\nPandora\nAgartha'} value={bulk} onChange={(e) => setBulk(e.target.value)} rows={6} />
            <button className="btn">Toplu ekle</button>
          </form>
        </div>
      )}
    </div>
  );
}

function CategoriesTab({ game }: { game: Game }) {
  const isAdmin = useIsAdmin();
  const run = useRun([['admin-game', game.id]]);
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const save = (c: Partial<Category>) => {
    const { id, _count, gameId, slug, ...body } = c as Category;
    void _count; void gameId; void slug;
    run.mutate(() => (id ? api(`/admin/categories/${id}`, { method: 'PATCH', json: body }) : api('/admin/categories', { method: 'POST', json: { ...body, gameId: game.id } })), { onSuccess: () => setEditing(null) });
  };
  const all = [...(game.categories ?? []), ...(game.globalCategories ?? [])];
  return (
    <div className="card">
      <div className="row" style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Kategoriler</h2>
        <span className="muted small">Genel kategoriler tüm oyunlarda geçerlidir ve "Genel Kategoriler" sayfasından düzenlenir.</span>
        <span className="spacer" />
        {isAdmin && <button className="btn btn-primary" onClick={() => setEditing({})}>+ Oyuna özel kategori</button>}
      </div>
      <table>
        <thead><tr><th>Kategori</th><th>Tür</th><th>Kapsam</th><th>Dinamik alanlar</th><th>İlan</th><th></th></tr></thead>
        <tbody>
          {all.map((c) => (
            <tr key={c.id} style={{ opacity: c.isActive ? 1 : 0.5 }}>
              <td style={{ fontWeight: 600 }}>{c.name}<div className="muted small">{c.icon} · {c.slug}{c.hasUpgrade ? ' · upgrade' : ''}</div></td>
              <td><StatusChip value={c.kind} /></td>
              <td>{c.gameId ? <span className="chip chip-primary">Bu oyun</span> : <span className="chip">Genel</span>}</td>
              <td className="small">{c.fields.length ? c.fields.map((f) => f.label).join(', ') : '—'}</td>
              <td>{c._count?.listings ?? '—'}</td>
              <td>{isAdmin && c.gameId && <button className="btn btn-sm" onClick={() => setEditing(c)}>Düzenle</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && (
        <Modal title={editing.id ? 'Kategoriyi düzenle' : 'Yeni kategori'} onClose={() => setEditing(null)}>
          <CategoryEditor initial={editing} onSubmit={save} busy={run.isPending} />
        </Modal>
      )}
    </div>
  );
}

function ItemsTab({ game }: { game: Game }) {
  const isAdmin = useIsAdmin();
  const [q, setQ] = useState('');
  const items = useQuery({ queryKey: ['admin-items', game.id, q], queryFn: () => api<{ items: Item[] }>(`/admin/games/${game.id}/items${qs({ q })}`) });
  const run = useRun([['admin-items', game.id], ['admin-games']]);
  const [form, setForm] = useState({ name: '', categoryId: '', rarity: 'COMMON', maxUpgrade: '' });
  const cats = [...(game.categories ?? []), ...(game.globalCategories ?? [])];
  return (
    <div className="grid grid-2">
      <div className="card">
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>Item kataloğu</h2>
          <span className="spacer" />
          <input placeholder="Ara…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <table>
          <thead><tr><th>Item</th><th>Kategori</th><th>Nadirlik</th><th>Max +</th><th>İlan</th><th></th></tr></thead>
          <tbody>
            {items.data?.items.map((it) => (
              <tr key={it.id}>
                <td style={{ fontWeight: 600 }}>{it.name}</td>
                <td className="small">{it.category?.name ?? '—'}</td>
                <td><span className="chip">{it.rarity}</span></td>
                <td>{it.maxUpgrade ?? '—'}</td>
                <td>{it._count?.listings ?? 0}</td>
                <td>{isAdmin && <button className="btn btn-sm btn-danger" onClick={() => confirm('Silinsin mi?') && run.mutate(() => api(`/admin/items/${it.id}`, { method: 'DELETE' }))}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.data?.items.length && <div className="empty">Item yok</div>}
      </div>
      {isAdmin && (
        <form className="card form" style={{ alignSelf: 'start' }} onSubmit={(e) => {
          e.preventDefault();
          run.mutate(() => api(`/admin/games/${game.id}/items`, { method: 'POST', json: { name: form.name, categoryId: form.categoryId || null, rarity: form.rarity, maxUpgrade: form.maxUpgrade ? Number(form.maxUpgrade) : null } }));
          setForm({ ...form, name: '' });
        }}>
          <h2>Item ekle</h2>
          <label>Ad<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <div className="form-row">
            <label>Kategori
              <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">—</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Nadirlik
              <select value={form.rarity} onChange={(e) => setForm({ ...form, rarity: e.target.value })}>
                {['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'].map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
            <label>Max upgrade<input type="number" min={0} max={30} value={form.maxUpgrade} onChange={(e) => setForm({ ...form, maxUpgrade: e.target.value })} /></label>
          </div>
          <button className="btn btn-primary">Ekle</button>
        </form>
      )}
    </div>
  );
}

function SettingsTab({ game }: { game: Game }) {
  const isAdmin = useIsAdmin();
  const run = useRun([['admin-game', game.id], ['admin-games']]);
  if (!isAdmin) return <div className="card muted">Oyun ayarlarını sadece admin düzenleyebilir.</div>;
  return (
    <div className="card" style={{ maxWidth: 720 }}>
      <GameForm initial={game} busy={run.isPending} onSubmit={(g) => run.mutate(() => api(`/admin/games/${game.id}`, { method: 'PATCH', json: g }))} />
    </div>
  );
}
