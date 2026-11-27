import { create } from 'zustand';
import { secureStorage } from '@/lib/storage';
import type { Me } from '@/api/types';

const RT_KEY = 'mt.refreshToken';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: Me | null;
  hydrated: boolean;
  setSession: (accessToken: string, refreshToken: string, user?: Me) => Promise<void>;
  setUser: (user: Me) => void;
  clear: () => Promise<void>;
  hydrate: () => Promise<string | null>;
}

/**
 * Oturum durumu. Access token yalnızca bellekte; refresh token şifreli güvenli depoda.
 * Uygulama açılışında refresh token ile yeni access token alınır.
 */
export const useAuth = create<AuthState>((set) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  hydrated: false,
  setSession: async (accessToken, refreshToken, user) => {
    await secureStorage.set(RT_KEY, refreshToken);
    set((s) => ({ accessToken, refreshToken, user: user ?? s.user }));
  },
  setUser: (user) => set({ user }),
  clear: async () => {
    await secureStorage.remove(RT_KEY);
    set({ accessToken: null, refreshToken: null, user: null });
  },
  hydrate: async () => {
    const refreshToken = await secureStorage.get(RT_KEY);
    set({ refreshToken, hydrated: true });
    return refreshToken;
  },
}));

export const useIsAuthed = () => useAuth((s) => !!s.accessToken);
export const useMe = () => useAuth((s) => s.user);
