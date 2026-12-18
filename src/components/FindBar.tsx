import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

interface FindBarProps {
  tabId: string;
  matchInfo: { activeMatchOrdinal: number; matches: number };
  topOffset?: number;
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({ tabId, matchInfo, topOffset, onClose }) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    return () => {
      window.safariAPI.stopFindInPage(tabId);
    };
  }, [tabId]);

  const runSearch = (forward: boolean) => {
    if (!query.trim()) return;
    window.safariAPI.findInPage(tabId, query, forward);
  };

  return (
    <div className="find-bar" style={topOffset !== undefined ? { top: topOffset } : undefined}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        placeholder="Find in page..."
        onChange={(e) => {
          const val = e.target.value;
          setQuery(val);
          if (val.trim()) window.safariAPI.findInPage(tabId, val, true);
          else window.safariAPI.stopFindInPage(tabId);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') runSearch(!e.shiftKey);
          if (e.key === 'Escape') onClose();
        }}
        style={{
          border: 'none',
          outline: 'none',
          background: 'transparent',
          fontSize: 13,
          width: 180
        }}
      />
      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', minWidth: 42, textAlign: 'center' }}>
        {query ? `${matchInfo.activeMatchOrdinal}/${matchInfo.matches}` : ''}
      </span>
      <button type="button" className="icon-btn" onClick={() => runSearch(false)} title="Previous">
        <ChevronUp size={14} />
      </button>
      <button type="button" className="icon-btn" onClick={() => runSearch(true)} title="Next">
        <ChevronDown size={14} />
      </button>
      <button type="button" className="icon-btn" onClick={onClose} title="Close">
        <X size={14} />
      </button>
    </div>
  );
};
