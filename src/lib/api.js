import { directSupabaseApi } from './directSupabase.js';

const TOKEN_KEY = 'dqr_sb_token';
const REFRESH_KEY = 'dqr_sb_refresh';
const USER_KEY = 'dqr_sb_user';

let useDirectMode = false;

export function isDirectMode() {
  return useDirectMode;
}

export function getStoredSession() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    const user = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    if (token && user) return { token, refreshToken, user };
  } catch {
    // ignore
  }
  return null;
}

export function saveSession(token, user, refreshToken = '') {
  localStorage.setItem(TOKEN_KEY, token);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

let refreshPromise = null;

async function tryRefreshToken() {
  if (refreshPromise) return refreshPromise;
  const rt = localStorage.getItem(REFRESH_KEY);
  if (!rt) return null;

  refreshPromise = fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: rt })
  })
    .then(async (r) => {
      if (!r.ok) return null;
      const d = await r.json();
      saveSession(d.token, d.user, d.refreshToken);
      return d.token;
    })
    .catch(() => null)
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

async function req(path, options = {}, retried = false) {
  const token = localStorage.getItem(TOKEN_KEY) || '';
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  if (res.status === 401 && !retried && !path.startsWith('/api/auth/')) {
    const newToken = await tryRefreshToken();
    if (newToken) {
      return req(path, options, true);
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const err = new Error(`Unexpected response (${res.status})`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.needsSetup = Boolean(data.needsSetup);
    throw err;
  }
  return data;
}

export const api = {
  async health() {
    try {
      const h = await req('/api/health');
      useDirectMode = false;
      return h;
    } catch {
      // Static-only deployment fallback: use direct Supabase client in browser
      useDirectMode = true;
      return directSupabaseApi.health();
    }
  },

  setupSupabase: (body) =>
    useDirectMode ? directSupabaseApi.setup(body) : req('/api/setup/supabase', { method: 'POST', body: JSON.stringify(body) }).catch((err) => {
      if (err.status === 404) {
        useDirectMode = true;
        return directSupabaseApi.setup(body);
      }
      throw err;
    }),

  login: (body) => (useDirectMode ? directSupabaseApi.login(body) : req('/api/auth/login', { method: 'POST', body: JSON.stringify(body) })),
  register: (body) => (useDirectMode ? directSupabaseApi.register(body) : req('/api/auth/register', { method: 'POST', body: JSON.stringify(body) })),
  oauthUrl: (body) => (useDirectMode ? directSupabaseApi.oauthUrl(body) : req('/api/auth/oauth', { method: 'POST', body: JSON.stringify(body) })),
  me: () => (useDirectMode ? directSupabaseApi.me() : req('/api/auth/me')),

  bootstrap: () => (useDirectMode ? directSupabaseApi.bootstrap() : req('/api/bootstrap')),
  createQr: (body) => (useDirectMode ? directSupabaseApi.createQr(body) : req('/api/qrs', { method: 'POST', body: JSON.stringify(body) })),
  bulkCreateQrs: (body) => (useDirectMode ? directSupabaseApi.bulkCreateQrs(body) : req('/api/qrs/bulk', { method: 'POST', body: JSON.stringify(body) })),
  updateQr: (id, body) => (useDirectMode ? directSupabaseApi.updateQr(id, body) : req(`/api/qrs/${id}`, { method: 'PATCH', body: JSON.stringify(body) })),
  duplicateQr: (id) => (useDirectMode ? directSupabaseApi.duplicateQr(id) : req(`/api/qrs/${id}/duplicate`, { method: 'POST' })),
  deleteQr: (id) => (useDirectMode ? directSupabaseApi.deleteQr(id) : req(`/api/qrs/${id}`, { method: 'DELETE' })),
  simulateScan: (id, body) => (useDirectMode ? directSupabaseApi.simulateScan(id, body) : req(`/api/qrs/${id}/simulate-scan`, { method: 'POST', body: JSON.stringify(body) })),

  getAnalytics: () => (useDirectMode ? directSupabaseApi.getAnalytics() : req('/api/analytics')),
  getSettings: () => (useDirectMode ? directSupabaseApi.getSettings() : req('/api/settings')),
  updateSettings: (body) => (useDirectMode ? directSupabaseApi.updateSettings(body) : req('/api/settings', { method: 'PATCH', body: JSON.stringify(body) })),
  rotateApiKey: () => (useDirectMode ? directSupabaseApi.rotateApiKey() : req('/api/settings/rotate-key', { method: 'POST' })),
  exportAll: () => (useDirectMode ? directSupabaseApi.exportAll() : req('/api/export')),
  importAll: (body) => (useDirectMode ? directSupabaseApi.importAll(body) : req('/api/import', { method: 'POST', body: JSON.stringify(body) }))
};
