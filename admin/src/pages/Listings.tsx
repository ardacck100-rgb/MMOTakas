import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Game, Listing } from '../api/types';
import { usePaged } from '../components/usePaged';
import { LoadMore, Modal, Spinner, StatusChip, UserCell, fmtDate, fmtMoney, useToast } from '../components/ui';

export default function Listings() {
  const qc = useQueryClient();
  const toast = useToast();
  const [filters, setFilters] = useState({ q: '', status: '', gameId: '' });
  const [removing, setRemoving] = useState<Listing | null>(null);
  const [reason, setReason] = useState('');
  const games = useQuery({ queryKey: ['admin-games'], queryFn: () => api<{ items: Game[] }>('/admin/games') });
  const list = usePaged<Listing>(['admin-listings'], '/admin/listings', filters);

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api(`/admin/listings/${id}`, { method: 'PATCH', json: body }),
    onSuccess: () => {
      toast('İlan güncellendi');
      qc.invalidateQueries({ queryKey: ['admin-listings'] });
      setRemoving(null);
      setReason('');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  return (
    <>
      <div className="page-header">
        <h1>İlan Yönetimi</h1>
        <button className="btn" onClick={() => setFilters({ ...filters, status: 'PENDING_REVIEW' })}>
          ⏳ Onay bekleyenler
        </button>
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Başlık veya ID ara…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} style={{ minWidth: 260 }} />
          <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">Tüm durumlar</option>
            {['PENDING_REVIEW', 'ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED', 'REMOVED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select value={filters.gameId} onChange={(e) => setFilters({ ...filters, gameId: e.target.value })}>
            <option value="">Tüm oyunlar</option>
            {games.data?.items.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        {list.isLoading ? (
          <Spinner />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>İlan</th>
                  <th>Oyun</th>
                  <th>Satıcı</th>
                  <th>Fiyat</th>
                  <th>Durum</th>
                  <th>Rapor</th>
                  <th>Tarih</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="row" style={{ flexWrap: 'nowrap' }}>
                        {l.media[0] ? <img className="thumb" src={l.media[0].thumbUrl ?? l.media[0].url} alt="" /> : <div className="thumb" />}
                        <div>
                          <div style={{ fontWeight: 600 }}>{l.isFeatured && '⭐ '}{l.title}</div>
                          <div className="muted small"><StatusChip value={l.type} /> {l.server?.name}</div>
                        </div>
                      </div>
                    </td>
                    <td><span className="dot" style={{ background: l.game.color }} /> {l.game.name}</td>
                    <td><UserCell user={l.seller} /></td>
                    <td>{fmtMoney(l.price, l.currency)}</td>
                    <td>
                      <StatusChip value={l.status} />
                      {l.removedReason && <div className="muted small">{l.removedReason}</div>}
                    </td>
                    <td>{l._count?.reports ? <span className="chip chip-danger">{l._count.reports}</span> : '—'}</td>
                    <td className="muted small">{fmtDate(l.createdAt)}</td>
                    <td>
                      <div className="row" style={{ flexWrap: 'nowrap' }}>
                        {l.status === 'PENDING_REVIEW' && (
                          <button className="btn btn-sm btn-success" onClick={() => update.mutate({ id: l.id, body: { status: 'ACTIVE' } })}>Onayla</button>
                        )}
                        <button className="btn btn-sm" title="Öne çıkar" onClick={() => update.mutate({ id: l.id, body: { isFeatured: !l.isFeatured } })}>
                          {l.isFeatured ? '☆' : '⭐'}
                        </button>
                        {l.status === 'REMOVED' ? (
                          <button className="btn btn-sm" onClick={() => update.mutate({ id: l.id, body: { status: 'ACTIVE' } })}>Geri yükle</button>
                        ) : (
                          <button className="btn btn-sm btn-danger" onClick={() => setRemoving(l)}>Kaldır</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!list.items.length && <div className="empty">İlan bulunamadı</div>}
          </div>
        )}
        <LoadMore hasMore={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
      </div>
      {removing && (
        <Modal title="İlanı kaldır" onClose={() => setRemoving(null)}>
          <div className="form">
            <p className="muted">"{removing.title}" yayından kaldırılacak ve satıcıya bildirim gönderilecek.</p>
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Sebep seç…</option>
              <option>Sahte / yanıltıcı ilan</option>
              <option>Kural dışı içerik</option>
              <option>Dolandırıcılık şüphesi</option>
              <option>Mükerrer ilan</option>
              <option>Yasaklı item / hizmet</option>
            </select>
            <input placeholder="veya özel sebep yazın" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button className="btn btn-danger" disabled={reason.length < 3} onClick={() => update.mutate({ id: removing.id, body: { status: 'REMOVED', removedReason: reason } })}>
              Kaldır
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
