import React, { useState, useEffect } from 'react';
import { Key, RefreshCw, Copy, Download, Upload, Shield, Terminal, Save } from 'lucide-react';
import { api } from '../lib/api.js';
import { triggerBlobDownload } from '../lib/qrRenderer.js';

export function SettingsTab({ user, baseOrigin, onRefreshAll, onToast }) {
  const [settings, setSettings] = useState({ workspaceName: 'DynamicQR Studio', baseUrl: '', apiKey: '', defaultEcl: 'H' });
  const [auditLogs, setAuditLogs] = useState([]);
  const [saving, setSaving] = useState(false);

  const loadSettings = async () => {
    try {
      const res = await api.getSettings();
      setSettings(res.settings || {});
      setAuditLogs(res.auditLogs || []);
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings(settings);
      onToast('Workspace settings saved!');
      loadSettings();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRotateKey = async () => {
    try {
      const res = await api.rotateApiKey();
      setSettings((s) => ({ ...s, apiKey: res.apiKey }));
      onToast('New API Key generated!');
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const handleExportJson = async () => {
    const data = await api.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    triggerBlobDownload(blob, `dynamicqr-backup-${Date.now()}.json`);
    onToast('Full JSON workspace backup exported!');
  };

  const handleImportJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const res = await api.importAll({ qrs: parsed.qrs || [] });
        onRefreshAll();
        onToast(`Imported ${res.imported} dynamic QRs!`);
      } catch {
        onToast('Invalid JSON backup file', 'error');
      }
    };
    reader.readAsText(file);
  };

  const curlSnippet = `curl -X POST "${baseOrigin}/api/qrs" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"API QR","destination":"https://example.com"}'`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800 }}>Workspace &amp; API Settings</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
          Signed in as <strong>{user?.email}</strong> ({user?.role?.toUpperCase()})
        </p>
      </div>

      <form onSubmit={handleSave} className="neu-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <label className="neu-label">WORKSPACE NAME</label>
            <input
              className="neu-input"
              value={settings.workspaceName || ''}
              onChange={(e) => setSettings((s) => ({ ...s, workspaceName: e.target.value }))}
            />
          </div>
          <div>
            <label className="neu-label">CUSTOM SHORT DOMAIN (OPTIONAL)</label>
            <input
              className="neu-input"
              placeholder={baseOrigin}
              value={settings.baseUrl || ''}
              onChange={(e) => setSettings((s) => ({ ...s, baseUrl: e.target.value }))}
            />
          </div>
          <div>
            <label className="neu-label">DEFAULT ERROR CORRECTION</label>
            <select
              className="neu-select"
              value={settings.defaultEcl || 'H'}
              onChange={(e) => setSettings((s) => ({ ...s, defaultEcl: e.target.value }))}
            >
              <option value="M">M (15%)</option>
              <option value="Q">Q (25%)</option>
              <option value="H">H (30% Best for Logos)</option>
            </select>
          </div>
        </div>

        <button type="submit" className="neu-primary-btn" style={{ alignSelf: 'flex-start', padding: '11px 20px' }} disabled={saving}>
          <Save size={15} /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      {/* REST API & Backup */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
        <div className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15 }}>
            <Key size={17} style={{ color: 'var(--accent)' }} /> Developer REST API
          </div>
          <div className="neu-inset" style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="font-mono" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {settings.apiKey}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="neu-pill-btn"
                style={{ padding: '6px 10px', fontSize: 11 }}
                onClick={() => {
                  navigator.clipboard?.writeText(settings.apiKey || '');
                  onToast('API Key copied!');
                }}
              >
                <Copy size={12} />
              </button>
              <button type="button" className="neu-pill-btn" style={{ padding: '6px 10px', fontSize: 11 }} onClick={handleRotateKey}>
                <RefreshCw size={12} />
              </button>
            </div>
          </div>

          <div className="neu-inset" style={{ padding: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Terminal size={12} /> QUICK CREATE CURL
              </span>
              <button
                type="button"
                className="neu-pill-btn"
                style={{ padding: '4px 8px', fontSize: 10 }}
                onClick={() => {
                  navigator.clipboard?.writeText(curlSnippet);
                  onToast('cURL copied!');
                }}
              >
                Copy
              </button>
            </div>
            <pre className="font-mono" style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', color: 'var(--text-muted)' }}>
              {curlSnippet}
            </pre>
          </div>
        </div>

        <div className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15 }}>
            <Shield size={17} style={{ color: 'var(--green)' }} /> Backup, Restore &amp; Shortcuts
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="neu-pill-btn" style={{ padding: '10px 14px', fontSize: 13 }} onClick={handleExportJson}>
              <Download size={15} style={{ color: 'var(--accent)' }} /> Export JSON Backup
            </button>
            <label className="neu-pill-btn" style={{ padding: '10px 14px', fontSize: 13 }}>
              <Upload size={15} style={{ color: 'var(--blue)' }} /> Import JSON
              <input type="file" accept=".json" onChange={handleImportJson} style={{ display: 'none' }} />
            </label>
          </div>

          <div className="neu-inset" style={{ padding: 12, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.7 }}>
            <strong>Keyboard Shortcuts (Laptop):</strong><br />
            <span className="font-mono">⌘K / Ctrl+K</span> Quick Search &bull; <span className="font-mono">1–7</span> Switch tabs &bull; <span className="font-mono">N</span> New QR &bull; <span className="font-mono">V</span> Vault
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="neu-card" style={{ padding: 18 }}>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 12 }}>Recent Workspace Audit Log</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {auditLogs.length === 0 ? (
            <div className="neu-inset" style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No audit events yet. Actions like creating or editing QRs will appear here.
            </div>
          ) : (
            auditLogs.slice(0, 10).map((log) => (
              <div key={log.id} className="neu-inset" style={{ padding: '9px 13px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 12 }}>
                <span>
                  <strong>{log.action}</strong> &bull; <span className="font-mono" style={{ color: 'var(--accent)' }}>{log.target}</span>
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {log.actor} &bull; {new Date(log.ts).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
