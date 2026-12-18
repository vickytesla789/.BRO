import React, { useEffect, useRef, useState } from 'react';
import { Globe, Search, X } from 'lucide-react';
import { TabSearchResult } from '../../shared/types';

interface SearchTabsModalProps {
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onClose: () => void;
}

export const SearchTabsModal: React.FC<SearchTabsModalProps> = ({
  activeTabId,
  onSelectTab,
  onClose
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TabSearchResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    window.safariAPI
      .searchAcrossTabs(query)
      .then((res) => {
        if (!cancelled) {
          setResults(res);
          setSelectedIndex(0);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = results[selectedIndex];
      if (target) {
        onSelectTab(target.tabId);
        onClose();
      }
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 95, alignItems: 'flex-start', paddingTop: 92 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 560, maxWidth: '92vw', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--bg-url-bar)',
            border: '1px solid var(--border-subtle)'
          }}
        >
          <Search size={15} color="var(--accent)" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search open tabs by title, URL, or page text... (Enter to switch)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: 13.5,
              color: 'var(--text-primary)'
            }}
          />
          <button type="button" className="icon-btn" onClick={onClose} title="Close (Esc)">
            <X size={14} />
          </button>
        </div>

        <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {results.length === 0 ? (
            <div style={{ padding: '22px 12px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              No matching open tabs found.
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const isCurrent = item.tabId === activeTabId;
              return (
                <button
                  key={item.tabId}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onSelectTab(item.tabId);
                    onClose();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '9px 10px',
                    borderRadius: 9,
                    textAlign: 'left',
                    background: isSelected ? 'var(--accent-soft)' : 'transparent',
                    border: isSelected ? '1px solid var(--accent)' : '1px solid transparent',
                    cursor: 'pointer'
                  }}
                >
                  {item.favicon ? (
                    <img src={item.favicon} alt="" style={{ width: 16, height: 16, borderRadius: 3, marginTop: 2, flexShrink: 0 }} />
                  ) : (
                    <Globe size={16} style={{ marginTop: 2, opacity: 0.65, flexShrink: 0 }} />
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {item.title || 'New Tab'}
                      </span>
                      {isCurrent && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: 'var(--accent)',
                            color: '#fff',
                            flexShrink: 0
                          }}
                        >
                          Active
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {item.url}
                    </div>
                    {item.snippet && (
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--text-tertiary)',
                          marginTop: 2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {item.snippet}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
