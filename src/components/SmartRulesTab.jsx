import React, { useState, useEffect } from 'react';
import { GitBranch, Smartphone, Clock, Globe, Split, Play, Save, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';

export function SmartRulesTab({ qrs, selectedQrId, onSelectQrId, onSaveQr, onRefreshAnalytics, onToast }) {
  const activeQr = qrs.find((q) => q.id === selectedQrId) || qrs[0] || null;
  const [rules, setRules] = useState(null);
  const [saving, setSaving] = useState(false);

  // Simulator state
  const [simOs, setSimOs] = useState('iOS');
  const [simCountry, setSimCountry] = useState('IN');
  const [simHour, setSimHour] = useState(new Date().getHours());
  const [simResult, setSimResult] = useState(null);

  useEffect(() => {
    if (activeQr) {
      setRules(
        JSON.parse(
          JSON.stringify(
            activeQr.rules || {
              device: { enabled: false, ios: '', android: '', desktop: '' },
              schedule: { enabled: false, startHour: 9, endHour: 18, activeUrl: '' },
              geo: { enabled: false, rules: [] },
              abTest: { enabled: false, variants: [] }
            }
          )
        )
      );
      setSimResult(null);
    }
  }, [activeQr?.id]);

  if (!activeQr || !rules) {
    return (
      <div className="neu-card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
        Create a Dynamic QR first to configure Smart Routing rules.
      </div>
    );
  }

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveQr({ id: activeQr.id, rules });
      onToast(`Smart rules saved for /r/${activeQr.slug}!`);
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunSimulator = async () => {
    try {
      // Save latest rules first so simulation reflects current edits immediately
      await onSaveQr({ id: activeQr.id, rules });
      const res = await api.simulateScan(activeQr.id, {
        os: simOs,
        country: simCountry,
        simHour: Number(simHour),
        count: 1
      });
      setSimResult({
        destination: res.lastResolution?.destination,
        ruleMatched: res.lastResolution?.ruleMatched,
        latencyMs: res.events?.[0]?.latencyMs || 0.25
      });
      if (res.qr?.rules) {
        setRules(JSON.parse(JSON.stringify(res.qr.rules)));
      }
      onRefreshAnalytics();
      onToast(`Simulated ${simOs} (${simCountry}) scan in ${res.events?.[0]?.latencyMs || 0.25}ms`);
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const addGeoRule = () => {
    setRules((r) => ({
      ...r,
      geo: {
        ...r.geo,
        enabled: true,
        rules: [...(r.geo.rules || []), { country: 'US', url: 'https://example.com/us' }]
      }
    }));
  };

  const addAbVariant = () => {
    const nextLetter = String.fromCharCode(65 + (rules.abTest.variants?.length || 0));
    setRules((r) => ({
      ...r,
      abTest: {
        ...r.abTest,
        enabled: true,
        variants: [
          ...(r.abTest.variants || []),
          { id: nextLetter, label: `Variant ${nextLetter}`, url: 'https://example.com/', weight: 50, scans: 0 }
        ]
      }
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800 }}>Smart Routing Engine</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Dynamic OS, Schedule, Geo-Region &amp; A/B Split Testing evaluated in &lt;1ms
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="neu-select"
            style={{ width: '100%', maxWidth: 240, flex: '1 1 180px' }}
            value={activeQr.id}
            onChange={(e) => onSelectQrId(e.target.value)}
          >
            {qrs.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title} (/r/{q.slug})
              </option>
            ))}
          </select>
          <button type="button" className="neu-primary-btn" style={{ padding: '11px 18px' }} onClick={handleSave} disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save Rules'}
          </button>
        </div>
      </div>

      {/* Live Rule Simulator */}
      <div className="neu-card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14 }}>
            <GitBranch size={17} style={{ color: 'var(--accent)' }} />
            Live Redirect Rule Tester
          </div>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>
            Priority: Schedule &rarr; Geo &rarr; Device OS &rarr; A/B Split &rarr; Default
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
          <div>
            <label className="neu-label">DEVICE OS</label>
            <select className="neu-select" value={simOs} onChange={(e) => setSimOs(e.target.value)}>
              <option value="iOS">iOS (iPhone / iPad)</option>
              <option value="Android">Android</option>
              <option value="Desktop">Desktop (Win/Mac)</option>
            </select>
          </div>
          <div>
            <label className="neu-label">COUNTRY CODE</label>
            <select className="neu-select" value={simCountry} onChange={(e) => setSimCountry(e.target.value)}>
              <option value="IN">IN (India)</option>
              <option value="US">US (United States)</option>
              <option value="UK">UK (United Kingdom)</option>
              <option value="DE">DE (Germany)</option>
              <option value="SG">SG (Singapore)</option>
              <option value="AE">AE (UAE)</option>
            </select>
          </div>
          <div>
            <label className="neu-label">LOCAL HOUR (0-23)</label>
            <input className="neu-input" type="number" min="0" max="23" value={simHour} onChange={(e) => setSimHour(e.target.value)} />
          </div>
          <button type="button" className="neu-primary-btn" style={{ padding: '12px 16px' }} onClick={handleRunSimulator}>
            <Play size={15} /> Test &amp; Simulate
          </button>
        </div>

        {simResult && (
          <div className="neu-inset" style={{ marginTop: 12, padding: '12px 14px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <span className="status-badge" style={{ background: 'rgba(16,185,129,0.16)', color: 'var(--green)', marginRight: 8 }}>
                MATCHED: {simResult.ruleMatched}
              </span>
              <span className="font-mono" style={{ fontSize: 13, fontWeight: 700 }}>{simResult.destination}</span>
            </div>
            <span className="font-mono status-badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              ⚡ {simResult.latencyMs}ms
            </span>
          </div>
        )}
      </div>

      {/* 4 Rule Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 16 }}>
        {/* 1. Device Routing */}
        <div className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="neu-icon-well" style={{ color: 'var(--accent)', width: 38, height: 38 }}>
                <Smartphone size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>Device / OS Router</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>App Store vs Play Store vs Web</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(rules.device?.enabled)}
              onChange={(e) => setRules((r) => ({ ...r, device: { ...r.device, enabled: e.target.checked } }))}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </div>
          <input
            className="neu-input"
            placeholder="iOS URL (e.g. https://apps.apple.com/...)"
            value={rules.device?.ios || ''}
            onChange={(e) => setRules((r) => ({ ...r, device: { ...r.device, ios: e.target.value } }))}
          />
          <input
            className="neu-input"
            placeholder="Android URL (e.g. https://play.google.com/...)"
            value={rules.device?.android || ''}
            onChange={(e) => setRules((r) => ({ ...r, device: { ...r.device, android: e.target.value } }))}
          />
          <input
            className="neu-input"
            placeholder="Desktop Fallback URL"
            value={rules.device?.desktop || ''}
            onChange={(e) => setRules((r) => ({ ...r, device: { ...r.device, desktop: e.target.value } }))}
          />
        </div>

        {/* 2. Schedule Routing */}
        <div className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="neu-icon-well" style={{ color: 'var(--amber)', width: 38, height: 38 }}>
                <Clock size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>Time-of-Day Schedule</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Route differently during peak hours</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(rules.schedule?.enabled)}
              onChange={(e) => setRules((r) => ({ ...r, schedule: { ...r.schedule, enabled: e.target.checked } }))}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="neu-label">START HOUR (0-23)</label>
              <input
                className="neu-input"
                type="number"
                min="0"
                max="23"
                value={rules.schedule?.startHour ?? 9}
                onChange={(e) => setRules((r) => ({ ...r, schedule: { ...r.schedule, startHour: Number(e.target.value) } }))}
              />
            </div>
            <div>
              <label className="neu-label">END HOUR (0-23)</label>
              <input
                className="neu-input"
                type="number"
                min="0"
                max="23"
                value={rules.schedule?.endHour ?? 18}
                onChange={(e) => setRules((r) => ({ ...r, schedule: { ...r.schedule, endHour: Number(e.target.value) } }))}
              />
            </div>
          </div>
          <div>
            <label className="neu-label">SCHEDULED ACTIVE URL</label>
            <input
              className="neu-input"
              placeholder="https://example.com/happy-hour"
              value={rules.schedule?.activeUrl || ''}
              onChange={(e) => setRules((r) => ({ ...r, schedule: { ...r.schedule, activeUrl: e.target.value } }))}
            />
          </div>
        </div>

        {/* 3. Geo Routing */}
        <div className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="neu-icon-well" style={{ color: 'var(--blue)', width: 38, height: 38 }}>
                <Globe size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>Geo / Country Routing</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Localized URLs by region</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(rules.geo?.enabled)}
              onChange={(e) => setRules((r) => ({ ...r, geo: { ...r.geo, enabled: e.target.checked } }))}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </div>

          {(rules.geo?.rules || []).map((gr, idx) => (
            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '70px 1fr auto', gap: 8 }}>
              <input
                className="neu-input font-mono"
                value={gr.country}
                onChange={(e) => {
                  const next = [...rules.geo.rules];
                  next[idx] = { ...next[idx], country: e.target.value.toUpperCase() };
                  setRules((r) => ({ ...r, geo: { ...r.geo, rules: next } }));
                }}
                placeholder="IN"
              />
              <input
                className="neu-input"
                value={gr.url}
                onChange={(e) => {
                  const next = [...rules.geo.rules];
                  next[idx] = { ...next[idx], url: e.target.value };
                  setRules((r) => ({ ...r, geo: { ...r.geo, rules: next } }));
                }}
                placeholder="https://example.in"
              />
              <button
                type="button"
                className="neu-pill-btn"
                style={{ width: 38, color: 'var(--red)' }}
                onClick={() => {
                  const next = rules.geo.rules.filter((_, i) => i !== idx);
                  setRules((r) => ({ ...r, geo: { ...r.geo, rules: next } }));
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}

          <button type="button" className="neu-pill-btn" style={{ padding: '9px 14px', fontSize: 12 }} onClick={addGeoRule}>
            <Plus size={14} /> Add Country Rule
          </button>
        </div>

        {/* 4. A/B Split Testing */}
        <div className="neu-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="neu-icon-well" style={{ color: 'var(--green)', width: 38, height: 38 }}>
                <Split size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>A/B Split Testing</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Weighted traffic distribution</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(rules.abTest?.enabled)}
              onChange={(e) => setRules((r) => ({ ...r, abTest: { ...r.abTest, enabled: e.target.checked } }))}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </div>

          {(rules.abTest?.variants || []).map((v, idx) => (
            <div key={idx} className="neu-inset" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px auto', gap: 8, alignItems: 'center' }}>
                <input
                  className="neu-input"
                  value={v.label}
                  onChange={(e) => {
                    const next = [...rules.abTest.variants];
                    next[idx] = { ...next[idx], label: e.target.value };
                    setRules((r) => ({ ...r, abTest: { ...r.abTest, variants: next } }));
                  }}
                  placeholder="Variant Label"
                />
                <input
                  className="neu-input"
                  type="number"
                  min="1"
                  max="100"
                  value={v.weight}
                  onChange={(e) => {
                    const next = [...rules.abTest.variants];
                    next[idx] = { ...next[idx], weight: Number(e.target.value) };
                    setRules((r) => ({ ...r, abTest: { ...r.abTest, variants: next } }));
                  }}
                  title="Weight %"
                />
                <span className="status-badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  {v.scans || 0} hits
                </span>
              </div>
              <input
                className="neu-input"
                value={v.url}
                onChange={(e) => {
                  const next = [...rules.abTest.variants];
                  next[idx] = { ...next[idx], url: e.target.value };
                  setRules((r) => ({ ...r, abTest: { ...r.abTest, variants: next } }));
                }}
                placeholder="https://example.com/variant"
              />
            </div>
          ))}

          <button type="button" className="neu-pill-btn" style={{ padding: '9px 14px', fontSize: 12 }} onClick={addAbVariant}>
            <Plus size={14} /> Add Split Variant
          </button>
        </div>
      </div>
    </div>
  );
}
