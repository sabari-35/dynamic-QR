import React, { useState } from 'react';
import JSZip from 'jszip';
import { Rocket, FileArchive, Printer, Sparkles, Upload } from 'lucide-react';
import { api } from '../lib/api.js';
import { generateStyledQrSvg, triggerBlobDownload } from '../lib/qrRenderer.js';
import { QrPreview } from './QrPreview.jsx';

export function BulkTab({ baseOrigin, onBatchCreated, onToast }) {
  const [rawText, setRawText] = useState('');
  const [folder, setFolder] = useState('Bulk Batch');
  const [dotStyle, setDotStyle] = useState('rounded');
  const [accentColor, setAccentColor] = useState('#ff7417');
  const [frameText, setFrameText] = useState('SCAN ME');
  const [generated, setGenerated] = useState([]);
  const [busy, setBusy] = useState(false);

  const parseRows = () => {
    return rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, i) => {
        const parts = line.split(',').map((p) => p.trim());
        if (parts.length === 1) {
          return { title: `Batch QR ${i + 1}`, destination: parts[0], slug: '' };
        }
        return {
          title: parts[0] || `Batch QR ${i + 1}`,
          destination: parts[1] || 'https://example.com',
          slug: parts[2] || ''
        };
      });
  };

  const handleGenerateBatch = async () => {
    const items = parseRows();
    if (items.length === 0) {
      onToast('Paste at least one row to generate', 'error');
      return;
    }
    setBusy(true);
    const t0 = performance.now();
    try {
      const sharedDesign = {
        fgColor: '#1e293b',
        bgColor: '#ffffff',
        useGradient: true,
        gradientEnd: accentColor,
        dotStyle,
        eyeStyle: 'rounded',
        eyeColor: accentColor,
        ecl: 'M',
        frameText,
        frameColor: accentColor,
        logoEmoji: '',
        logoDataUrl: ''
      };
      const res = await api.bulkCreateQrs({ items, sharedDesign, folder });
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      setGenerated(res.created || []);
      onBatchCreated();
      onToast(`Generated ${res.count} dynamic QRs in ${elapsed}ms!`);
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadZip = async () => {
    if (generated.length === 0) return;
    setBusy(true);
    try {
      const zip = new JSZip();
      const csvLines = ['title,slug,short_url,destination'];
      for (const qr of generated) {
        const shortUrl = `${baseOrigin}/r/${qr.slug}`;
        const svg = generateStyledQrSvg(shortUrl, qr.design, 420);
        zip.file(`${qr.slug}.svg`, svg);
        csvLines.push(`"${qr.title.replace(/"/g, '""')}",${qr.slug},${shortUrl},"${qr.destination}"`);
      }
      zip.file('manifest.csv', csvLines.join('\n'));
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(blob, `dynamicqr-batch-${Date.now()}.zip`);
      onToast(`Downloaded ZIP with ${generated.length} SVG QRs + CSV manifest!`);
    } finally {
      setBusy(false);
    }
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setRawText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handlePrintSheet = () => {
    if (generated.length === 0) return;
    const cards = generated
      .map((qr) => {
        const shortUrl = `${baseOrigin}/r/${qr.slug}`;
        const svg = generateStyledQrSvg(shortUrl, qr.design, 170);
        return `<div style="border:1px solid #e2e8f0;border-radius:14px;padding:12px;text-align:center;page-break-inside:avoid;">
          ${svg}
          <div style="font-weight:700;font-size:13px;margin-top:6px;">${qr.title}</div>
          <div style="font-family:monospace;font-size:11px;color:#64748b;">/r/${qr.slug}</div>
        </div>`;
      })
      .join('');
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    win.document.write(`<!doctype html><html><body style="font-family:sans-serif;padding:20px;">
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;">${cards}</div>
      <script>window.onload=()=>window.print();</script>
    </body></html>`);
    win.document.close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800 }}>Bulk Batch Engine</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Create up to 500 dynamic QRs in milliseconds &amp; export a complete SVG + CSV ZIP bundle
          </p>
        </div>
        <label className="neu-pill-btn" style={{ padding: '9px 14px', fontSize: 12 }}>
          <Upload size={14} style={{ color: 'var(--accent)' }} /> Import CSV / TXT
          <input type="file" accept=".csv,.txt" onChange={handleCsvUpload} style={{ display: 'none' }} />
        </label>
      </div>

      <div className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label className="neu-label">BATCH INPUT (FORMAT: TITLE, DESTINATION URL, OPTIONAL SLUG)</label>
          <textarea
            className="neu-textarea font-mono"
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={'Title, https://your-destination.com, optional-slug\nMenu Table 1, https://example.com/menu?t=1, table-1'}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <div>
            <label className="neu-label">CAMPAIGN FOLDER</label>
            <input className="neu-input" value={folder} onChange={(e) => setFolder(e.target.value)} />
          </div>
          <div>
            <label className="neu-label">DOT STYLE</label>
            <select className="neu-select" value={dotStyle} onChange={(e) => setDotStyle(e.target.value)}>
              <option value="rounded">Rounded</option>
              <option value="dots">Dots</option>
              <option value="square">Square</option>
              <option value="classy">Classy</option>
            </select>
          </div>
          <div>
            <label className="neu-label">FRAME BANNER</label>
            <input className="neu-input" value={frameText} onChange={(e) => setFrameText(e.target.value)} />
          </div>
          <div>
            <label className="neu-label">ACCENT COLOR</label>
            <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} style={{ width: '100%', height: 42, border: 'none', borderRadius: 12, cursor: 'pointer' }} />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="neu-primary-btn" style={{ padding: '12px 20px' }} onClick={handleGenerateBatch} disabled={busy}>
            <Rocket size={16} />
            {busy ? 'Processing...' : `Generate ${parseRows().length} Dynamic QRs`}
          </button>
          {generated.length > 0 && (
            <>
              <button type="button" className="neu-pill-btn" style={{ padding: '12px 18px', color: 'var(--green)' }} onClick={handleDownloadZip}>
                <FileArchive size={16} /> Download ZIP ({generated.length} SVGs + CSV)
              </button>
              <button type="button" className="neu-pill-btn" style={{ padding: '12px 18px', color: 'var(--blue)' }} onClick={handlePrintSheet}>
                <Printer size={16} /> Print Sticker Sheet
              </button>
            </>
          )}
        </div>
      </div>

      {generated.length > 0 && (
        <div className="neu-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontWeight: 800 }}>
            <Sparkles size={16} style={{ color: 'var(--accent)' }} />
            Ready Batch ({generated.length} QRs)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 14 }}>
            {generated.map((qr) => (
              <div key={qr.id} className="neu-card-sm" style={{ padding: 12, textAlign: 'center' }}>
                <QrPreview value={`${baseOrigin}/r/${qr.slug}`} design={qr.design} size={125} />
                <div style={{ fontWeight: 800, fontSize: 13, marginTop: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {qr.title}
                </div>
                <div className="font-mono" style={{ fontSize: 11, color: 'var(--accent)' }}>
                  /r/{qr.slug}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
