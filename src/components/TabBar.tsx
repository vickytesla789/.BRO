import React from 'react';
import { Globe, Lock, Pin, Plus, Volume2, VolumeX, X } from 'lucide-react';
import { TabInfo } from '../../shared/types';

interface TabBarProps {
  tabs: TabInfo[];
  activeTabId: string;
  compact?: boolean;
  onActivate: (tabId: string) => void;
  onClose: (tabId: string) => void;
  onTogglePin: (tabId: string) => void;
  onToggleMute: (tabId: string) => void;
  onNewTab: () => void;
  onContextMenuTab?: (tab: TabInfo, x: number, y: number) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  compact = false,
  onActivate,
  onClose,
  onTogglePin,
  onToggleMute,
  onNewTab,
  onContextMenuTab
}) => {
  const pinnedTabs = tabs.filter((t) => t.isPinned);
  const regularTabs = tabs.filter((t) => !t.isPinned);
  const ordered = [...pinnedTabs, ...regularTabs];

  return (
    <div className={compact ? 'compact-tabs no-drag' : 'tab-strip no-drag'}>
      {ordered.map((tab) => {
        const isActive = tab.id === activeTabId;
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/tab-id', tab.id);
              e.dataTransfer.effectAllowed = 'move';
            }}
            className={`tab-item ${isActive ? 'active' : ''} ${tab.isPinned ? 'pinned' : ''} ${tab.isSleeping ? 'sleeping' : ''}`}
            onClick={() => onActivate(tab.id)}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                onClose(tab.id);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              if (onContextMenuTab) {
                onContextMenuTab(tab, e.clientX, e.clientY);
              } else {
                onTogglePin(tab.id);
              }
            }}
            title={`${tab.title}${tab.isPinned ? ' (Pinned — right-click for options)' : ' (Right-click for options)'}`}
          >
            {tab.favicon ? (
              <img src={tab.favicon} alt="" className="tab-favicon" />
            ) : tab.isPrivate ? (
              <Lock size={13} style={{ flexShrink: 0, opacity: 0.8 }} />
            ) : (
              <Globe size={13} style={{ flexShrink: 0, opacity: 0.65 }} />
            )}

            {!tab.isPinned && <span className="tab-title">{tab.title || 'New Tab'}</span>}

            {!tab.isPinned && (tab.isAudible || tab.isMuted) && (
              <button
                type="button"
                className="tab-close"
                style={{ opacity: 0.85 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute(tab.id);
                }}
                title={tab.isMuted ? 'Unmute Tab' : 'Mute Tab'}
              >
                {tab.isMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              </button>
            )}

            {tab.isPinned && isActive && (
              <Pin size={9} style={{ position: 'absolute', top: 3, right: 3, opacity: 0.7 }} />
            )}

            {!tab.isPinned && (
              <button
                type="button"
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(tab.id);
                }}
                title="Close Tab"
              >
                <X size={12} />
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className="icon-btn"
        style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 8 }}
        onClick={onNewTab}
        title="New Tab (Ctrl+T)"
      >
        <Plus size={15} />
      </button>
    </div>
  );
};
