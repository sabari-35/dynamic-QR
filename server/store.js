import crypto from 'node:crypto';
import { getServiceClient } from './supabase.js';

const slugCache = new Map(); // lowerSlug -> { qr, exp }
const CACHE_TTL_MS = 60000;

export function randomSlug(len = 6) {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function toFrontendQr(row) {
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

export function cacheQr(qr) {
  if (!qr?.slug) return;
  slugCache.set(qr.slug.toLowerCase(), { qr, exp: Date.now() + CACHE_TTL_MS });
}

export function invalidateSlug(slug) {
  if (!slug) return;
  slugCache.delete(slug.toLowerCase());
}

export async function getQrBySlugFast(slug) {
  const key = String(slug || '').toLowerCase();
  if (!key) return null;

  const hit = slugCache.get(key);
  if (hit && hit.exp > Date.now()) {
    return hit.qr;
  }

  const svc = getServiceClient();
  if (!svc) return null;

  const { data, error } = await svc
    .from('dynamic_qrs')
    .select('*')
    .ilike('slug', key)
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  const qr = toFrontendQr(data);
  cacheQr(qr);
  return qr;
}

export async function ensureUniqueSlug(client, preferred) {
  const clean = String(preferred || '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);

  const svc = getServiceClient() || client;
  if (clean) {
    const { data } = await svc.from('dynamic_qrs').select('id').ilike('slug', clean).limit(1);
    if (!data || data.length === 0) return clean;
  }

  for (let i = 0; i < 6; i++) {
    const candidate = clean ? `${clean}-${randomSlug(3)}` : randomSlug(6);
    const { data } = await svc.from('dynamic_qrs').select('id').ilike('slug', candidate).limit(1);
    if (!data || data.length === 0) return candidate;
  }
  return `${randomSlug(4)}${Date.now().toString(36).slice(-3)}`;
}

export function buildDbInsert(input, userId, slug) {
  return {
    user_id: userId,
    slug,
    title: String(input.title || `QR ${slug}`).trim(),
    payload_type: input.payloadType || 'url',
    destination: String(input.destination || 'https://example.com').trim(),
    payload_meta: input.payloadMeta || {},
    tags: Array.isArray(input.tags) ? input.tags : [],
    status: input.status || 'active',
    folder: input.folder || 'General',
    expires_at: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
    fallback_url: input.fallbackUrl || '',
    max_scans: Number(input.maxScans || 0),
    burn_after_scan: Boolean(input.burnAfterScan),
    pin_code: input.pinCode ? String(input.pinCode) : '',
    webhook_url: input.webhookUrl || '',
    utm: input.utm || { source: '', medium: '', campaign: '' },
    rules: input.rules || {
      device: { enabled: false, ios: '', android: '', desktop: '' },
      schedule: { enabled: false, startHour: 9, endHour: 18, activeUrl: '' },
      geo: { enabled: false, rules: [] },
      abTest: { enabled: false, variants: [] }
    },
    design: input.design || {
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

export function buildDbPatch(patch) {
  const out = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) out.title = String(patch.title).trim();
  if (patch.slug !== undefined) out.slug = String(patch.slug).trim();
  if (patch.payloadType !== undefined) out.payload_type = patch.payloadType;
  if (patch.destination !== undefined) out.destination = String(patch.destination).trim();
  if (patch.payloadMeta !== undefined) out.payload_meta = patch.payloadMeta;
  if (patch.tags !== undefined) out.tags = patch.tags;
  if (patch.status !== undefined) out.status = patch.status;
  if (patch.folder !== undefined) out.folder = patch.folder;
  if (patch.expiresAt !== undefined) out.expires_at = patch.expiresAt ? new Date(patch.expiresAt).toISOString() : null;
  if (patch.fallbackUrl !== undefined) out.fallback_url = patch.fallbackUrl;
  if (patch.maxScans !== undefined) out.max_scans = Number(patch.maxScans || 0);
  if (patch.burnAfterScan !== undefined) out.burn_after_scan = Boolean(patch.burnAfterScan);
  if (patch.pinCode !== undefined) out.pin_code = String(patch.pinCode || '');
  if (patch.webhookUrl !== undefined) out.webhook_url = patch.webhookUrl;
  if (patch.utm !== undefined) out.utm = patch.utm;
  if (patch.rules !== undefined) out.rules = patch.rules;
  if (patch.design !== undefined) out.design = patch.design;
  return out;
}

export async function addAuditLog(client, userId, actor, action, target = '') {
  try {
    await client.from('audit_logs').insert({
      user_id: userId,
      actor,
      action,
      target: String(target || '')
    });
  } catch {
    // non-critical
  }
}

export function computeAnalyticsFromRows(qrs, events) {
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
    const dt = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
    dayBuckets.set(dt, 0);
  }

  const osMap = new Map();
  const countryMap = new Map();
  const ruleMap = new Map();
  let totalLatency = 0;

  for (const ev of events) {
    const ts = ev.ts || '';
    const dayKey = ts.slice(0, 10);
    if (dayKey === todayKey) todayScans += 1;
    if (dayBuckets.has(dayKey)) {
      dayBuckets.set(dayKey, dayBuckets.get(dayKey) + 1);
    }
    osMap.set(ev.os || 'Desktop', (osMap.get(ev.os || 'Desktop') || 0) + 1);
    countryMap.set(ev.country || 'IN', (countryMap.get(ev.country || 'IN') || 0) + 1);
    const rm = ev.rule_matched || ev.ruleMatched || 'default';
    ruleMap.set(rm, (ruleMap.get(rm) || 0) + 1);
    totalLatency += Number(ev.latency_ms ?? ev.latencyMs ?? 0.30);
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
    dailySeries: Array.from(dayBuckets.entries()).map(([date, count]) => ({
      date,
      label: date.slice(5),
      count
    })),
    osBreakdown: Array.from(osMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    countryBreakdown: Array.from(countryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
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
