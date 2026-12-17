import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ENV_PATH = path.resolve(__dirname, '../.env');

dotenv.config({ path: ENV_PATH });

let serviceClient = null;
let anonClient = null;
const authCache = new Map(); // token -> { user, exp }

export function getSupabaseEnv() {
  if (!process.env.SUPABASE_URL && fs.existsSync(ENV_PATH)) {
    dotenv.config({ path: ENV_PATH });
  }
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_KEY ||
    ''
  ).trim();
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ''
  ).trim();

  return { url, anonKey, serviceKey };
}

export function isSupabaseConfigured() {
  const { url, anonKey, serviceKey } = getSupabaseEnv();
  return Boolean(url && anonKey && (serviceKey || anonKey) && !url.includes('your-project-ref'));
}

export function resetSupabaseClients() {
  dotenv.config({ path: ENV_PATH, override: true });
  serviceClient = null;
  anonClient = null;
  authCache.clear();
}

export function getAnonClient() {
  if (anonClient) return anonClient;
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) return null;
  anonClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return anonClient;
}

export function getServiceClient() {
  if (serviceClient) return serviceClient;
  const { url, anonKey, serviceKey } = getSupabaseEnv();
  const key = serviceKey || anonKey;
  if (!url || !key) return null;
  serviceClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return serviceClient;
}

export function getUserClient(jwt) {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${jwt}`
      }
    }
  });
}

export async function verifyBearerUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;

  const cached = authCache.get(token);
  if (cached && cached.exp > Date.now()) {
    return { user: cached.user, token };
  }

  const client = getAnonClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) {
    authCache.delete(token);
    return null;
  }

  // Cache verified JWT for 30s to keep API latency ultra-low
  authCache.set(token, { user: data.user, exp: Date.now() + 30000 });
  if (authCache.size > 500) {
    const firstKey = authCache.keys().next().value;
    authCache.delete(firstKey);
  }
  return { user: data.user, token };
}

export function saveEnvFile({ url, anonKey, serviceKey }) {
  const existingPort = process.env.PORT || '4100';
  const content = [
    `PORT=${existingPort}`,
    `SUPABASE_URL=${url.trim()}`,
    `SUPABASE_ANON_KEY=${anonKey.trim()}`,
    `SUPABASE_SERVICE_ROLE_KEY=${(serviceKey || '').trim()}`
  ].join('\n') + '\n';
  fs.writeFileSync(ENV_PATH, content, 'utf8');
  resetSupabaseClients();
}
