import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  LayoutGrid,
  QrCode,
  Layers,
  GitBranch,
  Send,
  BarChart3,
  Settings,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Search,
  X
} from 'lucide-react';
import { api, getStoredSession, saveSession, clearSession } from './lib/api.js';
import { ThemeToggle } from './components/ThemeToggle.jsx';
import { SupabaseSetupScreen } from './components/SupabaseSetupScreen.jsx';
import { LoginScreen } from './components/LoginScreen.jsx';
import { OverviewTab } from './components/OverviewTab.jsx';
import { StudioTab } from './components/StudioTab.jsx';
import { QrVaultTab } from './components/QrVaultTab.jsx';
import { SmartRulesTab } from './components/SmartRulesTab.jsx';
import { BulkTab } from './components/BulkTab.jsx';
import { AnalyticsTab } from './components/AnalyticsTab.jsx';
import { SettingsTab } from './components/SettingsTab.jsx';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'studio', label: 'Studio', icon: QrCode },
  { id: 'qrs', label: 'My QRs', icon: Layers },
  { id: 'rules', label: 'Rules', icon: GitBranch },
  { id: 'bulk', label: 'Bulk', icon: Send },
  { id: 'analytics', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('dqr_theme') || 'light');
  const [health, setHealth] = useState({ checked: false, reachable: false, configured: false, schemaReady: false, permissionDenied: false, grantSql: '', dbError: '' });
  const [bypassSchemaCheck, setBypassSchemaCheck] = useState(false);
  const [session, setSession] = useState(() => getStoredSession());
  const [activeTab, setActiveTab] = useState('overview');
  const [qrs, setQrs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [editingQr, setEditingQr] = useState(null);
  const [rulesQrId, setRulesQrId] = useState(null);
  const [toast, setToast] = useState(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const toastTimerRef = useRef(null);

  const baseOrigin = window.location.origin;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('dqr_theme', theme);
  }, [theme]);

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  // Handle Google OAuth redirect hash (#access_token=...)
  useEffect(() => {
    if (window.location.hash && window.location.hash.includes('access_token=')) {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token') || '';
      if (accessToken) {
        localStorage.setItem('dqr_sb_token', accessToken);
        if (refreshToken) localStorage.setItem('dqr_sb_refresh', refreshToken);
        window.history.replaceState({}, document.title, window.location.pathname);
        api
          .me()
          .then((res) => {
            saveSession(accessToken, res.user, refreshToken);
            setSession({ token: accessToken, refreshToken, user: res.user });
          })
          .catch(() => clearSession());
      }
    }
  }, []);

  const checkHealth = useCallback(async () => {
    try {
      const h = await api.health();
      setHealth({ checked: true, reachable: true, ...h });
    } catch {
      setHealth({ checked: true, reachable: false, configured: false, schemaReady: false, permissionDenied: false, grantSql: '', dbError: 'Server unreachable' });
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const refreshAll = useCallback(async () => {
    try {
      const boot = await api.bootstrap();
      setQrs(boot.qrs || []);
      setAnalytics(boot.analytics || null);
    } catch (err) {
      if (err.status === 401) {
        clearSession();
        setSession(null);
      } else if (err.needsSetup) {
        checkHealth();
      }
    }
  }, [checkHealth]);

  useEffect(() => {
    if (session && health.configured && (health.schemaReady || bypassSchemaCheck)) {
      refreshAll();
    }
  }, [session, health.configured, health.schemaReady, bypassSchemaCheck, refreshAll]);

  // Superfast keyboard shortcuts + Cmd/Ctrl+K Command Palette
  useEffect(() => {
    if (!session) return;
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
        setCmdQuery('');
        return;
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
        return;
      }
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key >= '1' && e.key <= '7') {
        setActiveTab(TABS[Number(e.key) - 1].id);
      } else if (e.key.toLowerCase() === 'n') {
        setEditingQr(null);
        setActiveTab('studio');
      } else if (e.key.toLowerCase() === 'v') {
        setActiveTab('qrs');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session]);

  const handleToggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const handleAuthenticated = (token, user, refreshToken) => {
    saveSession(token, user, refreshToken);
    setSession({ token, refreshToken, user });
    showToast(`Welcome back, ${user.name}!`);
  };

  const handleLogout = () => {
    clearSession();
    setSession(null);
    setQrs([]);
    setAnalytics(null);
  };

  const handleSaveQr = async (payload) => {
    let saved;
    if (payload.id) {
      saved = await api.updateQr(payload.id, payload);
      setQrs((prev) => prev.map((q) => (q.id === saved.id ? saved : q)));
    } else {
      saved = await api.createQr(payload);
      setQrs((prev) => [saved, ...prev]);
    }
    api.getAnalytics().then(setAnalytics).catch(() => {});
    return saved;
  };

  const handleUpdateQr = async (id, patch) => {
    setQrs((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
    const saved = await api.updateQr(id, patch);
    setQrs((prev) => prev.map((q) => (q.id === saved.id ? saved : q)));
    api.getAnalytics().then(setAnalytics).catch(() => {});
  };

  const handleDuplicateQr = async (id) => {
    const copy = await api.duplicateQr(id);
    setQrs((prev) => [copy, ...prev]);
    api.getAnalytics().then(setAnalytics).catch(() => {});
    showToast(`Duplicated as /r/${copy.slug}`);
  };

  const handleDeleteQr = async (id) => {
    setQrs((prev) => prev.filter((q) => q.id !== id));
    await api.deleteQr(id);
    api.getAnalytics().then(setAnalytics).catch(() => {});
    showToast('Dynamic QR deleted');
  };

  const handleSimulateScan = async (id) => {
    const res = await api.simulateScan(id, { os: 'iOS', country: 'IN', count: 1 });
    setQrs((prev) => prev.map((q) => (q.id === id ? res.qr : q)));
    api.getAnalytics().then(setAnalytics).catch(() => {});
    showToast(`+1 scan logged (${res.events?.[0]?.latencyMs || 0.25}ms)`);
  };

  if (!health.checked) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontWeight: 700 }}>
        Connecting to DynamicQR Engine...
      </div>
    );
  }

  if ((!health.reachable || !health.configured || !health.schemaReady) && !bypassSchemaCheck) {
    return (
      <SupabaseSetupScreen
        theme={theme}
        onToggleTheme={handleToggleTheme}
        health={health}
        onReady={checkHealth}
        onBypassToAuth={() => setBypassSchemaCheck(true)}
      />
    );
  }

  if (!session) {
    return (
      <LoginScreen
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const cmdFilteredQrs = qrs
    .filter((q) => !cmdQuery.trim() || q.title.toLowerCase().includes(cmdQuery.toLowerCase()) || q.slug.toLowerCase().includes(cmdQuery.toLowerCase()))
    .slice(0, 6);

  return (
    <div className="app-shell">
      {/* Sticky Top Header (Adaptive for Laptop Top-Nav + Mobile Brand Bar) */}
      <header className="app-header">
        <div
          style={{
            maxWidth: 1180,
            margin: '0 auto',
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            <span className="font-brand" style={{ fontSize: 26, color: 'var(--accent)', lineHeight: 1.1 }}>
              DynamicQR
            </span>
          </button>

          {/* Laptop Pill Nav */}
          <nav className="desktop-nav" aria-label="Desktop Navigation">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`desktop-nav-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={14} />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="neu-pill-btn"
              style={{ padding: '6px 11px', fontSize: 12, color: 'var(--text-muted)' }}
              onClick={() => { setCmdOpen(true); setCmdQuery(''); }}
              title="Quick Jump (Ctrl+K)"
            >
              <Search size={14} />
              <span className="font-mono" style={{ fontSize: 11 }}>⌘K</span>
            </button>
            <ThemeToggle theme={theme} onToggle={handleToggleTheme} />
            <button
              type="button"
              onClick={handleLogout}
              className="neu-pill-btn"
              style={{ width: 38, height: 38 }}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '20px 14px 28px' }}>
        {activeTab === 'overview' && (
          <OverviewTab
            qrs={qrs}
            analytics={analytics}
            baseOrigin={baseOrigin}
            onNavigate={setActiveTab}
            onQuickCreate={handleSaveQr}
            onEditQr={(qr) => {
              setEditingQr(qr);
              setActiveTab('studio');
            }}
            onSimulateScan={handleSimulateScan}
            onToast={showToast}
          />
        )}

        {activeTab === 'studio' && (
          <StudioTab
            editingQr={editingQr}
            baseOrigin={baseOrigin}
            onSaveQr={handleSaveQr}
            onClearEdit={() => setEditingQr(null)}
            onToast={showToast}
          />
        )}

        {activeTab === 'qrs' && (
          <QrVaultTab
            qrs={qrs}
            baseOrigin={baseOrigin}
            onNavigateStudio={() => {
              setEditingQr(null);
              setActiveTab('studio');
            }}
            onEditInStudio={(qr) => {
              setEditingQr(qr);
              setActiveTab('studio');
            }}
            onOpenRules={(qr) => {
              setRulesQrId(qr.id);
              setActiveTab('rules');
            }}
            onUpdateQr={handleUpdateQr}
            onDuplicateQr={handleDuplicateQr}
            onDeleteQr={handleDeleteQr}
            onSimulateScan={handleSimulateScan}
            onToast={showToast}
          />
        )}

        {activeTab === 'rules' && (
          <SmartRulesTab
            qrs={qrs}
            selectedQrId={rulesQrId}
            onSelectQrId={setRulesQrId}
            onSaveQr={handleSaveQr}
            onRefreshAnalytics={refreshAll}
            onToast={showToast}
          />
        )}

        {activeTab === 'bulk' && (
          <BulkTab
            baseOrigin={baseOrigin}
            onBatchCreated={refreshAll}
            onToast={showToast}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsTab
            analytics={analytics}
            qrs={qrs}
            onToast={showToast}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            user={session.user}
            baseOrigin={baseOrigin}
            onRefreshAll={refreshAll}
            onToast={showToast}
          />
        )}
      </main>

      {/* Mobile Bottom 7-Icon Dock */}
      <nav className="bottom-dock" aria-label="Mobile Navigation">
        <div className="dock-inner">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`dock-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                title={tab.label}
              >
                <div className="dock-icon-wrap">
                  <Icon size={20} strokeWidth={isActive ? 2.3 : 1.9} />
                </div>
                <span className="dock-label">{tab.label}</span>
                <span className="dock-dot" />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Superfast Command Palette (Ctrl+K / ⌘K) */}
      {cmdOpen && (
        <div className="cmd-backdrop" onClick={() => setCmdOpen(false)}>
          <div className="neu-card" style={{ width: '100%', maxWidth: 500, padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Search size={17} style={{ color: 'var(--accent)' }} />
              <input
                className="neu-input"
                placeholder="Jump to tab or search QR by title / slug..."
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                autoFocus
              />
              <button type="button" className="neu-pill-btn" style={{ width: 36, height: 36, flexShrink: 0 }} onClick={() => setCmdOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="neu-pill-btn"
                  style={{ padding: '6px 11px', fontSize: 12 }}
                  onClick={() => { setActiveTab(t.id); setCmdOpen(false); }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
              {cmdFilteredQrs.map((qr) => (
                <button
                  key={qr.id}
                  type="button"
                  className="neu-inset"
                  style={{ border: 'none', padding: '10px 12px', textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text)' }}
                  onClick={() => {
                    setEditingQr(qr);
                    setActiveTab('studio');
                    setCmdOpen(false);
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{qr.title}</span>
                  <span className="font-mono" style={{ fontSize: 12, color: 'var(--accent)' }}>/r/{qr.slug}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="toast-pill" role="status">
          {toast.type === 'error' ? (
            <AlertCircle size={17} style={{ color: 'var(--red)', flexShrink: 0 }} />
          ) : (
            <CheckCircle2 size={17} style={{ color: 'var(--green)', flexShrink: 0 }} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
