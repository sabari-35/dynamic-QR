import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Copy,
  Download,
  ExternalLink,
  Check,
  Palette,
  Shield,
  Link2,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  Save
} from 'lucide-react';
import { QrPreview } from './QrPreview.jsx';
import {
  buildPayloadString,
  generateStyledQrSvg,
  compressLogoFile,
  downloadSvg,
  downloadPng,
  copyQrPngToClipboard
} from '../lib/qrRenderer.js';

const PAYLOAD_TYPES = [
  { id: 'url', label: 'Dynamic URL' },
  { id: 'upi', label: 'UPI Pay ₹' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'vcard', label: 'vCard' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'event', label: 'Event' }
];

const DOT_STYLES = ['rounded', 'square', 'dots', 'classy', 'diamond'];
const EYE_STYLES = ['rounded', 'square', 'circle', 'leaf'];
const EMOJI_LOGOS = ['', '🚀', '₹', '⚡', '🍽️', '🔐', '📶', '🛍️', '🎯'];

const COLOR_PRESETS = [
  { name: 'Stocks Orange', fg: '#1e293b', end: '#ff7417', eye: '#ff7417', grad: true },
  { name: 'Emerald Mint', fg: '#0f172a', end: '#10b981', eye: '#10b981', grad: true },
  { name: 'Royal Indigo', fg: '#1e1b4b', end: '#3b82f6', eye: '#3b82f6', grad: true },
  { name: 'Classic Crisp', fg: '#0f172a', end: '#0f172a', eye: '#0f172a', grad: false },
  { name: 'Amber Gold', fg: '#27272a', end: '#f59e0b', eye: '#f59e0b', grad: true }
];

const DEFAULT_DRAFT = {
  id: null,
  title: 'New Dynamic Campaign',
  slug: '',
  payloadType: 'url',
  destination: 'https://example.com/landing',
  payloadMeta: {},
  tagsText: 'Marketing',
  folder: 'Campaigns',
  expiresAt: '',
  maxScans: 0,
  burnAfterScan: false,
  pinCode: '',
  fallbackUrl: '',
  webhookUrl: '',
  utm: { source: 'qr_code', medium: 'print', campaign: '' },
  design: {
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
    logoEmoji: '⚡',
    logoDataUrl: ''
  }
};

export function StudioTab({ editingQr, baseOrigin, onSaveQr, onClearEdit, onToast }) {
  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const [subTab, setSubTab] = useState('content');
  const [saving, setSaving] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);

  useEffect(() => {
    if (editingQr) {
      setDraft({
        ...DEFAULT_DRAFT,
        ...editingQr,
        tagsText: (editingQr.tags || []).join(', '),
        payloadMeta: editingQr.payloadMeta || {},
        utm: editingQr.utm || { source: '', medium: '', campaign: '' },
        design: { ...DEFAULT_DRAFT.design, ...(editingQr.design || {}) }
      });
    }
  }, [editingQr]);

  const computedDestination = useMemo(() => {
    if (draft.payloadType === 'url') return draft.destination;
    return buildPayloadString(draft.payloadType, draft.payloadMeta, draft.destination);
  }, [draft.payloadType, draft.payloadMeta, draft.destination]);

  const qrEncodedValue = useMemo(() => {
    if (draft.id && draft.slug) {
      return `${baseOrigin}/r/${draft.slug}`;
    }
    return draft.slug ? `${baseOrigin}/r/${draft.slug}` : computedDestination;
  }, [draft.id, draft.slug, baseOrigin, computedDestination]);

  const updateMeta = (key, val) => {
    setDraft((prev) => ({ ...prev, payloadMeta: { ...prev.payloadMeta, [key]: val } }));
  };

  const updateDesign = (patch) => {
    setDraft((prev) => ({ ...prev, design: { ...prev.design, ...patch } }));
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressLogoFile(file, 160);
      updateDesign({ logoDataUrl: compressed, logoEmoji: '', ecl: 'H' });
      onToast('Logo applied & compressed!');
    } catch {
      onToast('Could not read logo image', 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...draft,
        destination: computedDestination,
        tags: draft.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        maxScans: Number(draft.maxScans || 0)
      };
      const saved = await onSaveQr(payload);
      setDraft((prev) => ({ ...prev, id: saved.id, slug: saved.slug }));
      onToast(draft.id ? `Live destination updated for /r/${saved.slug}!` : `Dynamic QR /r/${saved.slug} saved to Supabase!`);
    } catch (err) {
      onToast(err.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const getExportSvg = () => generateStyledQrSvg(qrEncodedValue, draft.design, 400, 'export');

  const handleCopyPng = async () => {
    try {
      const ok = await copyQrPngToClipboard(getExportSvg());
      if (ok) {
        setCopiedImg(true);
        setTimeout(() => setCopiedImg(false), 1800);
        onToast('QR image copied to clipboard!');
      } else {
        onToast('Downloaded PNG (clipboard image not supported)');
        await downloadPng(getExportSvg(), `${draft.slug || 'dynamic-qr'}.png`, 4);
      }
    } catch {
      onToast('Copy failed', 'error');
    }
  };

  const handlePrint = () => {
    const svg = getExportSvg();
    const win = window.open('', '_blank', 'width=520,height=640');
    if (!win) return;
    win.document.write(`<!doctype html><html><body style="margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;font-family:sans-serif;background:#fff;">
      <h2 style="margin-bottom:8px;">${draft.title}</h2>
      <div style="margin:12px 0;">${svg}</div>
      <p style="color:#64748b;font-family:monospace;">${qrEncodedValue}</p>
      <script>window.onload=()=>window.print();</script>
    </body></html>`);
    win.document.close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800 }}>
            {draft.id ? `Editing /r/${draft.slug}` : 'Dynamic QR Studio'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            60fps instant preview &bull; Update destination anytime without reprinting
          </p>
        </div>
        {draft.id && (
          <button
            type="button"
            className="neu-pill-btn"
            style={{ padding: '9px 15px', fontSize: 13 }}
            onClick={() => {
              onClearEdit();
              setDraft(DEFAULT_DRAFT);
            }}
          >
            <RotateCcw size={14} /> Create Fresh QR
          </button>
        )}
      </div>

      <div className="studio-grid">
        <form onSubmit={handleSave} className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="neu-segment" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <button type="button" className={`neu-segment-btn ${subTab === 'content' ? 'active' : ''}`} onClick={() => setSubTab('content')}>
              <Link2 size={15} /> Payload
            </button>
            <button type="button" className={`neu-segment-btn ${subTab === 'style' ? 'active' : ''}`} onClick={() => setSubTab('style')}>
              <Palette size={15} /> Design
            </button>
            <button type="button" className={`neu-segment-btn ${subTab === 'security' ? 'active' : ''}`} onClick={() => setSubTab('security')}>
              <Shield size={15} /> Guardrails
            </button>
          </div>

          {subTab === 'content' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="neu-label">PAYLOAD TYPE</label>
                <div className="scroll-chips">
                  {PAYLOAD_TYPES.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      className="neu-pill-btn"
                      onClick={() => setDraft((p) => ({ ...p, payloadType: pt.id }))}
                      style={{
                        padding: '8px 13px',
                        fontSize: 12,
                        flexShrink: 0,
                        color: draft.payloadType === pt.id ? '#fff' : 'var(--text)',
                        background: draft.payloadType === pt.id ? 'linear-gradient(135deg,#ff852e,#f96306)' : 'var(--surface)'
                      }}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="responsive-2col">
                <div>
                  <label className="neu-label">CAMPAIGN TITLE</label>
                  <input
                    className="neu-input"
                    value={draft.title}
                    onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Packaging Insert QR"
                    required
                  />
                </div>
                <div>
                  <label className="neu-label">CUSTOM SHORT SLUG</label>
                  <input
                    className="neu-input font-mono"
                    value={draft.slug}
                    onChange={(e) => setDraft((p) => ({ ...p, slug: e.target.value }))}
                    placeholder="auto-generated if blank"
                  />
                </div>
              </div>

              {draft.payloadType === 'url' && (
                <div>
                  <label className="neu-label">TARGET DESTINATION URL</label>
                  <input
                    className="neu-input"
                    value={draft.destination}
                    onChange={(e) => setDraft((p) => ({ ...p, destination: e.target.value }))}
                    placeholder="https://your-site.com/page"
                    required
                  />
                </div>
              )}

              {draft.payloadType === 'upi' && (
                <div className="responsive-2col">
                  <div>
                    <label className="neu-label">UPI ID (VPA)</label>
                    <input className="neu-input" placeholder="merchant@okaxis" value={draft.payloadMeta.upiId || ''} onChange={(e) => updateMeta('upiId', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">PAYEE NAME</label>
                    <input className="neu-input" placeholder="Store Name" value={draft.payloadMeta.payeeName || ''} onChange={(e) => updateMeta('payeeName', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">AMOUNT (₹ OPTIONAL)</label>
                    <input className="neu-input" type="number" placeholder="499" value={draft.payloadMeta.amount || ''} onChange={(e) => updateMeta('amount', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">NOTE</label>
                    <input className="neu-input" placeholder="Invoice #104" value={draft.payloadMeta.note || ''} onChange={(e) => updateMeta('note', e.target.value)} />
                  </div>
                </div>
              )}

              {draft.payloadType === 'wifi' && (
                <div className="responsive-2col">
                  <div>
                    <label className="neu-label">NETWORK SSID</label>
                    <input className="neu-input" placeholder="Office_5G" value={draft.payloadMeta.ssid || ''} onChange={(e) => updateMeta('ssid', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">PASSWORD</label>
                    <input className="neu-input" placeholder="Wi-Fi password" value={draft.payloadMeta.password || ''} onChange={(e) => updateMeta('password', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">SECURITY</label>
                    <select className="neu-select" value={draft.payloadMeta.encryption || 'WPA'} onChange={(e) => updateMeta('encryption', e.target.value)}>
                      <option value="WPA">WPA/WPA2</option>
                      <option value="WEP">WEP</option>
                      <option value="nopass">Open (No Password)</option>
                    </select>
                  </div>
                </div>
              )}

              {draft.payloadType === 'vcard' && (
                <div className="responsive-2col">
                  <div>
                    <label className="neu-label">FULL NAME</label>
                    <input className="neu-input" placeholder="Full Name" value={draft.payloadMeta.fullName || ''} onChange={(e) => updateMeta('fullName', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">COMPANY / ORG</label>
                    <input className="neu-input" placeholder="Company" value={draft.payloadMeta.org || ''} onChange={(e) => updateMeta('org', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">PHONE</label>
                    <input className="neu-input" placeholder="+91 98765 43210" value={draft.payloadMeta.phone || ''} onChange={(e) => updateMeta('phone', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">EMAIL</label>
                    <input className="neu-input" placeholder="contact@company.com" value={draft.payloadMeta.email || ''} onChange={(e) => updateMeta('email', e.target.value)} />
                  </div>
                </div>
              )}

              {draft.payloadType === 'whatsapp' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label className="neu-label">WHATSAPP NUMBER (WITH COUNTRY CODE)</label>
                    <input className="neu-input" placeholder="919876543210" value={draft.payloadMeta.phone || ''} onChange={(e) => updateMeta('phone', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">PRE-FILLED MESSAGE</label>
                    <input className="neu-input" placeholder="Hi! I scanned your QR code..." value={draft.payloadMeta.message || ''} onChange={(e) => updateMeta('message', e.target.value)} />
                  </div>
                </div>
              )}

              {draft.payloadType === 'event' && (
                <div className="responsive-2col">
                  <div>
                    <label className="neu-label">EVENT TITLE</label>
                    <input className="neu-input" placeholder="Product Keynote" value={draft.payloadMeta.summary || ''} onChange={(e) => updateMeta('summary', e.target.value)} />
                  </div>
                  <div>
                    <label className="neu-label">LOCATION</label>
                    <input className="neu-input" placeholder="Venue or Link" value={draft.payloadMeta.location || ''} onChange={(e) => updateMeta('location', e.target.value)} />
                  </div>
                </div>
              )}

              {draft.payloadType === 'url' && (
                <div className="neu-inset" style={{ padding: 14 }}>
                  <label className="neu-label" style={{ marginBottom: 10 }}>AUTO UTM CAMPAIGN TRACKING</label>
                  <div className="responsive-3col">
                    <input
                      className="neu-input"
                      placeholder="utm_source"
                      value={draft.utm.source}
                      onChange={(e) => setDraft((p) => ({ ...p, utm: { ...p.utm, source: e.target.value } }))}
                    />
                    <input
                      className="neu-input"
                      placeholder="utm_medium"
                      value={draft.utm.medium}
                      onChange={(e) => setDraft((p) => ({ ...p, utm: { ...p.utm, medium: e.target.value } }))}
                    />
                    <input
                      className="neu-input"
                      placeholder="utm_campaign"
                      value={draft.utm.campaign}
                      onChange={(e) => setDraft((p) => ({ ...p, utm: { ...p.utm, campaign: e.target.value } }))}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="neu-label">TAGS (COMMA SEPARATED)</label>
                <input
                  className="neu-input"
                  value={draft.tagsText}
                  onChange={(e) => setDraft((p) => ({ ...p, tagsText: e.target.value }))}
                  placeholder="Retail, Poster, Q4"
                />
              </div>
            </div>
          )}

          {subTab === 'style' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="neu-label">QUICK BRAND PRESETS</label>
                <div className="scroll-chips">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      className="neu-pill-btn"
                      style={{ padding: '7px 12px', fontSize: 12, flexShrink: 0 }}
                      onClick={() =>
                        updateDesign({
                          fgColor: preset.fg,
                          gradientEnd: preset.end,
                          eyeColor: preset.eye,
                          useGradient: preset.grad,
                          frameColor: preset.eye
                        })
                      }
                    >
                      <span style={{ width: 12, height: 12, borderRadius: 999, background: preset.end }} />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="responsive-2col">
                <div>
                  <label className="neu-label">DOT MODULE SHAPE</label>
                  <select className="neu-select" value={draft.design.dotStyle} onChange={(e) => updateDesign({ dotStyle: e.target.value })}>
                    {DOT_STYLES.map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="neu-label">FINDER EYE STYLE</label>
                  <select className="neu-select" value={draft.design.eyeStyle} onChange={(e) => updateDesign({ eyeStyle: e.target.value })}>
                    {EYE_STYLES.map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="responsive-4col">
                <div>
                  <label className="neu-label">PRIMARY</label>
                  <input type="color" value={draft.design.fgColor} onChange={(e) => updateDesign({ fgColor: e.target.value })} style={{ width: '100%', height: 40, border: 'none', borderRadius: 10, cursor: 'pointer' }} />
                </div>
                <div>
                  <label className="neu-label">GRADIENT</label>
                  <input type="color" value={draft.design.gradientEnd} onChange={(e) => updateDesign({ gradientEnd: e.target.value, useGradient: true })} style={{ width: '100%', height: 40, border: 'none', borderRadius: 10, cursor: 'pointer' }} />
                </div>
                <div>
                  <label className="neu-label">EYE COLOR</label>
                  <input type="color" value={draft.design.eyeColor} onChange={(e) => updateDesign({ eyeColor: e.target.value })} style={{ width: '100%', height: 40, border: 'none', borderRadius: 10, cursor: 'pointer' }} />
                </div>
                <div>
                  <label className="neu-label">BACKGROUND</label>
                  <input type="color" value={draft.design.bgColor} onChange={(e) => updateDesign({ bgColor: e.target.value })} style={{ width: '100%', height: 40, border: 'none', borderRadius: 10, cursor: 'pointer' }} />
                </div>
              </div>

              <div>
                <label className="neu-label">CENTER BRAND BADGE OR LOGO</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  {EMOJI_LOGOS.map((em) => (
                    <button
                      key={em || 'none'}
                      type="button"
                      className="neu-pill-btn"
                      style={{
                        padding: '7px 11px',
                        fontSize: 13,
                        border: draft.design.logoEmoji === em && !draft.design.logoDataUrl ? '2px solid var(--accent)' : undefined
                      }}
                      onClick={() => updateDesign({ logoEmoji: em, logoDataUrl: '' })}
                    >
                      {em || 'None'}
                    </button>
                  ))}
                  <label className="neu-pill-btn" style={{ padding: '7px 12px', fontSize: 12, color: 'var(--accent)' }}>
                    <ImageIcon size={14} /> Upload Image
                    <input type="file" accept="image/*" onChange={handleLogoUpload} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              <div className="responsive-3col">
                <div>
                  <label className="neu-label">CTA FRAME BANNER</label>
                  <input className="neu-input" placeholder="SCAN ME" value={draft.design.frameText} onChange={(e) => updateDesign({ frameText: e.target.value })} />
                </div>
                <div>
                  <label className="neu-label">FRAME COLOR</label>
                  <input type="color" value={draft.design.frameColor} onChange={(e) => updateDesign({ frameColor: e.target.value })} style={{ width: '100%', height: 42, border: 'none', borderRadius: 12, cursor: 'pointer' }} />
                </div>
                <div>
                  <label className="neu-label">ECC LEVEL</label>
                  <select className="neu-select" value={draft.design.ecl} onChange={(e) => updateDesign({ ecl: e.target.value })}>
                    <option value="L">L (7%)</option>
                    <option value="M">M (15%)</option>
                    <option value="Q">Q (25%)</option>
                    <option value="H">H (30%)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {subTab === 'security' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="responsive-2col">
                <div>
                  <label className="neu-label">PIN ACCESS GATE (OPTIONAL)</label>
                  <input
                    className="neu-input font-mono"
                    inputMode="numeric"
                    placeholder="e.g. 2026"
                    value={draft.pinCode}
                    onChange={(e) => setDraft((p) => ({ ...p, pinCode: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="neu-label">MAX SCAN LIMIT (0 = UNLIMITED)</label>
                  <input
                    className="neu-input"
                    type="number"
                    min="0"
                    value={draft.maxScans}
                    onChange={(e) => setDraft((p) => ({ ...p, maxScans: e.target.value }))}
                  />
                </div>
              </div>

              <div className="responsive-2col">
                <div>
                  <label className="neu-label">EXPIRATION DATE/TIME</label>
                  <input
                    className="neu-input"
                    type="datetime-local"
                    value={draft.expiresAt ? draft.expiresAt.slice(0, 16) : ''}
                    onChange={(e) => setDraft((p) => ({ ...p, expiresAt: e.target.value ? new Date(e.target.value).toISOString() : '' }))}
                  />
                </div>
                <div>
                  <label className="neu-label">EXPIRED / PAUSED FALLBACK URL</label>
                  <input
                    className="neu-input"
                    placeholder="https://example.com/expired"
                    value={draft.fallbackUrl}
                    onChange={(e) => setDraft((p) => ({ ...p, fallbackUrl: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="neu-label">REAL-TIME SCAN WEBHOOK URL</label>
                <input
                  className="neu-input"
                  placeholder="https://hooks.yourapp.com/qr-scan"
                  value={draft.webhookUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, webhookUrl: e.target.value }))}
                />
              </div>

              <label className="neu-inset" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Burn After First Scan (One-Time Secret QR)</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Automatically pauses QR immediately after 1 successful scan</div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.burnAfterScan}
                  onChange={(e) => setDraft((p) => ({ ...p, burnAfterScan: e.target.checked }))}
                  style={{ width: 20, height: 20, accentColor: 'var(--accent)', flexShrink: 0 }}
                />
              </label>
            </div>
          )}

          <button type="submit" className="neu-primary-btn" style={{ padding: '14px 20px', fontSize: 15 }} disabled={saving}>
            {draft.id ? <Save size={17} /> : <Sparkles size={17} />}
            {saving ? 'Saving to Supabase...' : draft.id ? 'Update Live Dynamic QR' : 'Create & Activate Dynamic QR'}
          </button>
        </form>

        {/* Right Sticky Live Preview */}
        <div className="neu-card studio-preview-sticky" style={{ padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, fontWeight: 800 }}>Live Studio Preview</span>
            <span className="status-badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              60FPS INSTANT
            </span>
          </div>

          <QrPreview value={qrEncodedValue} design={draft.design} size={220} />

          <div className="neu-inset" style={{ width: '100%', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="font-mono" style={{ fontSize: 12, color: 'var(--accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {qrEncodedValue}
            </span>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="neu-pill-btn"
                style={{ padding: '6px 10px', fontSize: 11 }}
                onClick={() => {
                  navigator.clipboard?.writeText(qrEncodedValue);
                  onToast('Link copied!');
                }}
              >
                <Copy size={12} /> Copy
              </button>
              {draft.id && (
                <a
                  href={`${baseOrigin}/r/${draft.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="neu-pill-btn"
                  style={{ padding: '6px 10px', fontSize: 11, textDecoration: 'none', color: 'var(--accent)' }}
                >
                  <ExternalLink size={12} /> Test
                </a>
              )}
            </div>
          </div>

          <div className="responsive-2col" style={{ width: '100%' }}>
            <button
              type="button"
              className="neu-pill-btn"
              style={{ padding: '10px 12px', fontSize: 13 }}
              onClick={() => downloadSvg(getExportSvg(), `${draft.slug || 'dynamic-qr'}.svg`)}
            >
              <Download size={15} style={{ color: 'var(--accent)' }} /> Export SVG
            </button>
            <button
              type="button"
              className="neu-pill-btn"
              style={{ padding: '10px 12px', fontSize: 13 }}
              onClick={() => downloadPng(getExportSvg(), `${draft.slug || 'dynamic-qr'}.png`, 4)}
            >
              <Download size={15} style={{ color: 'var(--green)' }} /> HD PNG (4x)
            </button>
            <button
              type="button"
              className="neu-pill-btn"
              style={{ padding: '10px 12px', fontSize: 13 }}
              onClick={handleCopyPng}
            >
              {copiedImg ? <Check size={15} style={{ color: 'var(--green)' }} /> : <Copy size={15} />}
              {copiedImg ? 'Copied PNG!' : 'Copy Image'}
            </button>
            <button
              type="button"
              className="neu-pill-btn"
              style={{ padding: '10px 12px', fontSize: 13 }}
              onClick={handlePrint}
            >
              <Printer size={15} style={{ color: 'var(--blue)' }} /> Print Card
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
