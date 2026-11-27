import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Badge } from '../api/types';
import { Modal, Spinner, useToast } from '../components/ui';
import { useIsAdmin } from '../components/auth';

export default function Badges() {
  const qc = useQueryClient();
  const toast = useToast();
  const isAdmin = useIsAdmin();
  const [editing, setEditing] = useState<Partial<Badge> | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['badges'], queryFn: () => api<{ items: Badge[] }>('/admin/badges') });
  const save = useMutation({
    mutationFn: (b: Partial<Badge>) =>
      b.id
        ? api(`/admin/badges/${b.id}`, { method: 'PATCH', json: { name: b.name, description: b.description, icon: b.icon, color: b.color, sortOrder: b.sortOrder } })
        : api('/admin/badges', { method: 'POST', json: { code: b.code, name: b.name, description: b.description, icon: b.icon, color: b.color } }),
    onSuccess: () => {
      toast('Rozet kaydedildi');
      qc.invalidateQueries({ queryKey: ['badges'] });
      setEditing(null);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  return (
    <>
      <div className="page-header">
        <div>
          <h1>Rozetler & Başarımlar</h1>
          <div className="muted">"Otomatik" rozetler sistem tarafından koşullar sağlandığında verilir. Manuel rozetleri kullanıcı detayından verebilirsiniz.</div>
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => setEditing({ icon: 'shield-star', color: '#FFC107' })}>+ Yeni rozet</button>}
      </div>
      {isLoading ? <Spinner /> : (
        <div className="grid grid-4">
          {data?.items.map((b) => (
            <div key={b.id} className="card" style={{ borderLeft: `3px solid ${b.color}` }}>
              <div className="row">
                <h3 style={{ margin: 0, color: b.color }}>{b.name}</h3>
                <span className="spacer" />
                <span className={`chip ${b.isAuto ? 'chip-info' : 'chip-primary'}`}>{b.isAuto ? 'Otomatik' : 'Manuel'}</span>
              </div>
              <div className="small" style={{ margin: '8px 0' }}>{b.description}</div>
              <div className="muted small">{b.code} · {b.icon} · {b._count?.users ?? 0} kullanıcı</div>
              {isAdmin && <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setEditing(b)}>Düzenle</button>}
            </div>
          ))}
        </div>
      )}
      {editing && (
        <Modal title={editing.id ? 'Rozeti düzenle' : 'Yeni rozet'} onClose={() => setEditing(null)}>
          <form className="form" onSubmit={(e) => { e.preventDefault(); save.mutate(editing); }}>
            {!editing.id && <label>Kod (BÜYÜK_HARF)<input required pattern="[A-Z0-9_]{2,40}" value={editing.code ?? ''} onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })} /></label>}
            <label>Ad<input required value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
            <label>Açıklama<input required value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></label>
            <div className="form-row">
              <label>İkon (Material)<input value={editing.icon ?? ''} onChange={(e) => setEditing({ ...editing, icon: e.target.value })} /></label>
              <label>Renk<input type="color" value={editing.color} onChange={(e) => setEditing({ ...editing, color: e.target.value.toUpperCase() })} /></label>
            </div>
            <button className="btn btn-primary" disabled={save.isPending}>Kaydet</button>
          </form>
        </Modal>
      )}
    </>
  );
}
