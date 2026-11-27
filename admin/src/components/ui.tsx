import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { MiniUser } from '../api/types';

// ─────────── Toast ───────────
type Toast = { id: number; text: string; kind: 'success' | 'error' | 'info' };
const ToastCtx = createContext<(text: string, kind?: Toast['kind']) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Toast['kind'] = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ─────────── Modal / Drawer ───────────
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <span className="spacer" />
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

export function Drawer({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="row" style={{ marginBottom: 18 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <span className="spacer" />
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}

// ─────────── Küçük parçalar ───────────
export function Avatar({ user, size = 32 }: { user: Pick<MiniUser, 'displayName' | 'avatarUrl'>; size?: number }) {
  if (user.avatarUrl) return <img className="avatar" src={user.avatarUrl} alt="" style={{ width: size, height: size }} />;
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      {user.displayName.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function UserCell({ user }: { user: MiniUser & { email?: string } }) {
  return (
    <div className="user-cell">
      <Avatar user={user} />
      <div>
        <div style={{ fontWeight: 600 }}>
          {user.displayName} {user.isVerified && <span title="Onaylı üye">✔️</span>}
        </div>
        <div className="muted small">
          @{user.username}
          {user.email ? ` · ${user.email}` : ''}
        </div>
      </div>
    </div>
  );
}

export function TrustBadge({ score }: { score: number }) {
  const color = score >= 70 ? 'var(--success)' : score >= 40 ? 'var(--warning)' : 'var(--danger)';
  return (
    <span className="trust" style={{ color }}>
      {score}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'chip-success',
  RESOLVED: 'chip-success',
  COMPLETED: 'chip-success',
  SOLD: 'chip-info',
  RESERVED: 'chip-warning',
  REVIEWING: 'chip-warning',
  PENDING_REVIEW: 'chip-warning',
  IN_PROGRESS: 'chip-warning',
  OPEN: 'chip-danger',
  BANNED: 'chip-danger',
  REMOVED: 'chip-danger',
  DISPUTED: 'chip-danger',
  SUSPENDED: 'chip-warning',
  SCAM: 'chip-danger',
  ADMIN: 'chip-primary',
  MODERATOR: 'chip-info',
};

export const LABELS: Record<string, string> = {
  ACTIVE: 'Aktif',
  BANNED: 'Yasaklı',
  SUSPENDED: 'Askıda',
  PENDING_REVIEW: 'Onay bekliyor',
  RESERVED: 'Rezerve',
  SOLD: 'Satıldı',
  EXPIRED: 'Süresi doldu',
  REMOVED: 'Kaldırıldı',
  OPEN: 'Açık',
  REVIEWING: 'İnceleniyor',
  RESOLVED: 'Çözüldü',
  REJECTED: 'Reddedildi',
  SCAM: 'Dolandırıcılık',
  SPAM: 'Spam',
  FAKE_LISTING: 'Sahte ilan',
  ABUSE: 'Taciz / Hakaret',
  OTHER: 'Diğer',
  SELL: 'Satılık',
  BUY: 'Aranan',
  TRADE: 'Takas',
  USER: 'Üye',
  MODERATOR: 'Moderatör',
  ADMIN: 'Admin',
  ITEM: 'Item',
  CURRENCY: 'Oyun parası',
  ACCOUNT: 'Hesap',
  SERVICE: 'Hizmet',
};

export function StatusChip({ value }: { value: string }) {
  return <span className={`chip ${STATUS_STYLES[value] ?? ''}`}>{LABELS[value] ?? value}</span>;
}

export const Spinner = () => <div className="spinner" />;

export function LoadMore({ hasMore, loading, onClick }: { hasMore: boolean; loading: boolean; onClick: () => void }) {
  if (!hasMore) return null;
  return (
    <div style={{ textAlign: 'center', padding: 14 }}>
      <button className="btn" onClick={onClick} disabled={loading}>
        {loading ? 'Yükleniyor…' : 'Daha fazla yükle'}
      </button>
    </div>
  );
}

export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const fmtMoney = (n: number | null, cur = 'TRY') =>
  n === null || n === undefined ? '—' : new Intl.NumberFormat('tr-TR', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(n);
