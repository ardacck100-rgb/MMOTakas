import { useState } from 'react';
import { usePaged } from '../components/usePaged';
import { LoadMore, Spinner, fmtDate } from '../components/ui';

interface Log { id: string; action: string; targetType?: string; targetId?: string; meta?: unknown; ip?: string; createdAt: string; actor?: { username: string } | null }

export default function Audit() {
  const [action, setAction] = useState('');
  const list = usePaged<Log>(['audit'], '/admin/audit', { action });
  return (
    <>
      <div className="page-header"><h1>Denetim Kaydı</h1></div>
      <div className="card">
        <div className="toolbar">
          <select value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Tüm işlemler</option>
            {['user', 'listing', 'report', 'game', 'server', 'category', 'item', 'badge', 'trade', 'system'].map((a) => <option key={a} value={a}>{a}.*</option>)}
          </select>
        </div>
        {list.isLoading ? <Spinner /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Zaman</th><th>Yetkili</th><th>İşlem</th><th>Hedef</th><th>Detay</th><th>IP</th></tr></thead>
              <tbody>
                {list.items.map((l) => (
                  <tr key={l.id}>
                    <td className="small muted">{fmtDate(l.createdAt)}</td>
                    <td>@{l.actor?.username ?? 'sistem'}</td>
                    <td><span className="chip chip-primary">{l.action}</span></td>
                    <td className="small">{l.targetType} {l.targetId?.slice(-8)}</td>
                    <td className="small muted" style={{ maxWidth: 380, overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.meta ? JSON.stringify(l.meta) : ''}</td>
                    <td className="small muted">{l.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <LoadMore hasMore={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
      </div>
    </>
  );
}
