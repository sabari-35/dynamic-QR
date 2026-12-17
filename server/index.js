import express from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  getAnonClient,
  getServiceClient,
  getUserClient,
  verifyBearerUser,
  saveEnvFile
} from './supabase.js';
import {
  toFrontendQr,
  cacheQr,
  invalidateSlug,
  getQrBySlugFast,
  ensureUniqueSlug,
  buildDbInsert,
  buildDbPatch,
  addAuditLog,
  computeAnalyticsFromRows
} from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4100);

const app = express();
app.use(compression());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

function requireConfigured(req, res, next) {
  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      error: 'Supabase is not configured yet. Add credentials in .env or complete setup.',
      needsSetup: true
    });
  }
  next();
}

async function requireAuth(req, res, next) {
  if (!isSupabaseConfigured()) {
    return res.status(503).json({ error: 'Supabase not configured', needsSetup: true });
  }
  const auth = await verifyBearerUser(req);
  if (!auth) {
    return res.status(401).json({ error: 'Unauthorized. Please sign in.' });
  }
  req.user = auth.user;
  req.jwt = auth.token;
  req.sb = getUserClient(auth.token);
  next();
}

function detectClientMeta(req) {
  const ua = String(req.headers['user-agent'] || '');
  const simOs = req.query.sim_os ? String(req.query.sim_os) : '';
  const simCountry = req.query.sim_country ? String(req.query.sim_country) : '';

  let os = 'Desktop';
  if (simOs) os = simOs;
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';

  let browser = 'Chrome';
  if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/Edg/i.test(ua)) browser = 'Edge';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Browser';

  const lang = String(req.headers['accept-language'] || 'en-IN');
  let country = simCountry || String(req.headers['cf-ipcountry'] || req.headers['x-country'] || '');
  if (!country) {
    if (lang.includes('US')) country = 'US';
    else if (lang.includes('GB')) country = 'UK';
    else if (lang.includes('DE')) country = 'DE';
    else country = 'IN';
  }
  return { os, browser, country };
}

function appendUtm(targetUrl, utm) {
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) return targetUrl;
  if (!utm || (!utm.source && !utm.medium && !utm.campaign)) return targetUrl;
  try {
    const u = new URL(targetUrl);
    if (utm.source && !u.searchParams.has('utm_source')) u.searchParams.set('utm_source', utm.source);
    if (utm.medium && !u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', utm.medium);
    if (utm.campaign && !u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', utm.campaign);
    return u.toString();
  } catch {
    return targetUrl;
  }
}

function resolveSmartDestination(qr, meta, simHour) {
  const rules = qr.rules || {};
  let destination = qr.destination;
  let ruleMatched = 'default';

  if (rules.schedule?.enabled && rules.schedule.activeUrl) {
    const hour = typeof simHour === 'number' ? simHour : new Date().getHours();
    const start = Number(rules.schedule.startHour ?? 9);
    const end = Number(rules.schedule.endHour ?? 18);
    const inWindow = start <= end ? (hour >= start && hour < end) : (hour >= start || hour < end);
    if (inWindow) {
      destination = rules.schedule.activeUrl;
      ruleMatched = 'schedule';
    }
  }

  if (ruleMatched === 'default' && rules.geo?.enabled && Array.isArray(rules.geo.rules)) {
    const match = rules.geo.rules.find(
      (r) => r.country && r.url && r.country.toUpperCase() === meta.country.toUpperCase()
    );
    if (match) {
      destination = match.url;
      ruleMatched = `geo:${match.country.toUpperCase()}`;
    }
  }

  if (ruleMatched === 'default' && rules.device?.enabled) {
    const osLower = meta.os.toLowerCase();
    if (osLower === 'ios' && rules.device.ios) {
      destination = rules.device.ios;
      ruleMatched = 'device:iOS';
    } else if (osLower === 'android' && rules.device.android) {
      destination = rules.device.android;
      ruleMatched = 'device:Android';
    } else if (rules.device.desktop && !['ios', 'android'].includes(osLower)) {
      destination = rules.device.desktop;
      ruleMatched = 'device:Desktop';
    }
  }

  if (ruleMatched === 'default' && rules.abTest?.enabled && Array.isArray(rules.abTest.variants) && rules.abTest.variants.length > 0) {
    const variants = rules.abTest.variants.filter((v) => v.url);
    if (variants.length > 0) {
      const total = variants.reduce((acc, v) => acc + Math.max(1, Number(v.weight || 50)), 0);
      let roll = Math.random() * total;
      let chosen = variants[0];
      for (const v of variants) {
        roll -= Math.max(1, Number(v.weight || 50));
        if (roll <= 0) {
          chosen = v;
          break;
        }
      }
      chosen.scans = Number(chosen.scans || 0) + 1;
      destination = chosen.url;
      ruleMatched = `ab:${chosen.id || chosen.label}`;
    }
  }

  return {
    destination: appendUtm(destination, qr.utm),
    ruleMatched
  };
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderStatusPage({ title, subtitle, badge, accent = '#ff7417', pinFormAction = '', ctaHref = '', ctaLabel = '', copyText = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)} — DynamicQR</title>
<link href="https://fonts.googleapis.com/css2?family=Pacifico&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#eef0f5; font-family:'Plus Jakarta Sans',sans-serif; color:#1e293b; padding:20px; }
  .card { max-width:410px; width:100%; background:#eef0f5; border-radius:26px; padding:32px 26px; box-shadow:-10px -10px 22px rgba(255,255,255,.9), 10px 10px 22px rgba(173,184,200,.48); border:1px solid rgba(255,255,255,.72); text-align:center; }
  .logo { font-family:'Pacifico',cursive; font-size:30px; color:#ff7417; margin-bottom:14px; }
  .badge { display:inline-block; padding:6px 14px; border-radius:999px; font-size:12px; font-weight:800; color:${accent}; background:#eef0f5; box-shadow:inset 3px 3px 6px rgba(173,184,200,.45), inset -3px -3px 6px rgba(255,255,255,.88); margin-bottom:14px; }
  h1 { margin:0 0 8px; font-size:22px; font-weight:800; }
  p { margin:0 0 20px; color:#64748b; font-size:14px; line-height:1.55; word-break:break-word; }
  input { width:100%; box-sizing:border-box; padding:14px 16px; border:none; outline:none; border-radius:16px; background:#eef0f5; box-shadow:inset 4px 4px 8px rgba(173,184,200,.48), inset -4px -4px 8px rgba(255,255,255,.88); font-size:18px; text-align:center; letter-spacing:4px; font-weight:800; color:#1e293b; margin-bottom:16px; }
  .btn { display:block; width:100%; box-sizing:border-box; text-decoration:none; border:none; border-radius:16px; padding:14px; font-weight:800; font-size:15px; color:#fff; background:linear-gradient(135deg,#ff852e,#f96306); box-shadow:0 8px 20px rgba(255,116,23,.35); cursor:pointer; }
</style>
</head>
<body>
  <div class="card">
    <div class="logo">DynamicQR</div>
    <div class="badge">${escapeHtml(badge)}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(subtitle)}</p>
    ${pinFormAction ? `<form method="POST" action="${escapeHtml(pinFormAction)}">
      <input type="password" inputmode="numeric" autocomplete="one-time-code" name="pin" placeholder="ENTER PIN" required autofocus />
      <button class="btn" type="submit">Unlock &amp; Continue &rarr;</button>
    </form>` : ''}
    ${ctaHref ? `<a class="btn" href="${escapeHtml(ctaHref)}">${escapeHtml(ctaLabel || 'Open Now')}</a>` : ''}
    ${copyText ? `<button class="btn" type="button" onclick="navigator.clipboard.writeText('${escapeHtml(copyText)}');this.textContent='Copied!'">Copy Password</button>` : ''}
  </div>
</body>
</html>`;
}

const GRANT_FIX_SQL = `grant usage on schema public to anon, authenticated, service_role;
grant all on table public.dynamic_qrs, public.qr_scan_events, public.workspace_settings, public.audit_logs to postgres, service_role;
grant select, insert, update, delete on table public.dynamic_qrs, public.qr_scan_events, public.workspace_settings, public.audit_logs to authenticated;
grant execute on function public.record_qr_scan(uuid, uuid, text, text, text, text, text, numeric, boolean, boolean, jsonb) to anon, authenticated, service_role;`;

// ==================== HEALTH & SETUP ====================
app.get('/api/health', async (req, res) => {
  const configured = isSupabaseConfigured();
  let schemaReady = false;
  let permissionDenied = false;
  let dbError = '';

  if (configured) {
    try {
      const svc = getServiceClient();
      const { error } = await svc.from('dynamic_qrs').select('id').limit(1);
      if (!error) {
        schemaReady = true;
      } else {
        dbError = error.message;
        permissionDenied = error.code === '42501' || /permission denied/i.test(error.message);
      }
    } catch (err) {
      dbError = err.message;
    }
  }

  res.json({
    reachable: true,
    configured,
    schemaReady,
    permissionDenied,
    dbError,
    grantSql: permissionDenied ? GRANT_FIX_SQL : ''
  });
});

app.post('/api/setup/supabase', async (req, res) => {
  if (isSupabaseConfigured()) {
    return res.status(403).json({ error: 'Supabase is already configured in .env' });
  }
  const { url, anonKey, serviceKey } = req.body || {};
  if (!url || !anonKey) {
    return res.status(400).json({ error: 'SUPABASE_URL and SUPABASE_ANON_KEY are required.' });
  }
  try {
    const testClient = createClient(url.trim(), (serviceKey || anonKey).trim(), {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { error } = await testClient.from('dynamic_qrs').select('id').limit(1);
    // If table doesn't exist yet, error code 42P01 / PGRST205 means connection succeeded, schema needs running
    if (error && !/dynamic_qrs|schema cache|does not exist/i.test(error.message)) {
      return res.status(400).json({ error: `Connection check failed: ${error.message}` });
    }
    saveEnvFile({ url, anonKey, serviceKey });
    res.json({
      ok: true,
      schemaReady: !error,
      message: error
        ? 'Connected! Now run supabase/schema.sql in your Supabase SQL Editor.'
        : 'Connected to Supabase and schema verified!'
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== SUPABASE AUTH ====================
app.post('/api/auth/login', requireConfigured, async (req, res) => {
  const { email, password, role } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const anon = getAnonClient();
  const { data, error } = await anon.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.session) {
    return res.status(401).json({ error: error?.message || 'Invalid credentials' });
  }

  const u = data.user;
  res.json({
    token: data.session.access_token,
    refreshToken: data.session.refresh_token,
    user: {
      id: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.email.split('@')[0],
      role: role || u.user_metadata?.role || 'admin'
    }
  });
});

app.post('/api/auth/register', requireConfigured, async (req, res) => {
  const { name, email, password, role = 'admin' } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const anon = getAnonClient();
  const { data, error } = await anon.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        full_name: name || email.split('@')[0],
        role
      }
    }
  });
  if (error) return res.status(400).json({ error: error.message });

  if (!data.session) {
    return res.status(200).json({
      requiresEmailConfirmation: true,
      message: 'Account created! Please check your email inbox to confirm your Supabase account before signing in.'
    });
  }

  const u = data.user;
  res.status(201).json({
    token: data.session.access_token,
    refreshToken: data.session.refresh_token,
    user: {
      id: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.email.split('@')[0],
      role
    }
  });
});

app.post('/api/auth/refresh', requireConfigured, async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) return res.status(400).json({ error: 'Missing refresh token' });
  const anon = getAnonClient();
  const { data, error } = await anon.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session) return res.status(401).json({ error: 'Session expired' });
  const u = data.user;
  res.json({
    token: data.session.access_token,
    refreshToken: data.session.refresh_token,
    user: {
      id: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.email.split('@')[0],
      role: u.user_metadata?.role || 'admin'
    }
  });
});

app.post('/api/auth/oauth', requireConfigured, async (req, res) => {
  const { redirectTo } = req.body || {};
  const anon = getAnonClient();
  const { data, error } = await anon.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectTo || undefined, skipBrowserRedirect: true }
  });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ url: data.url });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const u = req.user;
  res.json({
    user: {
      id: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.email.split('@')[0],
      role: u.user_metadata?.role || 'admin'
    }
  });
});

// ==================== CONSOLIDATED BOOTSTRAP (1 ROUNDTRIP) ====================
app.get('/api/bootstrap', requireAuth, async (req, res) => {
  const since = new Date(Date.now() - 14 * 86400000).toISOString();
  const [qrsRes, eventsRes, settingsRes, auditRes] = await Promise.all([
    req.sb.from('dynamic_qrs').select('*').order('updated_at', { ascending: false }),
    req.sb.from('qr_scan_events').select('*').gte('ts', since).order('ts', { ascending: false }).limit(2000),
    req.sb.from('workspace_settings').select('*').eq('user_id', req.user.id).maybeSingle(),
    req.sb.from('audit_logs').select('*').order('ts', { ascending: false }).limit(40)
  ]);

  if (qrsRes.error) return res.status(500).json({ error: qrsRes.error.message });

  const qrs = (qrsRes.data || []).map(toFrontendQr);
  for (const q of qrs) cacheQr(q);

  let settingsRow = settingsRes.data;
  if (!settingsRow && !settingsRes.error) {
    const insertRes = await req.sb
      .from('workspace_settings')
      .insert({ user_id: req.user.id })
      .select('*')
      .single();
    settingsRow = insertRes.data;
  }

  const analytics = computeAnalyticsFromRows(qrs, eventsRes.data || []);

  res.json({
    qrs,
    analytics,
    settings: settingsRow
      ? {
          workspaceName: settingsRow.workspace_name,
          baseUrl: settingsRow.base_url,
          apiKey: settingsRow.api_key,
          defaultEcl: settingsRow.default_ecl,
          webhookSecret: settingsRow.webhook_secret,
          fastCacheEnabled: settingsRow.fast_cache_enabled
        }
      : { workspaceName: 'DynamicQR Studio', baseUrl: '', apiKey: '', defaultEcl: 'H' },
    auditLogs: (auditRes.data || []).map((l) => ({
      id: l.id,
      ts: l.ts,
      actor: l.actor,
      action: l.action,
      target: l.target
    }))
  });
});

// ==================== QR CRUD ROUTES ====================
app.get('/api/qrs', requireAuth, async (req, res) => {
  const { data, error } = await req.sb.from('dynamic_qrs').select('*').order('updated_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  const items = (data || []).map(toFrontendQr);
  for (const q of items) cacheQr(q);
  res.json({ items, total: items.length });
});

app.post('/api/qrs', requireAuth, async (req, res) => {
  const slug = await ensureUniqueSlug(req.sb, req.body?.slug);
  const insertRow = buildDbInsert(req.body || {}, req.user.id, slug);
  const { data, error } = await req.sb.from('dynamic_qrs').insert(insertRow).select('*').single();
  if (error) return res.status(400).json({ error: error.message });
  const created = toFrontendQr(data);
  cacheQr(created);
  addAuditLog(req.sb, req.user.id, req.user.email, 'Created Dynamic QR', created.slug);
  res.status(201).json(created);
});

app.post('/api/qrs/bulk', requireAuth, async (req, res) => {
  const { items = [], sharedDesign, folder = 'Bulk Batch', tags = ['Bulk'] } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Provide an array of items' });
  }

  const slice = items.slice(0, 500);
  const rows = [];
  for (const item of slice) {
    const slug = await ensureUniqueSlug(req.sb, item.slug);
    rows.push(
      buildDbInsert(
        {
          title: item.title || slug,
          destination: item.destination || 'https://example.com',
          payloadType: item.payloadType || 'url',
          folder,
          tags: item.tags || tags,
          design: sharedDesign
        },
        req.user.id,
        slug
      )
    );
  }

  const { data, error } = await req.sb.from('dynamic_qrs').insert(rows).select('*');
  if (error) return res.status(400).json({ error: error.message });

  const created = (data || []).map(toFrontendQr);
  for (const q of created) cacheQr(q);
  addAuditLog(req.sb, req.user.id, req.user.email, `Bulk Created ${created.length} QRs`, folder);
  res.status(201).json({ created, count: created.length });
});

app.patch('/api/qrs/:id', requireAuth, async (req, res) => {
  const { data: existing, error: findErr } = await req.sb
    .from('dynamic_qrs')
    .select('*')
    .eq('id', req.params.id)
    .maybeSingle();

  if (findErr || !existing) return res.status(404).json({ error: 'QR not found' });

  const patch = { ...req.body };
  if (patch.slug && patch.slug.toLowerCase() !== existing.slug.toLowerCase()) {
    invalidateSlug(existing.slug);
    patch.slug = await ensureUniqueSlug(req.sb, patch.slug);
  }

  const dbPatch = buildDbPatch(patch);
  const { data, error } = await req.sb
    .from('dynamic_qrs')
    .update(dbPatch)
    .eq('id', req.params.id)
    .select('*')
    .single();

  if (error) return res.status(400).json({ error: error.message });
  const updated = toFrontendQr(data);
  cacheQr(updated);
  addAuditLog(req.sb, req.user.id, req.user.email, 'Updated Dynamic QR', updated.slug);
  res.json(updated);
});

app.post('/api/qrs/:id/duplicate', requireAuth, async (req, res) => {
  const { data: existing, error: findErr } = await req.sb
    .from('dynamic_qrs')
    .select('*')
    .eq('id', req.params.id)
    .maybeSingle();
  if (findErr || !existing) return res.status(404).json({ error: 'QR not found' });

  const src = toFrontendQr(existing);
  const slug = await ensureUniqueSlug(req.sb, `${src.slug}-copy`);
  const insertRow = buildDbInsert(
    { ...src, title: `${src.title} (Copy)`, slug },
    req.user.id,
    slug
  );
  const { data, error } = await req.sb.from('dynamic_qrs').insert(insertRow).select('*').single();
  if (error) return res.status(400).json({ error: error.message });

  const copy = toFrontendQr(data);
  cacheQr(copy);
  addAuditLog(req.sb, req.user.id, req.user.email, 'Duplicated Dynamic QR', copy.slug);
  res.status(201).json(copy);
});

app.delete('/api/qrs/:id', requireAuth, async (req, res) => {
  const { data: existing } = await req.sb
    .from('dynamic_qrs')
    .select('slug')
    .eq('id', req.params.id)
    .maybeSingle();

  const { error } = await req.sb.from('dynamic_qrs').delete().eq('id', req.params.id);
  if (error) return res.status(400).json({ error: error.message });

  if (existing?.slug) {
    invalidateSlug(existing.slug);
    addAuditLog(req.sb, req.user.id, req.user.email, 'Deleted Dynamic QR', existing.slug);
  }
  res.json({ ok: true });
});

app.post('/api/qrs/:id/simulate-scan', requireAuth, async (req, res) => {
  const { data: row, error } = await req.sb
    .from('dynamic_qrs')
    .select('*')
    .eq('id', req.params.id)
    .maybeSingle();
  if (error || !row) return res.status(404).json({ error: 'QR not found' });

  const qr = toFrontendQr(row);
  const { os = 'iOS', country = 'IN', count = 1, simHour } = req.body || {};
  const n = Math.min(25, Math.max(1, Number(count)));
  const svc = getServiceClient();
  let lastResolution = null;
  const events = [];

  for (let i = 0; i < n; i++) {
    const start = process.hrtime.bigint();
    const meta = { os, country, browser: os === 'iOS' ? 'Safari' : 'Chrome' };
    const resolved = resolveSmartDestination(qr, meta, typeof simHour === 'number' ? simHour : undefined);
    const elapsedMs = Number(Math.max(0.15, Number(process.hrtime.bigint() - start) / 1e6).toFixed(2));
    lastResolution = resolved;
    events.push({ os, country, ruleMatched: resolved.ruleMatched, latencyMs: elapsedMs });

    await svc.rpc('record_qr_scan', {
      p_qr_id: qr.id,
      p_user_id: qr.userId,
      p_slug: qr.slug,
      p_os: os,
      p_country: country,
      p_browser: meta.browser,
      p_rule_matched: resolved.ruleMatched,
      p_latency_ms: elapsedMs,
      p_is_unique: i % 2 === 0,
      p_burn: qr.burnAfterScan,
      p_rules: qr.rules
    });
  }

  const { data: fresh } = await req.sb.from('dynamic_qrs').select('*').eq('id', qr.id).single();
  const updated = toFrontendQr(fresh);
  cacheQr(updated);
  res.json({ qr: updated, events, lastResolution });
});

// ==================== ANALYTICS & SETTINGS ====================
app.get('/api/analytics', requireAuth, async (req, res) => {
  const since = new Date(Date.now() - 14 * 86400000).toISOString();
  const [qrsRes, eventsRes] = await Promise.all([
    req.sb.from('dynamic_qrs').select('*'),
    req.sb.from('qr_scan_events').select('*').gte('ts', since).order('ts', { ascending: false }).limit(2000)
  ]);
  if (qrsRes.error) return res.status(500).json({ error: qrsRes.error.message });
  const qrs = (qrsRes.data || []).map(toFrontendQr);
  res.json(computeAnalyticsFromRows(qrs, eventsRes.data || []));
});

app.get('/api/settings', requireAuth, async (req, res) => {
  const [settingsRes, auditRes] = await Promise.all([
    req.sb.from('workspace_settings').select('*').eq('user_id', req.user.id).maybeSingle(),
    req.sb.from('audit_logs').select('*').order('ts', { ascending: false }).limit(50)
  ]);
  const s = settingsRes.data;
  res.json({
    settings: s
      ? {
          workspaceName: s.workspace_name,
          baseUrl: s.base_url,
          apiKey: s.api_key,
          defaultEcl: s.default_ecl,
          webhookSecret: s.webhook_secret,
          fastCacheEnabled: s.fast_cache_enabled
        }
      : { workspaceName: 'DynamicQR Studio', baseUrl: '', apiKey: '', defaultEcl: 'H' },
    auditLogs: (auditRes.data || []).map((l) => ({
      id: l.id,
      ts: l.ts,
      actor: l.actor,
      action: l.action,
      target: l.target
    }))
  });
});

app.patch('/api/settings', requireAuth, async (req, res) => {
  const body = req.body || {};
  const patch = {
    user_id: req.user.id,
    workspace_name: body.workspaceName || 'DynamicQR Studio',
    base_url: body.baseUrl || '',
    default_ecl: body.defaultEcl || 'H',
    updated_at: new Date().toISOString()
  };
  const { data, error } = await req.sb
    .from('workspace_settings')
    .upsert(patch, { onConflict: 'user_id' })
    .select('*')
    .single();
  if (error) return res.status(400).json({ error: error.message });
  addAuditLog(req.sb, req.user.id, req.user.email, 'Updated Workspace Settings', 'settings');
  res.json({
    settings: {
      workspaceName: data.workspace_name,
      baseUrl: data.base_url,
      apiKey: data.api_key,
      defaultEcl: data.default_ecl
    }
  });
});

app.post('/api/settings/rotate-key', requireAuth, async (req, res) => {
  const apiKey = 'dqr_live_' + crypto.randomBytes(12).toString('hex');
  const { error } = await req.sb
    .from('workspace_settings')
    .upsert({ user_id: req.user.id, api_key: apiKey, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) return res.status(400).json({ error: error.message });
  addAuditLog(req.sb, req.user.id, req.user.email, 'Rotated API Key', 'security');
  res.json({ apiKey });
});

app.get('/api/export', requireAuth, async (req, res) => {
  const { data, error } = await req.sb.from('dynamic_qrs').select('*');
  if (error) return res.status(500).json({ error: error.message });
  res.json({ exportedAt: new Date().toISOString(), qrs: (data || []).map(toFrontendQr) });
});

app.post('/api/import', requireAuth, async (req, res) => {
  const { qrs = [] } = req.body || {};
  const rows = [];
  for (const item of qrs.slice(0, 500)) {
    if (item?.destination) {
      const slug = await ensureUniqueSlug(req.sb, item.slug);
      rows.push(buildDbInsert(item, req.user.id, slug));
    }
  }
  if (rows.length === 0) return res.json({ imported: 0 });
  const { data, error } = await req.sb.from('dynamic_qrs').insert(rows).select('*');
  if (error) return res.status(400).json({ error: error.message });
  for (const q of (data || []).map(toFrontendQr)) cacheQr(q);
  res.json({ imported: (data || []).length });
});

// ==================== ULTRA-FAST PUBLIC SMART REDIRECT ENGINE ====================
async function handleRedirect(req, res, unlockedPin = false) {
  if (!isSupabaseConfigured()) {
    return res.status(503).send(
      renderStatusPage({
        title: 'Engine Not Configured',
        subtitle: 'Connect your Supabase credentials to activate dynamic QR redirects.',
        badge: 'SETUP REQUIRED'
      })
    );
  }

  const start = process.hrtime.bigint();
  const qr = await getQrBySlugFast(req.params.slug);
  if (!qr) {
    return res.status(404).send(
      renderStatusPage({
        title: 'QR Link Not Found',
        subtitle: `No dynamic QR code is registered for "${req.params.slug}".`,
        badge: '404 • UNKNOWN SLUG',
        accent: '#ef4444'
      })
    );
  }

  if (qr.status !== 'active') {
    if (qr.fallbackUrl) return res.redirect(302, qr.fallbackUrl);
    return res.status(410).send(
      renderStatusPage({
        title: 'Campaign Paused',
        subtitle: `"${qr.title}" is currently paused by the workspace administrator.`,
        badge: 'PAUSED',
        accent: '#f59e0b'
      })
    );
  }

  if (qr.expiresAt && new Date(qr.expiresAt).getTime() < Date.now()) {
    if (qr.fallbackUrl) return res.redirect(302, qr.fallbackUrl);
    return res.status(410).send(
      renderStatusPage({
        title: 'QR Code Expired',
        subtitle: `This dynamic QR code expired on ${new Date(qr.expiresAt).toLocaleDateString()}.`,
        badge: 'EXPIRED',
        accent: '#ef4444'
      })
    );
  }

  if (qr.maxScans > 0 && qr.scans >= qr.maxScans) {
    if (qr.fallbackUrl) return res.redirect(302, qr.fallbackUrl);
    return res.status(429).send(
      renderStatusPage({
        title: 'Scan Limit Reached',
        subtitle: `This QR reached its maximum capacity of ${qr.maxScans} scans.`,
        badge: 'LIMIT REACHED',
        accent: '#ef4444'
      })
    );
  }

  if (qr.pinCode && !unlockedPin) {
    return res.status(200).send(
      renderStatusPage({
        title: qr.title,
        subtitle: 'This dynamic QR is PIN-protected. Enter the access PIN to continue.',
        badge: '🔐 PIN PROTECTED',
        accent: '#3b82f6',
        pinFormAction: `/r/${encodeURIComponent(qr.slug)}/unlock`
      })
    );
  }

  const meta = detectClientMeta(req);
  const simHour = req.query.sim_hour !== undefined ? Number(req.query.sim_hour) : undefined;
  const resolved = resolveSmartDestination(qr, meta, simHour);
  const elapsedMs = Number(Math.max(0.15, Number(process.hrtime.bigint() - start) / 1e6).toFixed(2));

  // Optimistically update hot cache & fire Supabase RPC asynchronously so HTTP redirect is instant!
  qr.scans += 1;
  qr.uniqueEst += 1;
  if (qr.burnAfterScan && qr.scans >= 1) qr.status = 'paused';
  cacheQr(qr);

  const svc = getServiceClient();
  svc
    ?.rpc('record_qr_scan', {
      p_qr_id: qr.id,
      p_user_id: qr.userId,
      p_slug: qr.slug,
      p_os: meta.os,
      p_country: meta.country,
      p_browser: meta.browser,
      p_rule_matched: resolved.ruleMatched,
      p_latency_ms: elapsedMs,
      p_is_unique: true,
      p_burn: qr.burnAfterScan,
      p_rules: qr.rules
    })
    .then(() => {})
    .catch(() => {});

  if (qr.webhookUrl && /^https?:\/\//i.test(qr.webhookUrl)) {
    fetch(qr.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'qr.scanned',
        slug: qr.slug,
        title: qr.title,
        ruleMatched: resolved.ruleMatched,
        destination: resolved.destination,
        os: meta.os,
        country: meta.country,
        ts: new Date().toISOString()
      })
    }).catch(() => {});
  }

  if (qr.payloadType === 'vcard') {
    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${qr.slug}.vcf"`);
    return res.send(resolved.destination);
  }

  if (qr.payloadType === 'event') {
    const ics = `BEGIN:VCALENDAR\nVERSION:2.0\n${resolved.destination}\nEND:VCALENDAR`;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${qr.slug}.ics"`);
    return res.send(ics);
  }

  if (qr.payloadType === 'upi') {
    return res.status(200).send(
      renderStatusPage({
        title: qr.title,
        subtitle: `Pay via any UPI app (${qr.payloadMeta?.upiId || 'Instant UPI'})`,
        badge: `⚡ ${elapsedMs}ms`,
        accent: '#10b981',
        ctaHref: resolved.destination,
        ctaLabel: 'Open UPI App & Pay →'
      })
    );
  }

  if (qr.payloadType === 'wifi') {
    const ssid = qr.payloadMeta?.ssid || 'Guest Wi-Fi';
    const pass = qr.payloadMeta?.password || '';
    return res.status(200).send(
      renderStatusPage({
        title: `Wi-Fi: ${ssid}`,
        subtitle: pass ? `Network Password: ${pass}` : 'Open Network (No Password)',
        badge: '📶 WI-FI ACCESS',
        accent: '#3b82f6',
        copyText: pass
      })
    );
  }

  if (/^https?:\/\//i.test(resolved.destination)) {
    return res.redirect(302, resolved.destination);
  }

  return res.status(200).send(
    renderStatusPage({
      title: qr.title,
      subtitle: resolved.destination,
      badge: `⚡ RESOLVED IN ${elapsedMs}ms`,
      accent: '#10b981'
    })
  );
}

app.get(['/r/:slug', '/api/r/:slug'], (req, res) => handleRedirect(req, res, false));

app.post(['/r/:slug/unlock', '/api/r/:slug/unlock'], async (req, res) => {
  const qr = await getQrBySlugFast(req.params.slug);
  if (!qr) return handleRedirect(req, res, false);
  const pin = String(req.body?.pin || '').trim();
  if (pin !== qr.pinCode) {
    return res.status(403).send(
      renderStatusPage({
        title: 'Incorrect PIN',
        subtitle: 'The PIN you entered did not match. Please try again.',
        badge: 'ACCESS DENIED',
        accent: '#ef4444',
        pinFormAction: `/r/${encodeURIComponent(qr.slug)}/unlock`
      })
    );
  }
  return handleRedirect(req, res, true);
});

// Serve built frontend if present (local/VPS; Vercel serves dist/ via CDN)
const distDir = path.resolve(__dirname, '../dist');
if (!process.env.VERCEL && fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/r/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

if (!process.env.VERCEL && !process.env.NETLIFY) {
  app.listen(PORT, () => {
    console.log(`DynamicQR engine listening on http://localhost:${PORT} (Supabase: ${isSupabaseConfigured() ? 'Configured' : 'Pending Setup'})`);
  });
}

export default app;
