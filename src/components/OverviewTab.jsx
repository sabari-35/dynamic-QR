import React, { useState } from 'react';
import {
  QrCode,
  TrendingUp,
  Zap,
  AlertTriangle,
  BarChart2,
  Gauge,
  Plus,
  Copy,
  ExternalLink,
  Play,
  ArrowUpRight
} from 'lucide-react';
import { QrPreview } from './QrPreview.jsx';

export function OverviewTab({
  qrs,
  analytics,
  baseOrigin,
  onNavigate,
  onQuickCreate,
  onEditQr,
  onSimulateScan,
  onToast
}) {
  const [quickUrl, setQuickUrl] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [creating, setCreating] = useState(false);

  const kpis = analytics?.kpis || {
    totalQrs: qrs.length,
    totalScans: qrs.reduce((s, q) => s + (q.scans || 0), 0),
    activeQrs: qrs.filter((q) => q.status === 'active').length,
    pausedOrExpired: qrs.filter((q) => q.status !== 'active').length,
    todayScans: 0,
    avgLatencyMs: 0
  };

  const handleQuickSubmit = async (e) => {
    e.preventDefault();
    if (!quickUrl.trim()) return;
    setCreating(true);
    try {
      const url = /^https?:\/\//i.test(quickUrl.trim()) ? quickUrl.trim() : `https://${quickUrl.trim()}`;
      const created = await onQuickCreate({
        title: quickTitle.trim() || new URL(url).hostname.replace(/^www\./, ''),
        destination: url,
        payloadType: 'url'
      });
      const shortLink = `${baseOrigin}/r/${created.slug}`;
      navigator.clipboard?.writeText(shortLink).catch(() => {});
      setQuickUrl('');
      setQuickTitle('');
      onToast(`Created /r/${created.slug} & copied link!`);
    } catch (err) {
      onToast(err.message || 'Could not create QR', 'error');
    } finally {
      setCreating(false);
    }
  };

  const kpiCards = [
    { label: 'Total Dynamic QRs', value: kpis.totalQrs.toLocaleString(), icon: QrCode, color: 'var(--accent)', onClick: () => onNavigate('qrs') },
    { label: 'Total Scans', value: kpis.totalScans.toLocaleString(), icon: TrendingUp, color: 'var(--green)', onClick: () => onNavigate('analytics') },
    { label: 'Active Campaigns', value: kpis.activeQrs.toLocaleString(), icon: Zap, color: 'var(--amber)', onClick: () => onNavigate('qrs') },
    { label: 'Paused / Expired', value: kpis.pausedOrExpired.toLocaleString(), icon: AlertTriangle, color: 'var(--red)', onClick: () => onNavigate('qrs') },
    { label: "Today's Scans", value: kpis.todayScans.toLocaleString(), icon: BarChart2, color: 'var(--green)', onClick: () => onNavigate('analytics') },
    { label: 'Avg Redirect Speed', value: kpis.avgLatencyMs ? `${kpis.avgLatencyMs} ms` : '0 ms', icon: Gauge, color: 'var(--amber)', onClick: () => onNavigate('rules') }
  ];

  const topQrs = [...qrs].sort((a, b) => (b.scans || 0) - (a.scans || 0)).slice(0, 4);
  const recentEvents = analytics?.recentEvents?.slice(0, 6) || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 27, fontWeight: 800, letterSpacing: '-0.025em' }}>Overview</h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-muted)', fontWeight: 500 }}>
            Welcome back to the dashboard.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="neu-pill-btn"
            style={{ padding: '10px 15px', fontSize: 13 }}
            onClick={() => onNavigate('studio')}
          >
            <Plus size={16} style={{ color: 'var(--accent)' }} />
            New QR
          </button>
          <button
            type="button"
            className="neu-primary-btn"
            style={{ padding: '10px 18px', borderRadius: 999, fontSize: 14 }}
            onClick={() => onNavigate('analytics')}
          >
            <BarChart2 size={16} />
            Reports
          </button>
        </div>
      </div>

      {/* 6-Card Neumorphic KPI Grid */}
      <div className="kpi-grid">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="neu-card neu-card-interactive"
              style={{
                padding: '16px 16px 18px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                color: 'var(--text)'
              }}
            >
              <div className="neu-icon-well" style={{ color: card.color }}>
                <Icon size={20} strokeWidth={2.2} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
                  {card.label}
                </div>
                <div className="tabular-nums" style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                  {card.value}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Instant Dynamic QR Launch */}
      <form onSubmit={handleQuickSubmit} className="neu-card" style={{ padding: '16px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800 }}>
            <Zap size={16} style={{ color: 'var(--accent)' }} />
            Instant Dynamic QR Launch
          </div>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
            Synced to Supabase &bull; Auto-copies link
          </span>
        </div>
        <div className="quick-create-grid">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              className="neu-input"
              style={{ flex: '2 1 200px' }}
              placeholder="Paste destination URL (e.g. https://mysite.com)"
              value={quickUrl}
              onChange={(e) => setQuickUrl(e.target.value)}
              required
            />
            <input
              className="neu-input"
              style={{ flex: '1 1 130px' }}
              placeholder="Optional title"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
            />
          </div>
          <button type="submit" className="neu-primary-btn" style={{ padding: '12px 20px', whiteSpace: 'nowrap' }} disabled={creating}>
            <Zap size={16} />
            {creating ? 'Creating...' : 'Generate Fast'}
          </button>
        </div>
      </form>

      {/* Top Performing + Live Telemetry */}
      <div className="responsive-2col" style={{ gap: 18 }}>
        <div className="neu-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Top Performing QRs</h2>
            <button
              type="button"
              className="neu-pill-btn"
              style={{ padding: '6px 12px', fontSize: 12, color: 'var(--accent)' }}
              onClick={() => onNavigate('qrs')}
            >
              View All <ArrowUpRight size={13} />
            </button>
          </div>
          {topQrs.length === 0 ? (
            <div className="neu-inset" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No dynamic QRs yet. Paste a URL above or open <strong>Studio</strong> to create your first live QR.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {topQrs.map((qr) => {
                const shortUrl = `${baseOrigin}/r/${qr.slug}`;
                return (
                  <div key={qr.id} className="neu-card-sm" style={{ padding: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div onClick={() => onEditQr(qr)} style={{ cursor: 'pointer', flexShrink: 0 }}>
                      <QrPreview value={shortUrl} design={qr.design} size={54} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 800, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {qr.title}
                        </span>
                        <span
                          className="status-badge"
                          style={{
                            background: qr.status === 'active' ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.14)',
                            color: qr.status === 'active' ? 'var(--green)' : 'var(--red)'
                          }}
                        >
                          {qr.status}
                        </span>
                      </div>
                      <div className="font-mono" style={{ fontSize: 12, color: 'var(--accent)', marginTop: 2 }}>
                        /r/{qr.slug}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                        <strong className="tabular-nums" style={{ color: 'var(--text)' }}>{(qr.scans || 0).toLocaleString()}</strong> scans
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="neu-pill-btn"
                        style={{ width: 34, height: 34 }}
                        title="Test scan"
                        onClick={() => onSimulateScan(qr.id)}
                      >
                        <Play size={14} style={{ color: 'var(--green)' }} />
                      </button>
                      <button
                        type="button"
                        className="neu-pill-btn"
                        style={{ width: 34, height: 34 }}
                        title="Copy short link"
                        onClick={() => {
                          navigator.clipboard?.writeText(shortUrl);
                          onToast(`Copied ${shortUrl}`);
                        }}
                      >
                        <Copy size={14} />
                      </button>
                      <a
                        href={shortUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="neu-pill-btn"
                        style={{ width: 34, height: 34, textDecoration: 'none' }}
                        title="Open live redirect"
                      >
                        <ExternalLink size={14} style={{ color: 'var(--accent)' }} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="neu-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Live Scan Telemetry</h2>
            <span className="status-badge" style={{ background: 'rgba(16,185,129,0.14)', color: 'var(--green)' }}>
              ● SUPABASE LIVE
            </span>
          </div>
          {recentEvents.length === 0 ? (
            <div className="neu-inset" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No scans recorded yet. Scan any QR code or open its <span className="font-mono">/r/:slug</span> link to log live telemetry.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="neu-inset"
                  style={{ padding: '10px 13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="font-mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>
                        /r/{ev.slug}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                        {ev.os} &bull; {ev.country}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-subtle)', marginTop: 2 }}>
                      Rule: <strong>{ev.ruleMatched}</strong> &bull; {new Date(ev.ts).toLocaleTimeString()}
                    </div>
                  </div>
                  <span className="font-mono status-badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    {ev.latencyMs}ms
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
