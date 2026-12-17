import React from 'react';
import { Download, TrendingUp, Smartphone, Globe, GitBranch, Zap } from 'lucide-react';
import { triggerBlobDownload } from '../lib/qrRenderer.js';

export function AnalyticsTab({ analytics, qrs, onToast }) {
  const daily = analytics?.dailySeries || [];
  const maxDay = Math.max(1, ...daily.map((d) => d.count));
  const osList = analytics?.osBreakdown || [];
  const maxOs = Math.max(1, ...osList.map((o) => o.count));
  const countries = analytics?.countryBreakdown || [];
  const maxCountry = Math.max(1, ...countries.map((c) => c.count));

  const abQrs = qrs.filter((q) => q.rules?.abTest?.enabled && q.rules?.abTest?.variants?.length > 0);

  const exportCsv = () => {
    const lines = ['id,title,slug,type,status,scans,unique_est,destination'];
    for (const q of qrs) {
      lines.push(
        `${q.id},"${q.title.replace(/"/g, '""')}",${q.slug},${q.payloadType},${q.status},${q.scans},${q.uniqueEst},"${q.destination}"`
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, `dynamicqr-analytics-${new Date().toISOString().slice(0, 10)}.csv`);
    onToast('Analytics CSV report downloaded!');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800 }}>Analytics &amp; Reports</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Live scan velocity, OS telemetry, geo distribution &amp; A/B performance from Supabase
          </p>
        </div>
        <button type="button" className="neu-primary-btn" style={{ padding: '10px 16px', borderRadius: 999, fontSize: 13 }} onClick={exportCsv}>
          <Download size={15} /> Export CSV Report
        </button>
      </div>

      {/* 14-Day Velocity Chart */}
      <div className="neu-card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15 }}>
            <TrendingUp size={17} style={{ color: 'var(--accent)' }} />
            14-Day Scan Velocity
          </div>
          <span className="status-badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
            AVG {analytics?.kpis?.avgLatencyMs || 0}ms REDIRECT
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, daily.length)}, 1fr)`, gap: 6, alignItems: 'end', height: 170, paddingTop: 12, overflowX: 'auto' }}>
          {daily.map((d) => {
            const pct = d.count === 0 ? 4 : Math.max(10, Math.round((d.count / maxDay) * 100));
            return (
              <div key={d.date} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end', minWidth: 18 }}>
                <span className="tabular-nums" style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)' }}>
                  {d.count}
                </span>
                <div
                  className="neu-card-sm"
                  style={{
                    width: '100%',
                    maxWidth: 28,
                    height: `${pct}%`,
                    borderRadius: 10,
                    background: d.count > 0 ? 'linear-gradient(180deg, #ff852e 0%, #f96306 100%)' : 'var(--shadow-dark)',
                    opacity: d.count > 0 ? 1 : 0.25,
                    boxShadow: d.count > 0 ? '0 4px 10px rgba(255,116,23,0.28)' : 'none'
                  }}
                  title={`${d.date}: ${d.count} scans`}
                />
                <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-subtle)' }}>{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* OS + Geo Breakdown */}
      <div className="responsive-2col" style={{ gap: 18 }}>
        <div className="neu-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, marginBottom: 14 }}>
            <Smartphone size={17} style={{ color: 'var(--green)' }} /> Device &amp; OS Breakdown
          </div>
          {osList.length === 0 ? (
            <div className="neu-inset" style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No device telemetry recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {osList.map((o) => (
                <div key={o.name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 5 }}>
                    <span>{o.name}</span>
                    <span className="tabular-nums">{o.count.toLocaleString()}</span>
                  </div>
                  <div className="neu-inset" style={{ height: 10, borderRadius: 999, overflow: 'hidden', padding: 2 }}>
                    <div
                      style={{
                        width: `${Math.round((o.count / maxOs) * 100)}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: 'linear-gradient(90deg, #10b981, #34d399)'
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="neu-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, marginBottom: 14 }}>
            <Globe size={17} style={{ color: 'var(--blue)' }} /> Top Regions
          </div>
          {countries.length === 0 ? (
            <div className="neu-inset" style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No region telemetry recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {countries.map((c) => (
                <div key={c.name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 5 }}>
                    <span>{c.name}</span>
                    <span className="tabular-nums">{c.count.toLocaleString()}</span>
                  </div>
                  <div className="neu-inset" style={{ height: 10, borderRadius: 999, overflow: 'hidden', padding: 2 }}>
                    <div
                      style={{
                        width: `${Math.round((c.count / maxCountry) * 100)}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: 'linear-gradient(90deg, #3b82f6, #60a5fa)'
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* A/B Split Leaderboard */}
      {abQrs.length > 0 && (
        <div className="neu-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, marginBottom: 14 }}>
            <GitBranch size={17} style={{ color: 'var(--purple)' }} /> Active A/B Split Experiments
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {abQrs.map((qr) => {
              const totalHits = qr.rules.abTest.variants.reduce((s, v) => s + (v.scans || 0), 0) || 1;
              return (
                <div key={qr.id} className="neu-inset" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontWeight: 800 }}>{qr.title}</span>
                    <span className="font-mono" style={{ fontSize: 12, color: 'var(--accent)' }}>/r/{qr.slug}</span>
                  </div>
                  <div className="responsive-2col">
                    {qr.rules.abTest.variants.map((v) => {
                      const share = Math.round(((v.scans || 0) / totalHits) * 100);
                      return (
                        <div key={v.id} className="neu-card-sm" style={{ padding: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13 }}>
                            <span>{v.label}</span>
                            <span style={{ color: 'var(--accent)' }}>{share}%</span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                            Target weight: {v.weight}% &bull; <strong>{v.scans || 0}</strong> scans
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rule Engine Telemetry */}
      <div className="neu-card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, marginBottom: 12 }}>
          <Zap size={17} style={{ color: 'var(--amber)' }} /> Routing Rule Hits
        </div>
        {(analytics?.ruleBreakdown || []).length === 0 ? (
          <div className="neu-inset" style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No rule hits recorded yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {analytics.ruleBreakdown.map((r) => (
              <div key={r.name} className="neu-card-sm" style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="font-mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>{r.name}</span>
                <strong className="tabular-nums" style={{ fontSize: 14 }}>{r.count}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
