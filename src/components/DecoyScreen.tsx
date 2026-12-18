import React from 'react';
import { DecoyTemplate } from '../../shared/types';

interface DecoyScreenProps {
  template: DecoyTemplate;
  onExit: () => void;
}

export const DecoyScreen: React.FC<DecoyScreenProps> = ({ template, onExit }) => {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: template === 'terminal' ? '#0f1117' : '#f8fafc',
        color: template === 'terminal' ? '#e2e8f0' : '#0f172a',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: template === 'terminal' ? 'monospace' : 'var(--font-sans)'
      }}
    >
      {/* Top Mock Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 20px',
          borderBottom: template === 'terminal' ? '1px solid #1e293b' : '1px solid #e2e8f0',
          background: template === 'terminal' ? '#161b22' : '#ffffff'
        }}
      >
        <div style={{ fontSize: 13.5, fontWeight: 700 }}>
          {template === 'spreadsheet' && 'Q4_Financial_Forecast_2026.xlsx — Read-Only'}
          {template === 'notes' && 'Architecture Review — Sprint Planning Notes'}
          {template === 'terminal' && 'build-pipeline — tsc && vite build'}
        </div>
        <button
          type="button"
          onClick={onExit}
          style={{
            fontSize: 11.5,
            padding: '4px 10px',
            borderRadius: 6,
            border: '1px solid rgba(128,128,128,0.3)',
            opacity: 0.65
          }}
          title="Return to Browser (or double-click left edge)"
        >
          Return
        </button>
      </div>

      {/* Mock Content */}
      <div style={{ flex: 1, padding: 28, overflowY: 'auto' }}>
        {template === 'spreadsheet' && (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, background: '#ffffff' }}>
            <thead>
              <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
                <th style={{ padding: 10, border: '1px solid #cbd5e1' }}>Department</th>
                <th style={{ padding: 10, border: '1px solid #cbd5e1' }}>Q1 Actual</th>
                <th style={{ padding: 10, border: '1px solid #cbd5e1' }}>Q2 Actual</th>
                <th style={{ padding: 10, border: '1px solid #cbd5e1' }}>Q3 Forecast</th>
                <th style={{ padding: 10, border: '1px solid #cbd5e1' }}>Variance</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Infrastructure', '$42,100', '$44,850', '$43,200', '-3.7%'],
                ['Product Engineering', '$128,400', '$131,900', '$135,000', '+2.3%'],
                ['Security & Compliance', '$31,500', '$34,200', '$36,000', '+5.2%'],
                ['Operations', '$19,800', '$20,100', '$19,500', '-3.0%'],
                ['Cloud Compute', '$54,300', '$52,900', '$51,400', '-2.8%']
              ].map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, i) => (
                    <td key={i} style={{ padding: 10, border: '1px solid #e2e8f0' }}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {template === 'notes' && (
          <div style={{ maxWidth: 740, margin: '0 auto', lineHeight: 1.7, fontSize: 14 }}>
            <h2 style={{ marginBottom: 12 }}>Sprint 14 — Technical Action Items</h2>
            <p>1. Finalize API rate-limiting thresholds across edge workers before Friday deployment.</p>
            <p>2. Audit TLS 1.3 cipher suites and rotate staging service certificates.</p>
            <p>3. Optimize database read-replica connection pooling for peak morning traffic.</p>
            <p>4. Schedule regression suite run on Windows & macOS release artifacts.</p>
          </div>
        )}

        {template === 'terminal' && (
          <pre style={{ fontSize: 13, lineHeight: 1.65 }}>
{`[14:15:02] Starting production verification suite...
[14:15:03] tsc --noEmit ............................ OK (0 errors)
[14:15:05] vite build .............................. OK (346.8 kB)
[14:15:06] Running integration checks .............. 48/48 passed
[14:15:07] Memory footprint ........................ 142 MB (nominal)
[14:15:07] Ready for deployment.`}
          </pre>
        )}
      </div>
    </div>
  );
};
