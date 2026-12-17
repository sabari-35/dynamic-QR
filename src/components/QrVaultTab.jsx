import React, { useState, useMemo } from 'react';
import {
  Search,
  Copy,
  ExternalLink,
  Pause,
  Play,
  Pencil,
  Trash2,
  CopyPlus,
  Download,
  Zap,
  Check,
  X,
  Lock,
  GitBranch,
  Plus
} from 'lucide-react';
import { QrPreview } from './QrPreview.jsx';
import { generateStyledQrSvg, downloadSvg, downloadPng } from '../lib/qrRenderer.js';

export function QrVaultTab({
  qrs,
  baseOrigin,
  onNavigateStudio,
  onEditInStudio,
  onOpenRules,
  onUpdateQr,
  onDuplicateQr,
  onDeleteQr,
  onSimulateScan,
  onToast
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [inlineEditId, setInlineEditId] = useState(null);
  const [inlineUrl, setInlineUrl] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return qrs.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (typeFilter !== 'all' && item.payloadType !== typeFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.destination.toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [qrs, query, statusFilter, typeFilter]);

  const startInlineEdit = (qr) => {
    setInlineEditId(qr.id);
    setInlineUrl(qr.destination);
  };

  const commitInlineEdit = async (qr) => {
    if (!inlineUrl.trim()) return;
    await onUpdateQr(qr.id, { destination: inlineUrl.trim() });
    setInlineEditId(null);
    onToast(`Live URL updated for /r/${qr.slug}!`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800 }}>My Dynamic QRs</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            {filtered.length} of {qrs.length} dynamic QR links &bull; Instant search &amp; inline URL hot-swap
          </p>
        </div>
        <button type="button" className="neu-primary-btn" style={{ padding: '9px 16px', borderRadius: 999, fontSize: 13 }} onClick={onNavigateStudio}>
          <Plus size={15} /> Create QR
        </button>
      </div>

      {/* Search + Mobile-Friendly Scrollable Filters */}
      <div className="neu-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            className="neu-input"
            style={{ paddingLeft: 42 }}
            placeholder="Search by title, /slug, URL, or tag..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="scroll-chips">
            {['all', 'active', 'paused'].map((st) => (
              <button
                key={st}
                type="button"
                className="neu-pill-btn"
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '6px 13px',
                  fontSize: 12,
                  textTransform: 'capitalize',
                  flexShrink: 0,
                  color: statusFilter === st ? '#fff' : 'var(--text-muted)',
                  background: statusFilter === st ? 'linear-gradient(135deg,#ff852e,#f96306)' : 'var(--surface)'
                }}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="scroll-chips">
            {['all', 'url', 'upi', 'wifi', 'vcard', 'whatsapp'].map((tp) => (
              <button
                key={tp}
                type="button"
                className="neu-pill-btn"
                onClick={() => setTypeFilter(tp)}
                style={{
                  padding: '6px 11px',
                  fontSize: 11,
                  textTransform: 'uppercase',
                  flexShrink: 0,
                  color: typeFilter === tp ? 'var(--accent)' : 'var(--text-muted)'
                }}
              >
                {tp}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* QR List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {filtered.length === 0 ? (
          <div className="neu-card" style={{ padding: 34, textAlign: 'center', color: 'var(--text-muted)' }}>
            {qrs.length === 0
              ? 'No dynamic QRs in your Supabase workspace yet. Click "Create QR" above to launch your first one!'
              : 'No dynamic QR codes match your current search or filters.'}
          </div>
        ) : (
          filtered.map((qr) => {
            const shortUrl = `${baseOrigin}/r/${qr.slug}`;
            const hasSmartRules =
              qr.rules?.device?.enabled ||
              qr.rules?.schedule?.enabled ||
              qr.rules?.geo?.enabled ||
              qr.rules?.abTest?.enabled;

            return (
              <div key={qr.id} className="neu-card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
                <div onClick={() => onEditInStudio(qr)} style={{ cursor: 'pointer', flexShrink: 0 }}>
                  <QrPreview value={shortUrl} design={qr.design} size={82} />
                </div>

                <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>{qr.title}</h3>
                    <span
                      className="status-badge"
                      style={{
                        background: qr.status === 'active' ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.14)',
                        color: qr.status === 'active' ? 'var(--green)' : 'var(--red)'
                      }}
                    >
                      {qr.status.toUpperCase()}
                    </span>
                    <span className="status-badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', textTransform: 'uppercase' }}>
                      {qr.payloadType}
                    </span>
                    {qr.pinCode && (
                      <span className="status-badge" style={{ background: 'rgba(59,130,246,0.15)', color: 'var(--blue)' }}>
                        <Lock size={11} /> PIN
                      </span>
                    )}
                    {hasSmartRules && (
                      <span className="status-badge" style={{ background: 'rgba(139,92,246,0.15)', color: 'var(--purple)' }}>
                        <GitBranch size={11} /> SMART
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <span className="font-mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', wordBreak: 'break-all' }}>
                      {shortUrl}
                    </span>
                    <button
                      type="button"
                      className="neu-pill-btn"
                      style={{ padding: '4px 9px', fontSize: 11, minHeight: 28 }}
                      onClick={() => {
                        navigator.clipboard?.writeText(shortUrl);
                        onToast(`Copied ${shortUrl}`);
                      }}
                    >
                      <Copy size={11} /> Copy
                    </button>
                  </div>

                  {inlineEditId === qr.id ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <input
                        className="neu-input"
                        style={{ padding: '8px 12px', fontSize: 13 }}
                        value={inlineUrl}
                        onChange={(e) => setInlineUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitInlineEdit(qr);
                          if (e.key === 'Escape') setInlineEditId(null);
                        }}
                        autoFocus
                      />
                      <button type="button" className="neu-primary-btn" style={{ padding: '8px 12px', minHeight: 36 }} onClick={() => commitInlineEdit(qr)}>
                        <Check size={15} />
                      </button>
                      <button type="button" className="neu-pill-btn" style={{ padding: '8px 10px' }} onClick={() => setInlineEditId(null)}>
                        <X size={15} />
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => startInlineEdit(qr)}
                      title="Tap to hot-swap destination URL"
                      style={{
                        marginTop: 6,
                        fontSize: 12,
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>→ {qr.destination}</span>
                      <Pencil size={12} style={{ flexShrink: 0, color: 'var(--accent)' }} />
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8, fontSize: 12, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                    <span>
                      <strong className="tabular-nums" style={{ color: 'var(--text)' }}>{(qr.scans || 0).toLocaleString()}</strong> scans
                    </span>
                    <span>
                      <strong className="tabular-nums" style={{ color: 'var(--text)' }}>{(qr.uniqueEst || 0).toLocaleString()}</strong> unique
                    </span>
                    {(qr.tags || []).slice(0, 3).map((tag) => (
                      <span key={tag} style={{ fontSize: 11, fontWeight: 700, opacity: 0.85 }}>
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center', width: '100%', justifyContent: 'flex-start' }} className="qr-actions-bar">
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 11px', fontSize: 12 }}
                    onClick={() => onSimulateScan(qr.id)}
                  >
                    <Zap size={13} style={{ color: 'var(--green)' }} /> +1 Scan
                  </button>
                  <a
                    href={shortUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="neu-pill-btn"
                    style={{ padding: '7px 11px', fontSize: 12, textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} style={{ color: 'var(--accent)' }} /> Open
                  </a>
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 11px', fontSize: 12 }}
                    onClick={() => onOpenRules(qr)}
                  >
                    <GitBranch size={13} style={{ color: 'var(--purple)' }} /> Rules
                  </button>
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 11px', fontSize: 12 }}
                    onClick={() => onEditInStudio(qr)}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 10px' }}
                    onClick={() => onUpdateQr(qr.id, { status: qr.status === 'active' ? 'paused' : 'active' })}
                    title={qr.status === 'active' ? 'Pause QR' : 'Resume QR'}
                  >
                    {qr.status === 'active' ? <Pause size={13} style={{ color: 'var(--amber)' }} /> : <Play size={13} style={{ color: 'var(--green)' }} />}
                  </button>
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 10px' }}
                    onClick={() => downloadPng(generateStyledQrSvg(shortUrl, qr.design, 360), `${qr.slug}.png`, 3)}
                    title="Download PNG"
                  >
                    <Download size={13} />
                  </button>
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 10px' }}
                    onClick={() => downloadSvg(generateStyledQrSvg(shortUrl, qr.design, 360), `${qr.slug}.svg`)}
                    title="Download SVG"
                  >
                    <span style={{ fontSize: 10, fontWeight: 800 }}>SVG</span>
                  </button>
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 10px' }}
                    onClick={() => onDuplicateQr(qr.id)}
                    title="Duplicate"
                  >
                    <CopyPlus size={13} />
                  </button>
                  <button
                    type="button"
                    className="neu-pill-btn"
                    style={{ padding: '7px 10px', color: 'var(--red)' }}
                    onClick={() => onDeleteQr(qr.id)}
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
