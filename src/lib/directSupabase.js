import { createClient } from '@supabase/supabase-js';

const CFG_KEY = 'dqr_client_sb_cfg';
const TOKEN_KEY = 'dqr_sb_token';
const REFRESH_KEY = 'dqr_sb_refresh';
const USER_KEY = 'dqr_sb_user';

let cachedClient = null;
let cachedCfgSig = '';

export function getClientSupabaseConfig() {
  const envUrl = (
    import.meta.env.VITE_SUPABASE_URL ||
    (typeof __DQR_SB_URL__ !== 'undefined' ? __DQR_SB_URL__ : '') ||
    ''
  ).trim();
  const envKey = (
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    (typeof __DQR_SB_ANON__ !== 'undefined' ? __DQR_SB_ANON__ : '') ||
    ''
  ).trim();
  if (envUrl && envKey && !envUrl.includes('your-project-ref')) {
    return { url: envUrl, anonKey: envKey, fromEnv: true };
  }
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (saved?.url && saved?.anonKey) {
      return { url: saved.url.trim(), anonKey: saved.anonKey.trim(), fromEnv: false };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveClientSupabaseConfig({ url, anonKey }) {
  localStorage.setItem(CFG_KEY, JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() }));
  cachedClient = null;
  cachedCfgSig = '';
}

export function getBrowserSupabase(overrideCfg = null) {
  const cfg = overrideCfg || getClientSupabaseConfig();
  if (!cfg?.url || !cfg?.anonKey) return null;
  const sig = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedCfgSig === sig) return cachedClient;

  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
  cachedCfgSig = sig;
  return cachedClient;
}

function toFrontendQr(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    slug: row.slug,
    title: row.title,
    payloadType: row.payload_type || 'url',
    destination: row.destination,
    payloadMeta: row.payload_meta || {},
    tags: Array.isArray(row.tags) ? row.tags : [],
    status: row.status || 'active',
    folder: row.folder || 'General',
    scans: Number(row.scans || 0),
    uniqueEst: Number(row.unique_est || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at || '',
    fallbackUrl: row.fallback_url || '',
    maxScans: Number(row.max_scans || 0),
    burnAfterScan: Boolean(row.burn_after_scan),
    pinCode: row.pin_code || '',
    webhookUrl: row.webhook_url || '',
    utm: row.utm || { source: '', medium: '', campaign: '' },
    rules: row.rules || {
      device: { enabled: false, ios: '', android: '', desktop: '' },
      schedule: { enabled: false, startHour: 9, endHour: 18, activeUrl: '' },
      geo: { enabled: false, rules: [] },
      abTest: { enabled: false, variants: [] }
    },
    design: row.design || {
      fgColor: '#1e293b',
      bgColor: '#ffffff',
      useGradient: true,
      gradientEnd: '#ff7417',
      dotStyle: 'rounded',
      eyeStyle: 'rounded',
      eyeColor: '#ff7417',
      ecl: 'H',
      frameText: 'SCAN ME',
      frameColor: '#ff7417',
      logoEmoji: '',
      logoDataUrl: ''
    }
  };
}

function randomSlug(len = 6) {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function computeAnalytics(qrs, events) {
  const todayKey = new Date().toISOString().slice(0, 10);
  let totalScans = 0;
  let activeQrs = 0;
  let pausedOrExpired = 0;
  for (const q of qrs) {
    totalScans += Number(q.scans || 0);
    const isExpired = q.expiresAt && new Date(q.expiresAt).getTime() < Date.now();
    const hitLimit = q.maxScans > 0 && q.scans >= q.maxScans;
    if (q.status === 'active' && !isExpired && !hitLimit) activeQrs += 1;
    else pausedOrExpired += 1;
  }

  let todayScans = 0;
  const dayBuckets = new Map();
  for (let d = 13; d >= 0; d--) {
    dayBuckets.set(new Date(Date.now() - d * 86400000).toISOString().slice(0, 10), 0);
  }
  const osMap = new Map();
  const countryMap = new Map();
  const ruleMap = new Map();
  let totalLatency = 0;

  for (const ev of events) {
    const dayKey = (ev.ts || '').slice(0, 10);
    if (dayKey === todayKey) todayScans += 1;
    if (dayBuckets.has(dayKey)) dayBuckets.set(dayKey, dayBuckets.get(dayKey) + 1);
    osMap.set(ev.os || 'Desktop', (osMap.get(ev.os || 'Desktop') || 0) + 1);
    countryMap.set(ev.country || 'IN', (countryMap.get(ev.country || 'IN') || 0) + 1);
    const rm = ev.rule_matched || 'default';
    ruleMap.set(rm, (ruleMap.get(rm) || 0) + 1);
    totalLatency += Number(ev.latency_ms ?? 0.3);
  }

  return {
    kpis: {
      totalQrs: qrs.length,
      totalScans,
      activeQrs,
      pausedOrExpired,
      todayScans,
      avgLatencyMs: events.length ? Number((totalLatency / events.length).toFixed(2)) : 0
    },
    dailySeries: Array.from(dayBuckets.entries()).map(([date, count]) => ({ date, label: date.slice(5), count })),
    osBreakdown: Array.from(osMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    countryBreakdown: Array.from(countryMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    ruleBreakdown: Array.from(ruleMap.entries()).map(([name, count]) => ({ name, count })),
    recentEvents: events.slice(0, 25).map((ev) => ({
      id: ev.id,
      qrId: ev.qr_id,
      slug: ev.slug,
      ts: ev.ts,
      os: ev.os,
      country: ev.country,
      browser: ev.browser,
      ruleMatched: ev.rule_matched,
      latencyMs: Number(ev.latency_ms || 0.3)
    }))
  };
}

async function getCurrentUid(sb) {
  const { data } = await sb.auth.getUser();
  if (!data?.user) throw new Error('Unauthorized. Please sign in.');
  return data.user;
}

export const directSupabaseApi = {
  async health() {
    const cfg = getClientSupabaseConfig();
    if (!cfg) return { reachable: true, configured: false, schemaReady: false, permissionDenied: false, dbError: '' };
    const sb = getBrowserSupabase(cfg);
    const { error } = await sb.from('dynamic_qrs').select('id').limit(1);
    // Notice: when RLS is active and user isn't logged in yet, select returns [] with NO error (if GRANTs are applied)
    const permissionDenied = Boolean(error && (error.code === '42501' || /permission denied/i.test(error.message)));
    const tableMissing = Boolean(error && /does not exist|schema cache/i.test(error.message));
    return {
      reachable: true,
      configured: true,
      schemaReady: !permissionDenied && !tableMissing,
      permissionDenied,
      dbError: error ? error.message : '',
      grantSql: permissionDenied
        ? `grant usage on schema public to anon, authenticated, service_role;\ngrant all on table public.dynamic_qrs, public.qr_scan_events, public.workspace_settings, public.audit_logs to postgres, service_role;\ngrant select, insert, update, delete on table public.dynamic_qrs, public.qr_scan_events, public.workspace_settings, public.audit_logs to authenticated;\ngrant execute on function public.record_qr_scan(uuid, uuid, text, text, text, text, text, numeric, boolean, boolean, jsonb) to anon, authenticated, service_role;`
        : ''
    };
  },

  async setup({ url, anonKey }) {
    const sb = getBrowserSupabase({ url: url.trim(), anonKey: anonKey.trim() });
    const { error } = await sb.from('dynamic_qrs').select('id').limit(1);
    if (error && !/dynamic_qrs|permission denied|schema cache|does not exist/i.test(error.message)) {
      throw new Error(`Connection failed: ${error.message}`);
    }
    saveClientSupabaseConfig({ url, anonKey });
    return { ok: true, message: 'Connected to Supabase!' };
  },

  async login({ email, password, role }) {
    const sb = getBrowserSupabase();
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session) throw new Error(error?.message || 'Invalid credentials');
    const u = data.user;
    const user = { id: u.id, email: u.email, name: u.user_metadata?.full_name || u.email.split('@')[0], role: role || u.user_metadata?.role || 'admin' };
    localStorage.setItem(TOKEN_KEY, data.session.access_token);
    localStorage.setItem(REFRESH_KEY, data.session.refresh_token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return { token: data.session.access_token, refreshToken: data.session.refresh_token, user };
  },

  async register({ name, email, password, role = 'admin' }) {
    const sb = getBrowserSupabase();
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name || email.split('@')[0], role } }
    });
    if (error) throw new Error(error.message);
    if (!data.session) {
      return { requiresEmailConfirmation: true, message: 'Account created! Check your inbox to confirm your email.' };
    }
    const u = data.user;
    const user = { id: u.id, email: u.email, name: u.user_metadata?.full_name || u.email.split('@')[0], role };
    return { token: data.session.access_token, refreshToken: data.session.refresh_token, user };
  },

  async oauthUrl({ redirectTo }) {
    const sb = getBrowserSupabase();
    const { data, error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
    if (error) throw new Error(error.message);
    return { url: data.url };
  },

  async me() {
    const sb = getBrowserSupabase();
    const u = await getCurrentUid(sb);
    return { user: { id: u.id, email: u.email, name: u.user_metadata?.full_name || u.email.split('@')[0], role: u.user_metadata?.role || 'admin' } };
  },

  async bootstrap() {
    const sb = getBrowserSupabase();
    const u = await getCurrentUid(sb);
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const [qrsRes, eventsRes, settingsRes, auditRes] = await Promise.all([
      sb.from('dynamic_qrs').select('*').order('updated_at', { ascending: false }),
      sb.from('qr_scan_events').select('*').gte('ts', since).order('ts', { ascending: false }).limit(2000),
      sb.from('workspace_settings').select('*').eq('user_id', u.id).maybeSingle(),
      sb.from('audit_logs').select('*').order('ts', { ascending: false }).limit(40)
    ]);
    if (qrsRes.error) throw new Error(qrsRes.error.message);
    const qrs = (qrsRes.data || []).map(toFrontendQr);
    let s = settingsRes.data;
    if (!s && !settingsRes.error) {
      const ins = await sb.from('workspace_settings').insert({ user_id: u.id }).select('*').single();
      s = ins.data;
    }
    return {
      qrs,
      analytics: computeAnalytics(qrs, eventsRes.data || []),
      settings: s ? { workspaceName: s.workspace_name, baseUrl: s.base_url, apiKey: s.api_key, defaultEcl: s.default_ecl } : { workspaceName: 'DynamicQR Studio', baseUrl: '', apiKey: '', defaultEcl: 'H' },
      auditLogs: (auditRes.data || []).map((l) => ({ id: l.id, ts: l.ts, actor: l.actor, action: l.action, target: l.target }))
    };
  },

  async createQr(body) {
    const sb = getBrowserSupabase();
    const u = await getCurrentUid(sb);
    const slug = (body.slug || randomSlug(6)).toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    const { data, error } = await sb
      .from('dynamic_qrs')
      .insert({
        user_id: u.id,
        slug,
        title: body.title || `QR ${slug}`,
        payload_type: body.payloadType || 'url',
        destination: body.destination || 'https://example.com',
        payload_meta: body.payloadMeta || {},
        tags: body.tags || [],
        status: body.status || 'active',
        folder: body.folder || 'General',
        expires_at: body.expiresAt ? new Date(body.expiresAt).toISOString() : null,
        fallback_url: body.fallbackUrl || '',
        max_scans: Number(body.maxScans || 0),
        burn_after_scan: Boolean(body.burnAfterScan),
        pin_code: body.pinCode || '',
        webhook_url: body.webhookUrl || '',
        utm: body.utm || { source: '', medium: '', campaign: '' },
        rules: body.rules || undefined,
        design: body.design || undefined
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return toFrontendQr(data);
  },

  async updateQr(id, patch) {
    const sb = getBrowserSupabase();
    const dbPatch = { updated_at: new Date().toISOString() };
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.slug !== undefined) dbPatch.slug = patch.slug;
    if (patch.payloadType !== undefined) dbPatch.payload_type = patch.payloadType;
    if (patch.destination !== undefined) dbPatch.destination = patch.destination;
    if (patch.payloadMeta !== undefined) dbPatch.payload_meta = patch.payloadMeta;
    if (patch.tags !== undefined) dbPatch.tags = patch.tags;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.expiresAt !== undefined) dbPatch.expires_at = patch.expiresAt || null;
    if (patch.fallbackUrl !== undefined) dbPatch.fallback_url = patch.fallbackUrl;
    if (patch.maxScans !== undefined) dbPatch.max_scans = Number(patch.maxScans || 0);
    if (patch.burnAfterScan !== undefined) dbPatch.burn_after_scan = Boolean(patch.burnAfterScan);
    if (patch.pinCode !== undefined) dbPatch.pin_code = patch.pinCode;
    if (patch.webhookUrl !== undefined) dbPatch.webhook_url = patch.webhookUrl;
    if (patch.utm !== undefined) dbPatch.utm = patch.utm;
    if (patch.rules !== undefined) dbPatch.rules = patch.rules;
    if (patch.design !== undefined) dbPatch.design = patch.design;

    const { data, error } = await sb.from('dynamic_qrs').update(dbPatch).eq('id', id).select('*').single();
    if (error) throw new Error(error.message);
    return toFrontendQr(data);
  },

  async bulkCreateQrs({ items = [], sharedDesign, folder = 'Bulk Batch', tags = ['Bulk'] }) {
    const sb = getBrowserSupabase();
    const u = await getCurrentUid(sb);
    const rows = items.slice(0, 500).map((it) => ({
      user_id: u.id,
      slug: (it.slug || randomSlug(6)).toLowerCase().replace(/[^a-z0-9-_]/g, '-'),
      title: it.title || 'Batch QR',
      destination: it.destination || 'https://example.com',
      payload_type: it.payloadType || 'url',
      folder,
      tags: it.tags || tags,
      design: sharedDesign || undefined
    }));
    const { data, error } = await sb.from('dynamic_qrs').insert(rows).select('*');
    if (error) throw new Error(error.message);
    const created = (data || []).map(toFrontendQr);
    return { created, count: created.length };
  },

  async duplicateQr(id) {
    const sb = getBrowserSupabase();
    const { data: ex } = await sb.from('dynamic_qrs').select('*').eq('id', id).single();
    const src = toFrontendQr(ex);
    return this.createQr({ ...src, title: `${src.title} (Copy)`, slug: `${src.slug}-${randomSlug(3)}` });
  },

  async deleteQr(id) {
    const sb = getBrowserSupabase();
    const { error } = await sb.from('dynamic_qrs').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async simulateScan(id, { os = 'iOS', country = 'IN' } = {}) {
    const sb = getBrowserSupabase();
    const u = await getCurrentUid(sb);
    const { data: row } = await sb.from('dynamic_qrs').select('*').eq('id', id).single();
    await sb.rpc('record_qr_scan', {
      p_qr_id: id,
      p_user_id: u.id,
      p_slug: row.slug,
      p_os: os,
      p_country: country,
      p_browser: os === 'iOS' ? 'Safari' : 'Chrome',
      p_rule_matched: 'default',
      p_latency_ms: 0.28,
      p_is_unique: true,
      p_burn: false,
      p_rules: row.rules
    });
    const { data: fresh } = await sb.from('dynamic_qrs').select('*').eq('id', id).single();
    return { qr: toFrontendQr(fresh), events: [{ latencyMs: 0.28 }] };
  },

  async getAnalytics() {
    const boot = await this.bootstrap();
    return boot.analytics;
  },

  async getSettings() {
    const boot = await this.bootstrap();
    return { settings: boot.settings, auditLogs: boot.auditLogs };
  },

  async updateSettings(body) {
    const sb = getBrowserSupabase();
    const u = await getCurrentUid(sb);
    const { data, error } = await sb
      .from('workspace_settings')
      .upsert({ user_id: u.id, workspace_name: body.workspaceName, base_url: body.baseUrl, default_ecl: body.defaultEcl }, { onConflict: 'user_id' })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return { settings: { workspaceName: data.workspace_name, baseUrl: data.base_url, apiKey: data.api_key, defaultEcl: data.default_ecl } };
  },

  async rotateApiKey() {
    const sb = getBrowserSupabase();
    const u = await getCurrentUid(sb);
    const apiKey = 'dqr_live_' + Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');
    await sb.from('workspace_settings').upsert({ user_id: u.id, api_key: apiKey }, { onConflict: 'user_id' });
    return { apiKey };
  },

  async exportAll() {
    const sb = getBrowserSupabase();
    const { data } = await sb.from('dynamic_qrs').select('*');
    return { exportedAt: new Date().toISOString(), qrs: (data || []).map(toFrontendQr) };
  },

  async importAll({ qrs = [] }) {
    let imported = 0;
    for (const q of qrs) {
      if (q?.destination) {
        await this.createQr(q);
        imported += 1;
      }
    }
    return { imported };
  }
};
