import React, { useState } from 'react';
import { Database, CheckCircle2, ArrowRight, RefreshCw, Key, Copy, AlertTriangle } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle.jsx';
import { api, isDirectMode } from '../lib/api.js';

export function SupabaseSetupScreen({ theme, onToggleTheme, health, onReady, onBypassToAuth }) {
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [serviceKey, setServiceKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);

  const handleConnect = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await api.setupSupabase({ url, anonKey, serviceKey });
      setStatusMsg(res.message);
      await onReady();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRecheck = async () => {
    setBusy(true);
    setError('');
    try {
      await onReady();
    } finally {
      setBusy(false);
    }
  };

  const copySql = (sqlText) => {
    navigator.clipboard?.writeText(sqlText);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  return (
    <div style={{ minHeight: '100vh', padding: '18px 16px 36px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 540, display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>

      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        <div className="font-brand" style={{ fontSize: 40, color: 'var(--accent)', lineHeight: 1.15 }}>
          DynamicQR
        </div>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.18em', color: 'var(--text-muted)', marginTop: 6 }}>
          SUPABASE CLOUD CONNECTION
        </div>
      </div>

      <div className="neu-card" style={{ width: '100%', maxWidth: 540, padding: '24px 22px' }}>
        {!health?.reachable ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="neu-icon-well" style={{ color: 'var(--red)' }}>
                <AlertTriangle size={20} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Backend API Unreachable</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  Ensure the Node server (`server/index.js`) or Vercel serverless `/api` rewrite is active.
                </p>
              </div>
            </div>
            <button type="button" className="neu-primary-btn" style={{ padding: '13px 18px' }} onClick={handleRecheck} disabled={busy}>
              <RefreshCw size={16} />
              {busy ? 'Checking...' : 'Retry Connection'}
            </button>
          </div>
        ) : health?.configured && !health?.schemaReady ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="neu-icon-well" style={{ color: 'var(--amber)' }}>
                <Database size={20} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  {health.permissionDenied ? 'Grant Postgres Role Permissions' : 'Run Supabase Schema SQL'}
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  Environment keys are detected! {health.permissionDenied ? 'Run the 4-line GRANT SQL below in Supabase.' : 'Create the tables using supabase/schema.sql.'}
                </p>
              </div>
            </div>

            {health.dbError && (
              <div className="neu-inset" style={{ padding: '10px 12px', fontSize: 12, color: 'var(--amber)', fontWeight: 700 }}>
                {health.dbError}
              </div>
            )}

            {health.grantSql ? (
              <div className="neu-inset" style={{ padding: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>RUN IN SUPABASE SQL EDITOR</span>
                  <button type="button" className="neu-pill-btn" style={{ padding: '5px 10px', fontSize: 11 }} onClick={() => copySql(health.grantSql)}>
                    <Copy size={12} /> {copiedSql ? 'Copied!' : 'Copy SQL'}
                  </button>
                </div>
                <pre className="font-mono" style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'var(--text)' }}>
                  {health.grantSql}
                </pre>
              </div>
            ) : (
              <div className="neu-inset" style={{ padding: 14, fontSize: 13, lineHeight: 1.6, color: 'var(--text-muted)' }}>
                1. Open your Supabase Dashboard → <strong>SQL Editor</strong>.<br />
                2. Paste and run <span className="font-mono" style={{ color: 'var(--accent)' }}>supabase/schema.sql</span>.<br />
                3. Click <strong>Verify Schema &amp; Continue</strong> below.
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" className="neu-primary-btn" style={{ flex: '1 1 180px', padding: '13px 18px' }} onClick={handleRecheck} disabled={busy}>
                <RefreshCw size={16} />
                {busy ? 'Checking...' : 'Verify & Continue'}
              </button>
              <button type="button" className="neu-pill-btn" style={{ padding: '13px 16px', fontSize: 13 }} onClick={onBypassToAuth}>
                Continue to Sign In <ArrowRight size={14} />
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConnect} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <div className="neu-icon-well" style={{ color: 'var(--accent)' }}>
                <Key size={20} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Connect Your Supabase Project</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  No environment variables detected yet (`SUPABASE_URL`, `SUPABASE_ANON_KEY`)
                </p>
              </div>
            </div>

            {error && (
              <div className="neu-inset" style={{ padding: '10px 12px', fontSize: 13, fontWeight: 700, color: 'var(--red)' }}>
                {error}
              </div>
            )}

            {statusMsg && (
              <div className="neu-inset" style={{ padding: '10px 12px', fontSize: 13, fontWeight: 700, color: 'var(--green)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} /> {statusMsg}
              </div>
            )}

            <div>
              <label className="neu-label">SUPABASE PROJECT URL</label>
              <input
                className="neu-input"
                type="url"
                placeholder="https://xxxxx.supabase.co"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="neu-label">SUPABASE ANON (PUBLISHABLE) KEY</label>
              <input
                className="neu-input font-mono"
                placeholder="eyJhbGciOi..."
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                required
              />
            </div>

            {!isDirectMode() && (
              <div>
                <label className="neu-label">SUPABASE SERVICE ROLE KEY</label>
                <input
                  className="neu-input font-mono"
                  type="password"
                  placeholder="eyJhbGciOi..."
                  value={serviceKey}
                  onChange={(e) => setServiceKey(e.target.value)}
                />
              </div>
            )}

            <button type="submit" className="neu-primary-btn" style={{ padding: '14px 18px', marginTop: 4 }} disabled={busy}>
              {busy ? 'Connecting...' : 'Connect Supabase & Save .env'}
              <ArrowRight size={16} />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
