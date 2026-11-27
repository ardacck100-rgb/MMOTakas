import { Platform } from 'react-native';
import { API_URL } from '@/lib/config';
import { useAuth } from '@/store/auth';
import type { UploadResult } from './types';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { fieldErrors?: Record<string, string[] | string> },
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;

/** Tek uçuşlu (single-flight) token yenileme: aynı anda gelen 401'ler tek bir refresh isteği paylaşır. */
async function refreshTokens(): Promise<boolean> {
  const { refreshToken, setSession, clear } = useAuth.getState();
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) await clear();
      return false;
    }
    const json = await res.json();
    await setSession(json.accessToken, json.refreshToken, json.user);
    return true;
  } catch {
    return false; // ağ hatası: oturumu silme, çevrimdışı olabilir
  }
}

export const ensureFreshSession = () => (refreshing ??= refreshTokens().finally(() => (refreshing = null)));

type Opts = Omit<RequestInit, 'body'> & { body?: unknown; auth?: boolean; raw?: boolean };

export async function api<T = unknown>(path: string, opts: Opts = {}, retried = false): Promise<T> {
  const { accessToken } = useAuth.getState();
  const headers: Record<string, string> = { Accept: 'application/json', ...(opts.headers as Record<string, string>) };
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, { ...opts, headers, body });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Sunucuya ulaşılamıyor. İnternet bağlantını kontrol et.');
  }

  if (res.status === 401 && !retried && accessToken && !path.startsWith('/auth/login')) {
    if (await ensureFreshSession()) return api<T>(path, opts, true);
  }
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const e = json?.error ?? {};
    throw new ApiError(res.status, e.code ?? 'ERROR', e.message ?? 'İstek başarısız', e.details);
  }
  return json as T;
}

export const qs = (params: Record<string, unknown>) => {
  const p = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return p ? `?${p}` : '';
};

/** Dosya yükleme (multipart). Native'de { uri, name, type } nesnesi, web'de Blob gönderilir. */
export async function upload(kind: 'listing-image' | 'listing-video' | 'avatar' | 'chat' | 'evidence', file: { uri: string; name?: string; mimeType?: string }) {
  const form = new FormData();
  const name = file.name ?? file.uri.split('/').pop() ?? 'upload';
  if (Platform.OS === 'web') {
    const blob = await (await fetch(file.uri)).blob();
    form.append('file', blob, name);
  } else {
    form.append('file', { uri: file.uri, name, type: file.mimeType ?? 'application/octet-stream' } as unknown as Blob);
  }
  return api<UploadResult>(`/uploads/${kind}`, { method: 'POST', body: form });
}

export const errorMessage = (e: unknown) => {
  if (e instanceof ApiError) {
    const fe = e.details?.fieldErrors;
    if (fe && typeof fe === 'object') {
      const first = Object.values(fe)[0];
      const msg = Array.isArray(first) ? first[0] : first;
      if (msg) return `${e.message}: ${msg}`;
    }
    return e.message;
  }
  return (e as Error)?.message ?? 'Hata';
};
