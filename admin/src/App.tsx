import { lazy, Suspense } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './components/auth';
import { Spinner } from './components/ui';
import { api } from './api/client';
import { LoginPage } from './pages/Login';

// Sayfalar lazy-load edilir: ilk açılış hızlı, her bölüm ihtiyaç halinde yüklenir
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Users = lazy(() => import('./pages/Users'));
const Listings = lazy(() => import('./pages/Listings'));
const Reports = lazy(() => import('./pages/Reports'));
const Games = lazy(() => import('./pages/Games'));
const GameDetail = lazy(() => import('./pages/GameDetail'));
const Categories = lazy(() => import('./pages/Categories'));
const Badges = lazy(() => import('./pages/Badges'));
const Audit = lazy(() => import('./pages/Audit'));
const Broadcast = lazy(() => import('./pages/Broadcast'));

export function App() {
  const { me, ready, logout } = useAuth();
  const stats = useQuery({
    queryKey: ['stats'],
    queryFn: () => api<{ totals: { openReports: number; disputes: number } }>('/admin/stats'),
    enabled: !!me,
    refetchInterval: 60_000,
  });

  if (!ready) return <Spinner />;
  if (!me) return <LoginPage />;

  const nav = [
    { to: '/', label: 'Gösterge Paneli', icon: '📊', end: true },
    { to: '/users', label: 'Kullanıcılar', icon: '👥' },
    { to: '/listings', label: 'İlanlar', icon: '🏷️' },
    { to: '/reports', label: 'Raporlar', icon: '🚩', badge: stats.data?.totals.openReports },
    { to: '/games', label: 'Oyunlar & Sunucular', icon: '🎮' },
    { to: '/categories', label: 'Genel Kategoriler', icon: '🗂️' },
    { to: '/badges', label: 'Rozetler', icon: '🏅' },
    ...(me.role === 'ADMIN'
      ? [
          { to: '/broadcast', label: 'Duyuru Gönder', icon: '📣' },
          { to: '/audit', label: 'Denetim Kaydı', icon: '🧾' },
        ]
      : []),
  ];

  return (
    <div className="layout">
      <nav className="sidebar">
        <div className="brand">
          <span className="brand-logo">⚔️</span> MMOTakas
        </div>
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <span>{n.icon}</span> {n.label}
            {!!n.badge && <span className="nav-badge">{n.badge}</span>}
          </NavLink>
        ))}
        <div className="sidebar-footer">
          <div style={{ fontWeight: 600, color: 'var(--text)' }}>{me.displayName}</div>
          <div style={{ marginBottom: 8 }}>{me.role === 'ADMIN' ? 'Yönetici' : 'Moderatör'}</div>
          <button className="btn btn-sm" onClick={logout}>
            Çıkış yap
          </button>
        </div>
      </nav>
      <main className="main">
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/users" element={<Users />} />
            <Route path="/listings" element={<Listings />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/games" element={<Games />} />
            <Route path="/games/:id" element={<GameDetail />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/badges" element={<Badges />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="/broadcast" element={<Broadcast />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
