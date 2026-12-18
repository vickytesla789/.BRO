import React, { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { ReaderArticle } from '../../shared/types';

interface ReaderViewProps {
  article: ReaderArticle;
  onClose: () => void;
}

export const ReaderView: React.FC<ReaderViewProps> = ({ article, onClose }) => {
  const [fontSize, setFontSize] = useState(18);
  const [fontFamily, setFontFamily] = useState<'serif' | 'sans'>('serif');
  const [theme, setTheme] = useState<'light' | 'sepia' | 'dark'>('light');

  return (
    <div className={`reader-view reader-${theme}`}>
      <div
        style={{
          maxWidth: 700,
          margin: '0 auto 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: 12,
          borderBottom: '1px solid rgba(128,128,128,0.2)'
        }}
      >
        <div style={{ fontSize: 12, opacity: 0.7 }}>{article.siteName || article.url}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="pill-btn"
            onClick={() => setFontSize((s) => Math.max(14, s - 2))}
            title="Decrease Font Size"
          >
            <Minus size={13} />
          </button>
          <span style={{ fontSize: 12 }}>{fontSize}px</span>
          <button
            type="button"
            className="pill-btn"
            onClick={() => setFontSize((s) => Math.min(28, s + 2))}
            title="Increase Font Size"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            className="pill-btn"
            onClick={() => setFontFamily((f) => (f === 'serif' ? 'sans' : 'serif'))}
          >
            {fontFamily === 'serif' ? 'Serif' : 'Sans'}
          </button>
          {(['light', 'sepia', 'dark'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                border: theme === t ? '2px solid var(--accent)' : '1px solid rgba(128,128,128,0.4)',
                background: t === 'light' ? '#fbfbfd' : t === 'sepia' ? '#f5efdc' : '#161618'
              }}
              title={`Reader ${t} theme`}
            />
          ))}
          <button type="button" className="pill-btn" onClick={onClose} title="Exit Reader Mode">
            <X size={13} />
          </button>
        </div>
      </div>

      <article
        className="reader-article"
        style={{
          fontSize,
          fontFamily: fontFamily === 'serif' ? 'Georgia, "Times New Roman", serif' : 'var(--font-sans)'
        }}
      >
        <h1>{article.title}</h1>
        {article.byline && (
          <div style={{ fontSize: 14, opacity: 0.7, marginBottom: 24 }}>By {article.byline}</div>
        )}
        <div dangerouslySetInnerHTML={{ __html: article.contentHtml }} />
      </article>
    </div>
  );
};
