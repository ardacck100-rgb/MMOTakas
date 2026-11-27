import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setLogoutHandler, setSession, tryRestoreSession } from '../api/client';
import type { Role } from '../api/types';

interface Me {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  avatarUrl?: string | null;
}

interface AuthState {
  me: Me | null;
  ready: boolean;
  login: (login: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState>(null as unknown as AuthState);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setLogoutHandler(() => {
      setSession(null, null);
      setMe(null);
    });
    (async () => {
      if (await tryRestoreSession()) {
        try {
          const r = await api<{ user: Me }>('/auth/me');
          if (r.user.role !== 'USER') setMe(r.user);
        } catch {
          /* oturum yok */
        }
      }
      setReady(true);
    })();
  }, []);

  const login = async (loginId: string, password: string) => {
    const r = await api<{ user: Me; accessToken: string; csrfToken: string }>('/auth/login', {
      method: 'POST',
      json: { login: loginId, password },
    });
    if (r.user.role === 'USER') {
      await api('/auth/logout', { method: 'POST' });
      throw new Error('Bu panele erişim yetkiniz yok');
    }
    setSession(r.accessToken, r.csrfToken);
    setMe(r.user);
  };

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setSession(null, null);
    setMe(null);
  };

  return <Ctx.Provider value={{ me, ready, login, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
export const useIsAdmin = () => useAuth().me?.role === 'ADMIN';
