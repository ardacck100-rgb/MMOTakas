import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Game } from '../api/types';
import { Modal, Spinner, useToast } from '../components/ui';
import { useIsAdmin } from '../components/auth';
import { GameForm } from './GameForm';

export default function Games() {
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const isAdmin = useIsAdmin();
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['admin-games'], queryFn: () => api<{ items: Game[] }>('/admin/games') });

  const create = useMutation({
    mutationFn: (g: Partial<Game>) => api<Game>('/admin/games', { method: 'POST', json: g }),
    onSuccess: (g) => {
      toast(`${g.name} eklendi — şimdi sunucu ve kategori ekleyin`);
      qc.invalidateQueries({ queryKey: ['admin-games'] });
      nav(`/games/${g.id}`);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Oyunlar & Sunucular</h1>
          <div className="muted">Yeni MMORPG eklemek için uygulama güncellemesi gerekmez — buradan eklenen oyun anında mobilde görünür.</div>
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => setCreating(true)}>+ Yeni oyun</button>}
      </div>
      {isLoading ? (
        <Spinner />
      ) : (
        <div className="grid grid-4">
          {data?.items.map((g) => (
            <Link key={g.id} to={`/games/${g.id}`} className="card" style={{ color: 'inherit', borderTop: `3px solid ${g.color}`, opacity: g.isActive ? 1 : 0.5 }}>
              <div className="row" style={{ marginBottom: 10 }}>
                {g.iconUrl ? <img src={g.iconUrl} className="thumb" alt="" /> : <span className="avatar" style={{ background: g.color, width: 44, height: 44, borderRadius: 10 }}>{g.shortName ?? g.name[0]}</span>}
                <div>
                  <div style={{ fontWeight: 700 }}>{g.name}</div>
                  <div className="muted small">/{g.slug} {!g.isActive && '· pasif'}</div>
                </div>
              </div>
              <div className="row small muted">
                <span>🖥️ {g._count?.servers} sunucu</span>
                <span>🗂️ {g._count?.categories} kategori</span>
                <span>⚔️ {g._count?.items} item</span>
                <span>🏷️ {g.listingCount} ilan</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      {creating && (
        <Modal title="Yeni oyun" onClose={() => setCreating(false)}>
          <GameForm onSubmit={(g) => create.mutate(g)} busy={create.isPending} />
        </Modal>
      )}
    </>
  );
}
