import React from 'react';
import { Globe, Lock, Plus, X } from 'lucide-react';
import { TabInfo } from '../../shared/types';

interface TabOverviewModalProps {
  tabs: TabInfo[];
  activeTabId: string;
  onSelect: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseModal: () => void;
}

export const TabOverviewModal: React.FC<TabOverviewModalProps> = ({
  tabs,
  activeTabId,
  onSelect,
  onCloseTab,
  onNewTab,
  onCloseModal
}) => {
  return (
    <div className="modal-overlay" onClick={onCloseModal}>
      <div
        className="modal-card"
        style={{ width: 780, maxWidth: '94vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>Tab Overview ({tabs.length})</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="pill-btn primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              onClick={() => {
                onNewTab();
                onCloseModal();
              }}
            >
              <Plus size={14} /> New Tab
            </button>
            <button type="button" className="icon-btn" onClick={onCloseModal}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => {
                onSelect(tab.id);
                onCloseModal();
              }}
              style={{
                padding: 12,
                borderRadius: 12,
                border: tab.id === activeTabId ? '2px solid var(--accent)' : '1px solid var(--border-subtle)',
                background: 'var(--bg-hover)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                position: 'relative'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  {tab.isPrivate ? <Lock size={13} /> : <Globe size={13} />}
                  <span style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {tab.title}
                  </span>
                </div>
                {!tab.isPinned && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 22, height: 22 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {tab.isStartPage ? 'Start Page' : tab.url}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
