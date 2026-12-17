-- DynamicQR Supabase Postgres Schema
-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql)

create extension if not exists pgcrypto;

-- 1. Dynamic QR Codes
create table if not exists public.dynamic_qrs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique,
  title text not null,
  payload_type text not null default 'url',
  destination text not null,
  payload_meta jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'paused')),
  folder text not null default 'General',
  scans bigint not null default 0,
  unique_est bigint not null default 0,
  expires_at timestamptz null,
  fallback_url text not null default '',
  max_scans integer not null default 0,
  burn_after_scan boolean not null default false,
  pin_code text not null default '',
  webhook_url text not null default '',
  utm jsonb not null default '{"source":"","medium":"","campaign":""}'::jsonb,
  rules jsonb not null default '{"device":{"enabled":false,"ios":"","android":"","desktop":""},"schedule":{"enabled":false,"startHour":9,"endHour":18,"activeUrl":""},"geo":{"enabled":false,"rules":[]},"abTest":{"enabled":false,"variants":[]}}'::jsonb,
  design jsonb not null default '{"fgColor":"#1e293b","bgColor":"#ffffff","useGradient":true,"gradientEnd":"#ff7417","dotStyle":"rounded","eyeStyle":"rounded","eyeColor":"#ff7417","ecl":"H","frameText":"SCAN ME","frameColor":"#ff7417","logoEmoji":"","logoDataUrl":""}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


create index if not exists idx_dynamic_qrs_slug on public.dynamic_qrs (lower(slug));
create index if not exists idx_dynamic_qrs_user_updated on public.dynamic_qrs (user_id, updated_at desc);

-- 2. Scan Telemetry Events
create table if not exists public.qr_scan_events (
  id uuid primary key default gen_random_uuid(),
  qr_id uuid not null references public.dynamic_qrs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  ts timestamptz not null default now(),
  os text not null default 'Desktop',
  country text not null default 'IN',
  browser text not null default 'Chrome',
  rule_matched text not null default 'default',
  latency_ms numeric(8,2) not null default 0.30
);

create index if not exists idx_qr_scan_events_user_ts on public.qr_scan_events (user_id, ts desc);
create index if not exists idx_qr_scan_events_qr_ts on public.qr_scan_events (qr_id, ts desc);

-- 3. Workspace Settings
create table if not exists public.workspace_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace_name text not null default 'DynamicQR Studio',
  base_url text not null default '',
  api_key text not null default ('dqr_live_' || encode(gen_random_bytes(12), 'hex')),
  default_ecl text not null default 'H',
  webhook_secret text not null default ('whsec_' || encode(gen_random_bytes(10), 'hex')),
  fast_cache_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 4. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ts timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text not null default ''
);

create index if not exists idx_audit_logs_user_ts on public.audit_logs (user_id, ts desc);

-- Enable Row Level Security
alter table public.dynamic_qrs enable row level security;
alter table public.qr_scan_events enable row level security;
alter table public.workspace_settings enable row level security;
alter table public.audit_logs enable row level security;

-- Owner policies
drop policy if exists "qrs_owner_all" on public.dynamic_qrs;
create policy "qrs_owner_all" on public.dynamic_qrs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "events_owner_all" on public.qr_scan_events;
create policy "events_owner_all" on public.qr_scan_events
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "settings_owner_all" on public.workspace_settings;
create policy "settings_owner_all" on public.workspace_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "audit_owner_all" on public.audit_logs;
create policy "audit_owner_all" on public.audit_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Atomic Scan Recorder RPC (single fast DB call for scan telemetry + counters)
create or replace function public.record_qr_scan(
  p_qr_id uuid,
  p_user_id uuid,
  p_slug text,
  p_os text,
  p_country text,
  p_browser text,
  p_rule_matched text,
  p_latency_ms numeric,
  p_is_unique boolean default true,
  p_burn boolean default false,
  p_rules jsonb default null
)
returns void
language plpgsql
security definer
as $$
begin
  update public.dynamic_qrs
  set
    scans = scans + 1,
    unique_est = unique_est + case when p_is_unique then 1 else 0 end,
    status = case when p_burn then 'paused' else status end,
    rules = coalesce(p_rules, rules),
    updated_at = now()
  where id = p_qr_id;

  insert into public.qr_scan_events (qr_id, user_id, slug, os, country, browser, rule_matched, latency_ms)
  values (p_qr_id, p_user_id, p_slug, p_os, p_country, p_browser, p_rule_matched, p_latency_ms);
end;
$$;

-- Explicit role grants (prevents 42501 permission denied for service_role / authenticated)
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.dynamic_qrs, public.qr_scan_events, public.workspace_settings, public.audit_logs to postgres, service_role;
grant select, insert, update, delete on table public.dynamic_qrs, public.qr_scan_events, public.workspace_settings, public.audit_logs to authenticated;
grant execute on function public.record_qr_scan(uuid, uuid, text, text, text, text, text, numeric, boolean, boolean, jsonb) to anon, authenticated, service_role;

