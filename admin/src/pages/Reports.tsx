import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Report } from '../api/types';
import { usePaged } from '../components/usePaged';
import { LoadMore, Modal, Spinner, StatusChip, TrustBadge, UserCell, fmtDate, useToast } from '../components/ui';

export default function Reports() {
  const [filters, setFilters] = useState({ status: 'OPEN', type: '' });
  const [active, setActive] = useState<Report | null>(null);
  const list = usePaged<Report>(['admin-reports'], '/admin/reports', filters);

  return (
    <>
      <div className="page-header">
        <h1>Raporlar & Dolandırıcılık</h1>
      </div>
      <div className="card">
        <div className="toolbar">
          <div className="tabs" style={{ marginBottom: 0, borderBottom: 0 }}>
            {[['OPEN', 'Açık'], ['REVIEWING', 'İnceleniyor'], ['RESOLVED', 'Çözüldü'], ['REJECTED', 'Reddedildi'], ['', 'Tümü']].map(([v, l]) => (
              <button key={v} className={`tab ${filters.status === v ? 'active' : ''}`} onClick={() => setFilters({ ...filters, status: v })}>{l}</button>
            ))}
          </div>
          <span className="spacer" />
          <select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
            <option value="">Tüm türler</option>
            <option value="SCAM">🚨 Dolandırıcılık</option>
            <option value="SPAM">Spam</option>
            <option value="FAKE_LISTING">Sahte ilan</option>
            <option value="ABUSE">Taciz</option>
            <option value="OTHER">Diğer</option>
          </select>
        </div>
        {list.isLoading ? (
          <Spinner />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tür</th>
                  <th>Raporlanan</th>
                  <th>Hedef</th>
                  <th>Sebep</th>
                  <th>Raporlayan</th>
                  <th>Durum</th>
                  <th>Tarih</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((r) => (
                  <tr key={r.id} onClick={() => setActive(r)} style={{ cursor: 'pointer' }}>
                    <td><StatusChip value={r.type} /></td>
                    <td>{r.targetUser ? <UserCell user={r.targetUser} /> : '—'}</td>
                    <td className="small">{r.listing ? `🏷️ ${r.listing.title}` : r.trade ? `🤝 İşlem (${r.trade.status})` : '—'}</td>
                    <td className="small" style={{ maxWidth: 320 }}>{r.reason.slice(0, 120)}{r.reason.length > 120 ? '…' : ''}</td>
                    <td className="small muted">@{r.reporter.username}</td>
                    <td><StatusChip value={r.status} /></td>
                    <td className="muted small">{fmtDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!list.items.length && <div className="empty">Bu filtrede rapor yok 🎉</div>}
          </div>
        )}
        <LoadMore hasMore={!!list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()} />
      </div>
      {active && <ResolveModal report={active} onClose={() => setActive(null)} />}
    </>
  );
}

function ResolveModal({ report, onClose }: { report: Report; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({ resolution: report.resolution ?? '', confirmScam: false, removeListing: false });
  const m = useMutation({
    mutationFn: (status: string) => api(`/admin/reports/${report.id}`, { method: 'PATCH', json: { status, ...form } }),
    onSuccess: () => {
      toast('Rapor güncellendi');
      qc.invalidateQueries({ queryKey: ['admin-reports'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
      onClose();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const resolveTrade = useMutation({
    mutationFn: (outcome: 'COMPLETED' | 'CANCELLED') => api(`/admin/trades/${report.trade!.id}/resolve`, { method: 'POST', json: { outcome, note: form.resolution || 'Moderatör kararı' } }),
    onSuccess: () => toast('İşlem sonuçlandırıldı'),
    onError: (e: Error) => toast(e.message, 'error'),
  });

  return (
    <Modal title="Raporu incele" onClose={onClose}>
      <div className="form">
        <div className="row"><StatusChip value={report.type} /><StatusChip value={report.status} /><span className="muted small">{fmtDate(report.createdAt)}</span></div>
        <div className="card small">
          <div className="muted">Raporlayan: @{report.reporter.username}</div>
          <p style={{ whiteSpace: 'pre-wrap' }}>{report.reason}</p>
          {report.evidence.length > 0 && (
            <div className="row">{report.evidence.map((e) => <a key={e} href={e} target="_blank" rel="noreferrer noopener"><img className="thumb" src={e} alt="kanıt" /></a>)}</div>
          )}
        </div>
        {report.targetUser && (
          <div className="card row">
            <UserCell user={report.targetUser} />
            <span className="spacer" />
            <span className="chip">Güven <TrustBadge score={report.targetUser.trustScore} /></span>
            {report.targetUser.scamReportCount > 0 && <span className="chip chip-danger">{report.targetUser.scamReportCount} onaylı</span>}
            <StatusChip value={report.targetUser.status} />
          </div>
        )}
        {report.trade && (
          <div className="card row">
            <span>🤝 İşlem durumu: <StatusChip value={report.trade.status} /></span>
            <span className="spacer" />
            <button className="btn btn-sm btn-success" onClick={() => resolveTrade.mutate('COMPLETED')}>Tamamlandı say</button>
            <button className="btn btn-sm btn-danger" onClick={() => resolveTrade.mutate('CANCELLED')}>İptal et</button>
          </div>
        )}
        <label>
          Karar / not (raporlayana iletilir)
          <textarea value={form.resolution} onChange={(e) => setForm({ ...form, resolution: e.target.value })} />
        </label>
        {report.targetUser && (
          <label className="inline">
            <input type="checkbox" checked={form.confirmScam} onChange={(e) => setForm({ ...form, confirmScam: e.target.checked })} />
            Dolandırıcılığı onayla (güven puanı -25, sicile işlenir)
          </label>
        )}
        {report.listing && (
          <label className="inline">
            <input type="checkbox" checked={form.removeListing} onChange={(e) => setForm({ ...form, removeListing: e.target.checked })} />
            İlanı kaldır
          </label>
        )}
        <div className="row">
          <button className="btn" onClick={() => m.mutate('REVIEWING')}>İncelemeye al</button>
          <span className="spacer" />
          <button className="btn btn-danger" onClick={() => m.mutate('REJECTED')}>Reddet</button>
          <button className="btn btn-success" onClick={() => m.mutate('RESOLVED')}>Çözüldü</button>
        </div>
      </div>
    </Modal>
  );
}
