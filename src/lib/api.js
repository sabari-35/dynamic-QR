const TOKEN_KEY = 'dqr_sb_token';
const REFRESH_KEY = 'dqr_sb_refresh';
const USER_KEY = 'dqr_sb_user';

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
  health: () => req('/api/health'),
  setupSupabase: (body) => req('/api/setup/supabase', { method: 'POST', body: JSON.stringify(body) }),

  login: (body) => req('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body) => req('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  oauthUrl: (body) => req('/api/auth/oauth', { method: 'POST', body: JSON.stringify(body) }),
  me: () => req('/api/auth/me'),

  bootstrap: () => req('/api/bootstrap'),
  listQrs: () => req('/api/qrs'),
  createQr: (body) => req('/api/qrs', { method: 'POST', body: JSON.stringify(body) }),
  bulkCreateQrs: (body) => req('/api/qrs/bulk', { method: 'POST', body: JSON.stringify(body) }),
  updateQr: (id, body) => req(`/api/qrs/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  duplicateQr: (id) => req(`/api/qrs/${id}/duplicate`, { method: 'POST' }),
  deleteQr: (id) => req(`/api/qrs/${id}`, { method: 'DELETE' }),
  simulateScan: (id, body) => req(`/api/qrs/${id}/simulate-scan`, { method: 'POST', body: JSON.stringify(body) }),

  getAnalytics: () => req('/api/analytics'),
  getSettings: () => req('/api/settings'),
  updateSettings: (body) => req('/api/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  rotateApiKey: () => req('/api/settings/rotate-key', { method: 'POST' }),
  exportAll: () => req('/api/export'),
  importAll: (body) => req('/api/import', { method: 'POST', body: JSON.stringify(body) })
};
