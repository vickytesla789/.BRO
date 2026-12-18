import React, { useEffect, useState } from 'react';
import { RefreshCw, Send, Sparkles, X } from 'lucide-react';
import { TabInfo } from '../../shared/types';

interface AISummaryDrawerProps {
  activeTab: TabInfo | undefined;
  hasGeminiApiKey: boolean;
  onOpenSettings: () => void;
  onClose: () => void;
}

export const AISummaryDrawer: React.FC<AISummaryDrawerProps> = ({
  activeTab,
  hasGeminiApiKey,
  onOpenSettings,
  onClose
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [bullets, setBullets] = useState<string[]>([]);
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);

  const runSummary = async () => {
    if (!activeTab || activeTab.isStartPage) return;
    setLoading(true);
    setError('');
    const res = await window.safariAPI.summarizeTab(activeTab.id);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Failed to summarize page.');
      return;
    }
    setTitle(res.title || activeTab.title);
    setSummary(res.summary || '');
    setBullets(res.bullets || []);
  };

  useEffect(() => {
    setSummary('');
    setBullets([]);
    setQaHistory([]);
    setError('');
    if (activeTab && !activeTab.isStartPage && hasGeminiApiKey) {
      runSummary();
    }
  }, [activeTab?.id, activeTab?.url, hasGeminiApiKey]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab || activeTab.isStartPage || !question.trim()) return;
    const qText = question.trim();
    setQuestion('');
    setLoading(true);
    setError('');
    const res = await window.safariAPI.summarizeTab(activeTab.id, qText);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Failed to answer question.');
      return;
    }
    setQaHistory((prev) => [...prev, { q: qText, a: res.answer || '' }]);
  };

  return (
    <aside
      className="glass-card"
      style={{
        width: 340,
        flexShrink: 0,
        height: '100%',
        borderRadius: 0,
        borderLeft: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 14px',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Sparkles size={15} color="var(--accent)" />
          <span style={{ fontSize: 13.5, fontWeight: 700 }}>AI Summary</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {activeTab && !activeTab.isStartPage && (
            <button
              type="button"
              className="icon-btn"
              onClick={runSummary}
              disabled={loading}
              title="Refresh Summary"
            >
              <RefreshCw size={13} />
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onClose} title="Close AI Summary">
            <X size={14} />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!hasGeminiApiKey ? (
          <div className="glass-card" style={{ padding: 12, fontSize: 12.5, lineHeight: 1.5 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Gemini API Key Required</div>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 10 }}>
              Add your Gemini API key in Settings to generate page summaries and ask follow-up questions.
            </p>
            <button type="button" className="pill-btn primary" onClick={onOpenSettings}>
              Open Settings
            </button>
          </div>
        ) : !activeTab || activeTab.isStartPage ? (
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', padding: 8 }}>
            Open any web page to generate an AI summary.
          </div>
        ) : (
          <>
            {title && (
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{title}</div>
            )}

            {loading && !summary && (
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Analyzing page content...</div>
            )}

            {error && (
              <div style={{ fontSize: 12, color: 'var(--danger)', lineHeight: 1.45 }}>{error}</div>
            )}

            {summary && (
              <div
                style={{
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  color: 'var(--text-primary)',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-url-bar)'
                }}
              >
                {summary}
              </div>
            )}

            {bullets.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  KEY POINTS
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, lineHeight: 1.45 }}>
                  {bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            {qaHistory.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  FOLLOW-UP Q&amp;A
                </div>
                {qaHistory.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 9,
                      background: 'var(--bg-url-bar)',
                      fontSize: 12,
                      lineHeight: 1.45
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--accent)' }}>Q: {item.q}</div>
                    <div>{item.a}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {hasGeminiApiKey && activeTab && !activeTab.isStartPage && (
        <form
          onSubmit={handleAsk}
          style={{
            padding: 10,
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            gap: 6
          }}
        >
          <input
            type="text"
            placeholder="Ask a follow-up question..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
            style={{
              flex: 1,
              padding: '7px 10px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              fontSize: 12.5
            }}
          />
          <button type="submit" className="pill-btn primary" disabled={loading || !question.trim()} title="Ask">
            <Send size={13} />
          </button>
        </form>
      )}
    </aside>
  );
};
