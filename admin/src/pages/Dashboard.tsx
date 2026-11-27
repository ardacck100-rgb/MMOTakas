import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { Spinner } from '../components/ui';

interface Stats {
  totals: Record<string, number>;
  series: { day: string; users: number; listings: number; trades: number }[];
  topGames: { id: string; name: string; color: string; listingCount: number; followerCount: number }[];
}

const CARDS: { key: string; label: string; glow: string; sub?: (t: Record<string, number>) => string }[] = [
  { key: 'users', label: 'Toplam Üye', glow: 'rgba(124,77,255,.35)', sub: (t) => `+${t.newUsers24h} son 24 saat` },
  { key: 'online', label: 'Çevrimiçi', glow: 'rgba(0,230,118,.3)', sub: (t) => `${t.active24h} aktif (24s)` },
  { key: 'listingsActive', label: 'Aktif İlan', glow: 'rgba(0,229,255,.3)', sub: (t) => `${t.listingsTotal} toplam` },
  { key: 'tradesCompleted', label: 'Tamamlanan Takas', glow: 'rgba(255,196,0,.3)', sub: (t) => `${t.tradesActive} devam ediyor` },
  { key: 'openReports', label: 'Açık Rapor', glow: 'rgba(255,83,112,.35)', sub: (t) => `${t.scamReports} dolandırıcılık` },
  { key: 'disputes', label: 'Anlaşmazlık', glow: 'rgba(255,83,112,.25)' },
  { key: 'offers24h', label: 'Teklif (24s)', glow: 'rgba(179,136,255,.3)' },
  { key: 'messages24h', label: 'Mesaj (24s)', glow: 'rgba(0,229,255,.25)', sub: (t) => `${t.banned} yasaklı hesap` },
];

const tooltipStyle = { background: '#151935', border: '1px solid rgba(255,255,255,.1)', borderRadius: 10 };

export default function Dashboard() {
  const { data, isLoading } = useQuery({ queryKey: ['stats'], queryFn: () => api<Stats>('/admin/stats'), refetchInterval: 60_000 });
  if (isLoading || !data) return <Spinner />;
  const t = data.totals;
  return (
    <>
      <div className="page-header">
        <h1>Gösterge Paneli</h1>
        <span className="muted small">Her dakika otomatik yenilenir</span>
      </div>
      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        {CARDS.map((c) => (
          <div key={c.key} className="card stat" style={{ ['--glow' as string]: c.glow }}>
            <span className="stat-label">{c.label}</span>
            <span className="stat-value">{(t[c.key] ?? 0).toLocaleString('tr-TR')}</span>
            {c.sub && <span className="stat-sub">{c.sub(t)}</span>}
          </div>
        ))}
      </div>
      <div className="grid grid-2">
        <div className="card">
          <h2>Son 30 gün</h2>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={data.series}>
              <defs>
                {[['u', '#7c4dff'], ['l', '#00e5ff'], ['t', '#ffc400']].map(([id, c]) => (
                  <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={c} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={c} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,.05)" vertical={false} />
              <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} stroke="#8f95b2" fontSize={11} />
              <YAxis stroke="#8f95b2" fontSize={11} allowDecimals={false} width={30} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend />
              <Area type="monotone" dataKey="users" name="Yeni üye" stroke="#7c4dff" fill="url(#u)" strokeWidth={2} />
              <Area type="monotone" dataKey="listings" name="Yeni ilan" stroke="#00e5ff" fill="url(#l)" strokeWidth={2} />
              <Area type="monotone" dataKey="trades" name="Takas" stroke="#ffc400" fill="url(#t)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h2>En çok ilan alan oyunlar</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data.topGames} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid stroke="rgba(255,255,255,.05)" horizontal={false} />
              <XAxis type="number" stroke="#8f95b2" fontSize={11} allowDecimals={false} />
              <YAxis type="category" dataKey="name" stroke="#8f95b2" fontSize={11} width={120} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,.04)' }} />
              <Bar dataKey="listingCount" name="Aktif ilan" fill="#7c4dff" radius={[0, 6, 6, 0]} />
              <Bar dataKey="followerCount" name="Takipçi" fill="#00e5ff" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </>
  );
}
