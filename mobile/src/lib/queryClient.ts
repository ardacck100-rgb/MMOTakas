import { QueryClient, onlineManager, focusManager } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { AppState, Platform } from 'react-native';
import { ApiError } from '@/api/client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24, // offline önbellek için 24 saat
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'online' },
  },
});

/**
 * Offline önbellek: yalnızca meta.persist işaretli sorgular diske yazılır (ana sayfa, oyun kataloğu,
 * profil, sohbet listesi). Böylece depolama ve RAM kullanımı düşük kalır.
 */
export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'mt.cache.v1', throttleTime: 2000 });
export const persistOptions = {
  persister,
  maxAge: 1000 * 60 * 60 * 24,
  buster: 'v1',
  dehydrateOptions: { shouldDehydrateQuery: (q: { meta?: Record<string, unknown>; state: { status: string } }) => !!q.meta?.persist && q.state.status === 'success' },
};

// Ağ durumu → react-query (çevrimdışıyken istekler bekletilir, bağlantı gelince yenilenir)
onlineManager.setEventListener((setOnline) => {
  const sub = Network.addNetworkStateListener((s) => setOnline(!!s.isConnected));
  return () => sub.remove();
});

// Uygulama ön plana gelince bayat sorguları yenile
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
}
