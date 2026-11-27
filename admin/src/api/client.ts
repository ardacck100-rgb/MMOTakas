/**
 * Admin API istemcisi.
 * - Access token yalnızca bellekte tutulur (XSS ile localStorage'dan çalınamaz).
 * - Refresh token httpOnly + SameSite=Strict cookie'dedir; yenileme CSRF token ile yapılır.
 */
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

let accessToken: string | null = null;
let csrfToken: string | null = sessionStorage.getItem('mt_csrf');
let refreshing: Promise<boolean> | null = null;
let onLogout: (() => void) | null = null;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const setSession = (token: string | null, csrf?: string | null) => {
  accessToken = token;
  if (csrf !== undefined) {
    csrfToken = csrf;
    if (csrf) sessionStorage.setItem('mt_csrf', csrf);
    else sessionStorage.removeItem('mt_csrf');
  }
};
export const setLogoutHandler = (fn: () => void) => (onLogout = fn);

async function doRefresh(): Promise<boolean> {
  if (!csrfToken) return false;
  try {
    const res = await fetch(`${BASE}/api/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Client': 'web', 'X-CSRF-Token': csrfToken },
    });
    if (!res.ok) return false;
    const json = await res.json();
    setSession(json.accessToken, json.csrfToken);
    return true;
  } catch {
    return false;
  }
}

export const tryRestoreSession = () => (refreshing ??= doRefresh().finally(() => (refreshing = null)));

export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = { 'X-Client': 'web', ...(init.headers as Record<string, string>) };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let body = init.body;
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  }
  const res = await fetch(`${BASE}/api/v1${path}`, { ...init, body, headers, credentials: 'include' });
  if (res.status === 401 && retry && path !== '/auth/login') {
    if (await tryRestoreSession()) return api<T>(path, init, false);
    onLogout?.();
  }
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const e = json?.error ?? {};
    throw new ApiError(res.status, e.code ?? 'ERROR', e.message ?? 'İstek başarısız', e.details);
  }
  return json as T;
}

export const qs = (params: Record<string, unknown>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== '' && v !== null && p.set(k, String(v)));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export async function uploadFile(kind: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return api<{ url: string; thumbUrl?: string }>(`/uploads/${kind}`, { method: 'POST', body: form });
}
