import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { AdminUser, Badge } from '../api/types';
import { usePaged } from '../components/usePaged';
import { Drawer, LoadMore, Spinner, StatusChip, TrustBadge, UserCell, fmtDate, useToast } from '../components/ui';
import { useIsAdmin } from '../components/auth';

export default function Users() {
  const [filters, setFilters] = useState({ q: '', status: '', role: '' });
  const [selected, setSelected] = useState<string | null>(null);
  const list = usePaged<AdminUser>(['admin-users'], '/admin/users', filters);

  return (
    <>
      <div className="page-header">
        <h1>Kullanıcı Yönetimi</h1>
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Kullanıcı adı, e-posta veya ID ara…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} style={{ minWidth: 280 }} />
          <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">Tüm durumlar</option>
            <option value="ACTIVE">Aktif</option>
            <option value="SUSPENDED">Askıda</option>
            <option value="BANNED">Yasaklı</option>
          </select>
          <select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}>
            <option value="">Tüm roller</option>
            <option value="USER">Üye</option>
            <option value="MODERATOR">Moderatör</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>
        {list.isLoading ? (
          <Spinner />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kullanıcı</th>
                  <th>Durum</th>
                  <th>Güven</th>
                  <th>Seviye</th>
                  <th>Puan</th>
                  <th>İşlem</th>
                  <th>Doğrulama</th>
                  <th>Rapor</th>
                  <th>Kayıt</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((u) => (
                  <tr key={u.id} onClick={() => setSelected(u.id)} style={{ cursor: 'pointer' }}>
                    <td><UserCell user={u} /></td>
                    <td className="row">
                      <StatusChip value={u.status} />
                      {u.role !== 'USER' && <StatusChip value={u.role} />}
                    </td>
                    <td><TrustBadge score={u.trustScore} /></td>
                    <td>{u.level}</td>
                    <td>{u.ratingCount ? `${u.ratingAvg.toFixed(1)} ⭐ (${u.ratingCount})` : '—'}</td>
                    <td>{u.completedTrades}</td>
                    <td className="small">
                      {u.emailVerifiedAt ? '📧' : ''} {u.phoneVerifiedAt ? '📱' : ''} {u.isVerified ? '✔️' : ''}
                    </td>
                    <td>{u._count?.reportsAgainst ? <span className="chip chip-danger">{u._count.reportsAgainst}</span> : '—'}</td>
                    <td className="muted small">{fmtDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!list.items.length && <div className="empty">Kullanıcı bulunamadı</div>}
          </div>
        )}
        <LoadMore hasMore={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
      </div>
      {selected && <UserDrawer id={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

interface UserDetail extends AdminUser {
  bio?: string | null;
  bans: { id: string; reason: string; expiresAt: string | null; liftedAt: string | null; createdAt: string; issuedBy?: { username: string } | null }[];
  reportsAgainst: { id: string; type: string; status: string; reason: string; createdAt: string; reporter: { username: string } }[];
  badges: { badge: Badge }[];
  sessions: { id: string; ip?: string; userAgent?: string; createdAt: string }[];
  _count: { listings: number; reviewsReceived: number; offersSent: number; tradesA: number; tradesB: number } & AdminUser['_count'];
}

function UserDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const isAdmin = useIsAdmin();
  const { data: u } = useQuery({ queryKey: ['admin-user', id], queryFn: () => api<UserDetail>(`/admin/users/${id}`) });
  const badges = useQuery({ queryKey: ['badges'], queryFn: () => api<{ items: Badge[] }>('/admin/badges') });
  const [ban, setBan] = useState({ reason: '', days: '' });
  const [badgeId, setBadgeId] = useState('');

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-user', id] });
    qc.invalidateQueries({ queryKey: ['admin-users'] });
  };
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => {
      toast('İşlem başarılı');
      refresh();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  if (!u) return <Drawer title="Kullanıcı" onClose={onClose}><Spinner /></Drawer>;
  const activeBan = u.bans.find((b) => !b.liftedAt);

  return (
    <Drawer title={<UserCell user={u} />} onClose={onClose}>
      <div className="grid" style={{ gap: 14 }}>
        <div className="row">
          <StatusChip value={u.status} />
          <StatusChip value={u.role} />
          <span className="chip">Güven <TrustBadge score={u.trustScore} /></span>
          <span className="chip">Seviye {u.level}</span>
          <span className="chip">{u.completedTrades} işlem</span>
          {u.scamReportCount > 0 && <span className="chip chip-danger">{u.scamReportCount} onaylı dolandırıcılık</span>}
        </div>
        <div className="card small">
          <div>📧 {u.email} {u.emailVerifiedAt ? <span className="chip chip-success">doğrulandı</span> : <span className="chip">doğrulanmadı</span>}</div>
          <div style={{ marginTop: 6 }}>📱 {u.phone ?? '—'} {u.phoneVerifiedAt && <span className="chip chip-success">doğrulandı</span>}</div>
          <div style={{ marginTop: 6 }} className="muted">Kayıt: {fmtDate(u.createdAt)} · Son görülme: {fmtDate(u.lastSeenAt)}</div>
          <div style={{ marginTop: 6 }} className="muted">
            {u._count.listings} ilan · {u._count.offersSent} teklif · {u._count.tradesA + u._count.tradesB} işlem · {u._count.reviewsReceived} yorum
          </div>
        </div>

        <div className="card">
          <h3>Hesap işlemleri</h3>
          <div className="row">
            <button className={`btn btn-sm ${u.isVerified ? '' : 'btn-success'}`} onClick={() => run.mutate(() => api(`/admin/users/${id}`, { method: 'PATCH', json: { isVerified: !u.isVerified } }))}>
              {u.isVerified ? 'Onaylı üyeliği kaldır' : '✔️ Onaylı üye yap'}
            </button>
            {isAdmin && (
              <select value={u.role} onChange={(e) => run.mutate(() => api(`/admin/users/${id}`, { method: 'PATCH', json: { role: e.target.value } }))}>
                <option value="USER">Üye</option>
                <option value="MODERATOR">Moderatör</option>
                <option value="ADMIN">Admin</option>
              </select>
            )}
            {u.status === 'ACTIVE' && (
              <button className="btn btn-sm" onClick={() => run.mutate(() => api(`/admin/users/${id}`, { method: 'PATCH', json: { status: 'SUSPENDED' } }))}>
                Askıya al
              </button>
            )}
            {u.status === 'SUSPENDED' && (
              <button className="btn btn-sm btn-success" onClick={() => run.mutate(() => api(`/admin/users/${id}`, { method: 'PATCH', json: { status: 'ACTIVE' } }))}>
                Askıyı kaldır
              </button>
            )}
          </div>
        </div>

        <div className="card">
          <h3>Yasaklama</h3>
          {activeBan ? (
            <div className="form">
              <div className="chip chip-danger" style={{ whiteSpace: 'normal', padding: 10 }}>
                Yasaklı: {activeBan.reason} — {activeBan.expiresAt ? `${fmtDate(activeBan.expiresAt)} tarihine kadar` : 'kalıcı'}
              </div>
              <button className="btn btn-success" onClick={() => run.mutate(() => api(`/admin/users/${id}/unban`, { method: 'POST' }))}>
                Yasağı kaldır
              </button>
            </div>
          ) : (
            <div className="form">
              <input placeholder="Sebep (kullanıcıya gösterilir)" value={ban.reason} onChange={(e) => setBan({ ...ban, reason: e.target.value })} />
              <div className="row">
                <select value={ban.days} onChange={(e) => setBan({ ...ban, days: e.target.value })}>
                  <option value="">Kalıcı</option>
                  <option value="1">1 gün</option>
                  <option value="3">3 gün</option>
                  <option value="7">7 gün</option>
                  <option value="30">30 gün</option>
                </select>
                <button
                  className="btn btn-danger"
                  disabled={ban.reason.length < 3}
                  onClick={() => {
                    if (!confirm('Kullanıcı yasaklansın mı? Aktif ilanları kaldırılır ve oturumları sonlandırılır.')) return;
                    run.mutate(() => api(`/admin/users/${id}/ban`, { method: 'POST', json: { reason: ban.reason, days: ban.days ? Number(ban.days) : null } }));
                  }}
                >
                  ⛔ Yasakla
                </button>
              </div>
            </div>
          )}
          {u.bans.length > 0 && (
            <div className="small muted" style={{ marginTop: 10 }}>
              {u.bans.map((b) => (
                <div key={b.id}>
                  {fmtDate(b.createdAt)} · {b.reason} · @{b.issuedBy?.username ?? 'sistem'} {b.liftedAt ? '(kaldırıldı)' : ''}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3>Rozetler</h3>
          <div className="row" style={{ marginBottom: 10 }}>
            {u.badges.map(({ badge }) => (
              <span key={badge.id} className="chip" style={{ borderColor: badge.color, color: badge.color }}>
                {badge.name}
                {!badge.isAuto && (
                  <button className="btn btn-ghost btn-sm" style={{ padding: 0 }} onClick={() => run.mutate(() => api(`/admin/users/${id}/badges/${badge.id}`, { method: 'DELETE' }))}>
                    ✕
                  </button>
                )}
              </span>
            ))}
            {!u.badges.length && <span className="muted">Rozet yok</span>}
          </div>
          <div className="row">
            <select value={badgeId} onChange={(e) => setBadgeId(e.target.value)}>
              <option value="">Rozet seç…</option>
              {badges.data?.items.filter((b) => !b.isAuto).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <button className="btn btn-sm" disabled={!badgeId} onClick={() => run.mutate(() => api(`/admin/users/${id}/badges`, { method: 'POST', json: { badgeId } }))}>
              Rozet ver
            </button>
          </div>
        </div>

        <div className="card">
          <h3>Hakkındaki raporlar</h3>
          {u.reportsAgainst.length ? (
            u.reportsAgainst.map((r) => (
              <div key={r.id} className="small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <StatusChip value={r.type} /> <StatusChip value={r.status} /> <span className="muted">@{r.reporter.username} · {fmtDate(r.createdAt)}</span>
                <div>{r.reason}</div>
              </div>
            ))
          ) : (
            <span className="muted">Rapor yok 👍</span>
          )}
        </div>

        <div className="card small">
          <h3>Aktif oturumlar ({u.sessions.length})</h3>
          {u.sessions.map((s) => (
            <div key={s.id} className="muted">{fmtDate(s.createdAt)} · {s.ip} · {s.userAgent?.slice(0, 60)}</div>
          ))}
        </div>
      </div>
    </Drawer>
  );
}
