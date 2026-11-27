import { useState, type FormEvent } from 'react';
import { useAuth } from '../components/auth';

export function LoginPage() {
  const { login } = useAuth();
  const [form, setForm] = useState({ login: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(form.login, form.password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="card login-card form" onSubmit={submit}>
        <div className="brand" style={{ justifyContent: 'center', padding: 0 }}>
          <span className="brand-logo">⚔️</span> MMOTakas Yönetim
        </div>
        <p className="muted" style={{ textAlign: 'center', margin: 0 }}>
          Sadece admin ve moderatörler giriş yapabilir.
        </p>
        <label>
          Kullanıcı adı veya e-posta
          <input autoFocus autoComplete="username" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} required />
        </label>
        <label>
          Şifre
          <input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </label>
        {error && <div className="chip chip-danger" style={{ padding: 10, borderRadius: 10, whiteSpace: 'normal' }}>{error}</div>}
        <button className="btn btn-primary" disabled={busy} style={{ justifyContent: 'center' }}>
          {busy ? 'Giriş yapılıyor…' : 'Giriş yap'}
        </button>
      </form>
    </div>
  );
}
