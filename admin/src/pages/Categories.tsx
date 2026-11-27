import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Category } from '../api/types';
import { Modal, Spinner, StatusChip, useToast } from '../components/ui';
import { CategoryEditor } from '../components/CategoryEditor';
import { useIsAdmin } from '../components/auth';

/** Tüm oyunlarda geçerli (gameId = null) kategoriler */
export default function Categories() {
  const qc = useQueryClient();
  const toast = useToast();
  const isAdmin = useIsAdmin();
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['admin-categories'], queryFn: () => api<{ items: (Category & { game?: { name: string } })[] }>('/admin/categories') });
  const save = useMutation({
    mutationFn: (c: Partial<Category>) => {
      const { id, _count, gameId, slug, ...body } = c as Category;
      void _count; void gameId; void slug;
      return id ? api(`/admin/categories/${id}`, { method: 'PATCH', json: body }) : api('/admin/categories', { method: 'POST', json: { ...body, gameId: null } });
    },
    onSuccess: () => {
      toast('Kategori kaydedildi');
      qc.invalidateQueries({ queryKey: ['admin-categories'] });
      setEditing(null);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const global = data?.items.filter((c) => !c.gameId) ?? [];
  return (
    <>
      <div className="page-header">
        <div>
          <h1>Genel Kategoriler</h1>
          <div className="muted">Bu kategoriler tüm oyunlarda kullanılabilir. Oyuna özel kategoriler oyun sayfasından eklenir.</div>
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => setEditing({})}>+ Yeni kategori</button>}
      </div>
      {isLoading ? <Spinner /> : (
        <div className="grid grid-4">
          {global.map((c) => (
            <div key={c.id} className="card" style={{ opacity: c.isActive ? 1 : 0.5 }}>
              <div className="row"><h3 style={{ margin: 0 }}>{c.name}</h3><span className="spacer" /><StatusChip value={c.kind} /></div>
              <div className="muted small" style={{ margin: '6px 0 10px' }}>{c.icon} · {c._count?.listings ?? 0} ilan{c.hasUpgrade ? ' · upgrade' : ''}</div>
              <div className="row small">{c.fields.map((f) => <span key={f.key} className="chip">{f.label}{f.required ? '*' : ''}</span>)}</div>
              {isAdmin && <button className="btn btn-sm" style={{ marginTop: 12 }} onClick={() => setEditing(c)}>Düzenle</button>}
            </div>
          ))}
        </div>
      )}
      {editing && (
        <Modal title={editing.id ? 'Kategoriyi düzenle' : 'Yeni genel kategori'} onClose={() => setEditing(null)}>
          <CategoryEditor initial={editing} onSubmit={(c) => save.mutate(c)} busy={save.isPending} />
        </Modal>
      )}
    </>
  );
}
