import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  BookMarked,
  BookOpen,
  Box,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  CreditCard,
  Download,
  ExternalLink,
  EyeOff,
  FileDown,
  FileText,
  FolderOpen,
  Ghost,
  Home,
  KeyRound,
  Languages,
  Layers,
  LayoutGrid,
  Lock,
  MapPin,
  Minus,
  MoreVertical,
  PanelLeft,
  Pin,
  Power,
  Printer,
  Radio,
  RotateCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Timer,
  Trash2,
  User,
  UserCheck,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import {
  BookmarkItem,
  BrowserProfile,
  BrowserSettings,
  BuiltinShortcutId,
  DownloadItem,
  MediaEnginePreset,
  PerformanceMode,
  PrivacyStats,
  ResearchFolder,
  SitePermissionEntry,
  TabContainer,
  TabGroup,
  TabGroupColor,
  TabInfo,
  ToolbarShortcutId
} from '../../shared/types';
import { TabBar } from './TabBar';

const GROUP_COLORS: Record<TabGroupColor, string> = {
  blue: '#007aff',
  purple: '#af52de',
  pink: '#ff2d55',
  red: '#ff3b30',
  orange: '#ff9500',
  green: '#34c759',
  teal: '#30b0c7',
  gray: '#8e8e93'
};

interface ToolbarProps {
  activeTab: TabInfo | undefined;
  groupTabs: TabInfo[];
  allTabs: TabInfo[];
  groups: TabGroup[];
  activeGroup: TabGroup | undefined;
  containers: TabContainer[];
  activeContainer: TabContainer | undefined;
  profiles: BrowserProfile[];
  researchFolders: ResearchFolder[];
  bookmarks: BookmarkItem[];
  frequentSearches: Array<{ query: string; count: number; lastUsedAt: number }>;
  sitePermissions: Record<string, SitePermissionEntry>;
  settings: BrowserSettings;
  privacyStats: PrivacyStats;
  downloads: DownloadItem[];
  sidebarOpen: boolean;
  chatOpen: boolean;
  networkHubOpen: boolean;
  aiDrawerOpen: boolean;
  readerActive: boolean;
  isBookmarked: boolean;
  urlInputRef: React.RefObject<HTMLInputElement | null>;
  onOverlayChange: (open: boolean) => void;
  onToggleSidebar: () => void;
  onToggleChat: () => void;
  onToggleNetworkHub: () => void;
  onToggleAISummary: () => void;
  onToggleReader: () => void;
  onToggleBookmark: () => void;
  onAddReadingList: () => void;
  onOpenSettings: (section?: 'profiles' | 'passwords') => void;
  onOpenPasswords: () => void;
  onOpenHistory: () => void;
  onOpenFind: () => void;
  onOpenSearchTabs: () => void;
  splitActive: boolean;
  onOpenGhost: () => void;
  onOpenVaultSecurity: () => void;
  onOpenPrint: () => void;
  onOpenScreenshot: () => void;
  onSwitchProfile: (profileId: string) => void;
  onLockBrowser: () => void;
  onOpenIncursionInspector: (showRequests?: boolean) => void;
  onSearchDropdownHeightChange?: (height: number) => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTab,
  groupTabs,
  allTabs,
  groups,
  activeGroup,
  containers,
  activeContainer,
  profiles,
  researchFolders: _researchFolders,
  bookmarks,
  frequentSearches,
  sitePermissions,
  settings,
  privacyStats,
  downloads,
  sidebarOpen,
  chatOpen: _chatOpen,
  networkHubOpen: _networkHubOpen,
  aiDrawerOpen: _aiDrawerOpen,
  readerActive,
  isBookmarked,
  urlInputRef,
  onOverlayChange,
  onToggleSidebar,
  onToggleChat,
  onToggleNetworkHub,
  onToggleAISummary,
  onToggleReader,
  onToggleBookmark,
  onAddReadingList,
  onOpenSettings,
  onOpenPasswords,
  onOpenHistory,
  onOpenFind,
  onOpenSearchTabs,
  splitActive,
  onOpenGhost,
  onOpenVaultSecurity,
  onOpenPrint,
  onOpenScreenshot,
  onSwitchProfile,
  onLockBrowser,
  onOpenIncursionInspector,
  onSearchDropdownHeightChange
}) => {
  const [urlText, setUrlText] = useState('');
  const [isUrlFocused, setIsUrlFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [activePopover, setActivePopover] = useState<'groups' | 'containers' | 'privacy' | 'downloads' | 'translate' | 'tools' | 'favorite' | 'profile' | 'media' | 'addCustomShortcut' | null>(null);
  const [customScLabel, setCustomScLabel] = useState('');
  const [customScUrl, setCustomScUrl] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState<TabGroupColor>('blue');
  const [newContainerName, setNewContainerName] = useState('');
  const [newContainerColor, setNewContainerColor] = useState<TabGroupColor>('teal');
  const [newContainerShut, setNewContainerShut] = useState<number | null>(15);
  const [dragHoverContainerId, setDragHoverContainerId] = useState<string | null>(null);
  const [translateLang, setTranslateLang] = useState('es');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [draggingShortcut, setDraggingShortcut] = useState<ToolbarShortcutId | null>(null);
  const [removeZoneHover, setRemoveZoneHover] = useState(false);
  const [tabContextMenu, setTabContextMenu] = useState<{
    tab: TabInfo;
    x: number;
    y: number;
    showContainers?: boolean;
  } | null>(null);
  const [blockConfirmTab, setBlockConfirmTab] = useState<TabInfo | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const executeVoiceCommand = (rawTranscript: string) => {
    const cmd = rawTranscript.trim().toLowerCase();
    if (!cmd) return;
    if (cmd === 'new tab' || cmd.includes('open new tab')) {
      window.safariAPI.createTab();
    } else if (cmd === 'close tab') {
      if (activeTab) window.safariAPI.closeTab(activeTab.id);
    } else if (cmd === 'split screen' || cmd.includes('open split')) {
      window.safariAPI.openSplitView();
    } else if (cmd === 'close split' || cmd === 'exit split screen') {
      window.safariAPI.closeSplitView();
    } else if (cmd.includes('summarize page') || cmd === 'summarize') {
      onToggleAISummary();
    } else if (cmd.includes('hide distractions')) {
      if (activeTab) window.safariAPI.hideDistractingItems(activeTab.id);
    } else if (cmd === 'go back' || cmd === 'back') {
      if (activeTab) window.safariAPI.goBack(activeTab.id);
    } else if (cmd === 'go forward' || cmd === 'forward') {
      if (activeTab) window.safariAPI.goForward(activeTab.id);
    } else if (cmd.startsWith('open ')) {
      const target = rawTranscript.trim().slice(5).trim();
      if (target && activeTab) {
        window.safariAPI.navigateTab(activeTab.id, target);
      }
    }
  };

  const toggleVoiceNavigation = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { webkitSpeechRecognition?: new () => unknown; SpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition;

    if (!SpeechRec) {
      setVoiceTranscript('Speech recognition unavailable');
      setTimeout(() => setVoiceTranscript(''), 2500);
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = settings.preferredLanguage || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const text = last?.[0]?.transcript || '';
      setVoiceTranscript(text);
      if (last?.isFinal) {
        executeVoiceCommand(text);
        setTimeout(() => setVoiceTranscript(''), 1800);
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      setVoiceTranscript('Mic permission or speech error');
      setTimeout(() => setVoiceTranscript(''), 2200);
    };
    rec.onend = () => {
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setVoiceTranscript('Listening...');
    setIsListening(true);
    rec.start();
  };

  useEffect(() => {
    if (!tabContextMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('.tab-context-menu-card')) return;
      setTabContextMenu(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTabContextMenu(null);
    };
    const handleBlur = () => setTabContextMenu(null);
    window.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('blur', handleBlur);
    };
  }, [tabContextMenu]);

  useEffect(() => {
    if (!isUrlFocused && activeTab) {
      if (activeTab.isStartPage) {
        setUrlText('');
      } else {
        try {
          const parsed = new URL(activeTab.url);
          setUrlText(parsed.hostname.replace(/^www\./, ''));
        } catch {
          setUrlText(activeTab.url);
        }
      }
    }
  }, [activeTab?.url, activeTab?.isStartPage, isUrlFocused]);

  const showSuggestionsDropdown =
    isUrlFocused &&
    settings.searchSuggestionsEnabled &&
    (urlText.trim().length > 0 ? suggestions.length > 0 : frequentSearches.length > 0);

  const suggestionsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    onOverlayChange(
      activePopover !== null ||
        draggingShortcut !== null ||
        tabContextMenu !== null ||
        blockConfirmTab !== null
    );
  }, [activePopover, draggingShortcut, tabContextMenu, blockConfirmTab, onOverlayChange]);

  useEffect(() => {
    if (!onSearchDropdownHeightChange) return;
    if (!showSuggestionsDropdown) {
      onSearchDropdownHeightChange(0);
      return;
    }
    const raf = requestAnimationFrame(() => {
      const el = suggestionsRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        onSearchDropdownHeightChange(Math.ceil(rect.height + 14));
      } else {
        onSearchDropdownHeightChange(220);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [showSuggestionsDropdown, suggestions.length, frequentSearches.length, onSearchDropdownHeightChange]);

  useEffect(() => {
    if (!isUrlFocused || !settings.searchSuggestionsEnabled || !urlText.trim()) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      window.safariAPI.getSearchSuggestions(urlText.trim()).then(setSuggestions).catch(() => {});
    }, 120);
    return () => clearTimeout(timer);
  }, [urlText, isUrlFocused, settings.searchSuggestionsEnabled]);

  // Close open menu/popover wherever clicked outside or on Escape/window blur
  const shortcutActionRef = useRef<(actionId: string) => void>(() => {});
  shortcutActionRef.current = (actionId: string) => {
    switch (actionId) {
      case 'readAloud':
        handleToggleReadAloud();
        break;
      case 'reader':
        if (activeTab && !activeTab.isStartPage) onToggleReader();
        break;
      case 'print':
        onOpenPrint();
        break;
      case 'save':
        if (activeTab && !activeTab.isStartPage) window.safariAPI.savePageAs(activeTab.id);
        break;
      case 'screenshot':
        onOpenScreenshot();
        break;
      case 'translate':
        if (activeTab && !activeTab.isStartPage) setActivePopover('translate');
        break;
      case 'history':
        onOpenHistory();
        break;
      case 'performance':
        cyclePerformanceMode();
        break;
      case 'voice':
        toggleVoiceNavigation();
        break;
      case 'aiSummary':
        onToggleAISummary();
        break;
      case 'searchTabs':
        onOpenSearchTabs();
        break;
      case 'splitView':
        if (splitActive) window.safariAPI.closeSplitView();
        else window.safariAPI.openSplitView();
        break;
      case 'zapper':
        if (activeTab && !activeTab.isStartPage) window.safariAPI.hideDistractingItems(activeTab.id);
        break;
      case 'ghost':
        onOpenGhost();
        break;
      case 'networkHub':
        onToggleNetworkHub();
        break;
      case 'chat':
        onToggleChat();
        break;
    }
  };

  useEffect(() => {
    return window.safariAPI.onShortcutsRunAction((actionId) => {
      shortcutActionRef.current(actionId);
    });
  }, []);

  useEffect(() => {
    if (!activePopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setActivePopover(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePopover(null);
    };
    const handleBlur = () => setActivePopover(null);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('blur', handleBlur);
    };
  }, [activePopover]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
    };
  }, []);

  const handleToggleReadAloud = async () => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    let textToRead = '.BROWSER Home Page.';
    if (activeTab && !activeTab.isStartPage) {
      const article = await window.safariAPI.extractReaderArticle(activeTab.id);
      textToRead = article?.textContent || activeTab.title || 'No readable text found.';
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToRead.slice(0, 8000));
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const cyclePerformanceMode = () => {
    const order: PerformanceMode[] = ['eco', 'balanced', 'performance'];
    const idx = order.indexOf(settings.performanceMode ?? 'balanced');
    const next = order[(idx + 1) % order.length];
    window.safariAPI.updateSettings({ performanceMode: next });
  };

  const handleUrlFocus = () => {
    setIsUrlFocused(true);
    if (activeTab && !activeTab.isStartPage) {
      setUrlText(activeTab.url);
    }
    setTimeout(() => urlInputRef.current?.select(), 0);
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    window.safariAPI.navigateTab(activeTab.id, urlText || 'safari://start');
    urlInputRef.current?.blur();
  };

  const shortcutOrder: ToolbarShortcutId[] =
    settings.toolbarShortcutOrder && settings.toolbarShortcutOrder.length > 0
      ? settings.toolbarShortcutOrder
      : [];

  const handleShortcutRemove = (id: ToolbarShortcutId) => {
    const next = shortcutOrder.filter((s) => s !== id);
    window.safariAPI.updateSettings({ toolbarShortcutOrder: next });
  };

  const isCompact = settings.tabBarStyle === 'compact';
  const activeDownloadsList = downloads.filter((d) => d.state === 'progressing');
  const activeDownloads = activeDownloadsList.length;
  const dlTotalBytes = activeDownloadsList.reduce((acc, d) => acc + (d.totalBytes || 0), 0);
  const dlReceivedBytes = activeDownloadsList.reduce((acc, d) => acc + (d.receivedBytes || 0), 0);
  const dlProgress =
    activeDownloads === 0 ? 0 : dlTotalBytes > 0 ? Math.min(1, dlReceivedBytes / dlTotalBytes) : 0.35;
  const dlRadius = 11;
  const dlCircumference = 2 * Math.PI * dlRadius;

  return (
    <header className="chrome-header">
      <div className={`toolbar-row ${isCompact ? 'compact-row' : ''}`}>
        {/* Left Navigation Cluster (Sidebar, Groups, Containers, Back/Forward) */}
        <div className="toolbar-left no-drag">
          <div className="nav-cluster">
            <button
              type="button"
              className={`icon-btn ${sidebarOpen ? 'active' : ''}`}
              onClick={onToggleSidebar}
              title="Show Sidebar (Ctrl+B)"
            >
              <PanelLeft size={16} />
            </button>

            <button
              type="button"
              className="group-pill"
              onClick={() => setActivePopover(activePopover === 'groups' ? null : 'groups')}
              title="Tab Groups & Profiles"
            >
              <span
                className="group-dot"
                style={{
                  background: activeGroup?.isPrivate
                    ? '#bf5af2'
                    : GROUP_COLORS[activeGroup?.color ?? 'blue']
                }}
              />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeGroup?.name ?? 'Personal'}
              </span>
              <ChevronDown size={12} style={{ opacity: 0.75, flexShrink: 0 }} />
            </button>

            <button
              type="button"
              className="group-pill"
              onClick={() => setActivePopover(activePopover === 'containers' ? null : 'containers')}
              onDragOver={(e) => {
                e.preventDefault();
                if (activePopover !== 'containers') setActivePopover('containers');
              }}
              title="Separate Containers & Auto-Shut (Drop a tab here to move)"
            >
              <Box size={13} color={GROUP_COLORS[activeContainer?.color ?? 'blue']} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeContainer?.name ?? 'Main'}
              </span>
              {activeContainer?.autoShutMinutes ? (
                <span style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 700 }}>
                  {activeContainer.autoShutMinutes}m
                </span>
              ) : null}
            </button>
          </div>

          {/* Back / Forward */}
          <div className="nav-cluster">
            <button
              type="button"
              className="icon-btn"
              disabled={!activeTab?.canGoBack}
              onClick={() => activeTab && window.safariAPI.goBack(activeTab.id)}
              title="Back"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={!activeTab?.canGoForward}
              onClick={() => activeTab && window.safariAPI.goForward(activeTab.id)}
              title="Forward"
            >
              <ChevronRight size={17} />
            </button>
            <button
              type="button"
              className={`icon-btn ${activeTab?.isStartPage ? 'active' : ''}`}
              disabled={!activeTab}
              onClick={() => {
                if (!activeTab) return;
                if (activeTab.isPinned) {
                  window.safariAPI.createTab({
                    url: 'safari://start',
                    groupId: activeTab.groupId,
                    containerId: activeTab.containerId,
                    activate: true
                  });
                  return;
                }
                window.safariAPI.navigateTab(activeTab.id, 'safari://start');
              }}
              title={activeTab?.isPinned ? 'Open Home in New Tab (Keep Pinned Tab)' : 'Home'}
            >
              <Home size={15} />
            </button>
          </div>
        </div>

        {/* Smart Address Bar */}
        <div
          className="url-bar-wrap no-drag"
          style={isCompact ? { maxWidth: 360, flex: '0 1 360px', margin: '0 4px' } : undefined}
        >
          <form className={`url-bar ${isUrlFocused ? 'focused' : ''}`} onSubmit={handleUrlSubmit}>
            <button
              type="button"
              className={`shield-btn ${activeTab && activeTab.trackersBlocked > 0 ? 'protected' : ''}`}
              onClick={() => setActivePopover(activePopover === 'privacy' ? null : 'privacy')}
              title="Privacy Report & Security"
            >
              {activeTab?.isPrivate ? (
                <Lock size={13} />
              ) : (
                <ShieldCheck size={14} />
              )}
              {activeTab && activeTab.trackersBlocked > 0 && (
                <span>{activeTab.trackersBlocked}</span>
              )}
            </button>

            {activeTab?.incursionState && activeTab.incursionState.requests.length > 0 && (
              <button
                type="button"
                className="icon-btn"
                style={{
                  width: 24,
                  height: 24,
                  color: activeTab.incursionState.level === 'critical' ? '#ff453a' : '#ff9f0a'
                }}
                onClick={() => onOpenIncursionInspector(true)}
                title="Incursion Alert â€” Review intercepted requests"
              >
                <ShieldAlert size={14} />
              </button>
            )}

            <input
              ref={urlInputRef}
              type="text"
              className="url-input"
              value={urlText}
              placeholder="Search or enter website name"
              onFocus={handleUrlFocus}
              onBlur={() => setIsUrlFocused(false)}
              onChange={(e) => setUrlText(e.target.value)}
            />

            {activeTab?.readerAvailable && !activeTab.isStartPage && (
              <button
                type="button"
                className={`icon-btn ${readerActive ? 'active' : ''}`}
                style={{ width: 24, height: 24 }}
                onClick={onToggleReader}
                title="Show Reader (Ctrl+Shift+R)"
              >
                <BookOpen size={13} />
              </button>
            )}

            {activeTab && !activeTab.isStartPage && (
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() =>
                  activeTab.isLoading
                    ? window.safariAPI.stopTab(activeTab.id)
                    : window.safariAPI.reloadTab(activeTab.id)
                }
                title={activeTab.isLoading ? 'Stop Loading' : 'Reload Page (Ctrl+R)'}
              >
                {activeTab.isLoading ? <X size={13} /> : <RotateCw size={13} />}
              </button>
            )}
          </form>
          {activeTab?.isLoading && <div className="loading-bar" />}

          {showSuggestionsDropdown && (
            <div
              ref={suggestionsRef}
              className="popover-card"
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: 0,
                right: 0,
                maxWidth: '100%',
                padding: 8,
                zIndex: 75
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-secondary)', padding: '2px 8px 6px' }}>
                {urlText.trim() ? 'SUGGESTED SEARCHES' : 'FREQUENTLY SEARCHED'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {(urlText.trim() ? suggestions : frequentSearches.slice(0, 6).map((f) => f.query)).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="sidebar-item"
                    style={{ padding: '6px 8px', gap: 8 }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (activeTab) {
                        window.safariAPI.navigateTab(activeTab.id, item);
                        urlInputRef.current?.blur();
                      }
                    }}
                  >
                    {urlText.trim() ? <Search size={13} style={{ opacity: 0.7 }} /> : <Clock size={13} style={{ opacity: 0.7 }} />}
                    <span style={{ fontSize: 12.5 }}>{item}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Inline Tabs when Compact Mode is enabled */}
        {isCompact && (
          <TabBar
            tabs={groupTabs}
            activeTabId={activeTab?.id ?? ''}
            compact
            onActivate={(id) => window.safariAPI.activateTab(id)}
            onClose={(id) => window.safariAPI.closeTab(id)}
            onTogglePin={(id) => window.safariAPI.togglePinTab(id)}
            onToggleMute={(id) => window.safariAPI.toggleMuteTab(id)}
            onNewTab={() => window.safariAPI.createTab()}
            onContextMenuTab={(tab, x, y) => {
              setActivePopover(null);
              setTabContextMenu({ tab, x, y, showContainers: false });
            }}
          />
        )}

        {/* Right Action Cluster */}
        <div className="nav-cluster toolbar-right no-drag">
          {activeTab && (
            <button
              type="button"
              className={`icon-btn ${isBookmarked || activePopover === 'favorite' ? 'active' : ''}`}
              onClick={() => setActivePopover(activePopover === 'favorite' ? null : 'favorite')}
              data-tip="Favorites, Reading List & Pin Tab"
            >
              <Star size={15} fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          )}

          <button
            type="button"
            className={`icon-btn ${activePopover === 'downloads' ? 'active' : ''}`}
            onClick={() => setActivePopover(activePopover === 'downloads' ? null : 'downloads')}
            data-tip={activeDownloads > 0 ? `Downloads (${Math.round(dlProgress * 100)}%)` : 'Downloads'}
          >
            {activeDownloads > 0 && (
              <svg className="dl-ring-svg" viewBox="0 0 28 28">
                <circle
                  cx="14"
                  cy="14"
                  r={dlRadius}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="14"
                  cy="14"
                  r={dlRadius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={dlCircumference}
                  strokeDashoffset={dlCircumference * (1 - dlProgress)}
                />
              </svg>
            )}
            <Download size={15} />
          </button>

          {/* Direct Main-Tab Shortcuts (Built-in + Custom URLs, accessible without opening pill) */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {(settings.pinnedMainShortcuts ?? ['ghost', 'screenshot', 'performance', 'translate']).slice(0, 10).map((id) => {
              const meta: Record<BuiltinShortcutId, { label: string; icon: React.ReactNode; run: () => void; active?: boolean }> = {
                ghost: { label: 'Ghost', icon: <Ghost size={12} />, run: onOpenGhost },
                screenshot: { label: 'Capture', icon: <Camera size={12} />, run: onOpenScreenshot },
                performance: {
                  label: (settings.performanceMode ?? 'balanced') === 'performance' ? 'Perf ON' : 'Perf',
                  icon: <Sparkles size={12} />,
                  active: settings.performanceMode === 'performance',
                  run: cyclePerformanceMode
                },
                translate: {
                  label: 'Translate',
                  icon: <Languages size={12} />,
                  run: () => activeTab && !activeTab.isStartPage && setActivePopover('translate')
                },
                readAloud: {
                  label: isSpeaking ? 'Stop' : 'Read',
                  icon: isSpeaking ? <VolumeX size={12} /> : <Volume2 size={12} />,
                  active: isSpeaking,
                  run: handleToggleReadAloud
                },
                reader: {
                  label: 'Reader',
                  icon: <BookOpen size={12} />,
                  active: readerActive,
                  run: () => activeTab && !activeTab.isStartPage && onToggleReader()
                },
                print: { label: 'Print', icon: <Printer size={12} />, run: onOpenPrint },
                save: {
                  label: 'Save',
                  icon: <FileDown size={12} />,
                  run: () => activeTab && !activeTab.isStartPage && window.safariAPI.savePageAs(activeTab.id)
                },
                history: { label: 'History', icon: <Clock size={12} />, run: onOpenHistory },
                voice: { label: 'Voice', icon: <Radio size={12} />, active: isListening, run: toggleVoiceNavigation },
                aiSummary: { label: 'AI', icon: <Sparkles size={12} />, active: _aiDrawerOpen, run: onToggleAISummary },
                searchTabs: { label: 'Tabs', icon: <Search size={12} />, run: onOpenSearchTabs },
                splitView: {
                  label: 'Split',
                  icon: <Columns2 size={12} />,
                  active: splitActive,
                  run: () => (splitActive ? window.safariAPI.closeSplitView() : window.safariAPI.openSplitView())
                },
                zapper: {
                  label: 'Hide Ads',
                  icon: <EyeOff size={12} />,
                  active: Boolean(activeTab?.zapperActive),
                  run: () => activeTab && !activeTab.isStartPage && window.safariAPI.hideDistractingItems(activeTab.id)
                },
                networkHub: { label: 'Mesh', icon: <Radio size={12} />, active: _networkHubOpen, run: onToggleNetworkHub },
                chat: { label: 'Chat', icon: <Lock size={12} />, active: _chatOpen, run: onToggleChat }
              };
              const item = meta[id];
              if (!item) return null;
              return (
                <button
                  key={id}
                  type="button"
                  className={`group-pill ${item.active ? 'active' : ''}`}
                  onClick={item.run}
                  title={item.label}
                  style={{ padding: '0 7px', gap: 4, fontSize: 11 }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}

            {(settings.customShortcuts ?? []).slice(0, 10).map((cs) => (
              <div
                key={cs.id}
                className="group-pill"
                style={{ padding: '0 7px', gap: 4, maxWidth: 110 }}
                title={cs.url}
              >
                <button
                  type="button"
                  onClick={() => activeTab && window.safariAPI.navigateTab(activeTab.id, cs.url)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    padding: 0
                  }}
                >
                  {cs.label}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = (settings.customShortcuts ?? []).filter((x) => x.id !== cs.id);
                    window.safariAPI.updateSettings({ customShortcuts: next });
                  }}
                  title="Remove shortcut"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: 11,
                    lineHeight: 1,
                    padding: 0
                  }}
                >
                  &times;
                </button>
              </div>
            ))}
            <button
              type="button"
              className={`icon-btn ${activePopover === 'addCustomShortcut' ? 'active' : ''}`}
              onClick={() =>
                setActivePopover(activePopover === 'addCustomShortcut' ? null : 'addCustomShortcut')
              }
              data-tip="Add / Pin Main-Tab Shortcuts"
              style={{ width: 24, height: 24, fontSize: 14, fontWeight: 700 }}
            >
              +
            </button>
          </div>

          {/* Interactive Shortcut Pill (expands as transparent glass overlay on top of live page) */}
          <button
            type="button"
            className="group-pill"
            onClick={() => {
              setActivePopover(null);
              window.safariAPI.toggleShortcutsOverlay();
            }}
            title="Shortcuts (4x4 Matrix)"
            style={{ padding: '0 9px', gap: 5 }}
          >
            <LayoutGrid size={13} color="var(--accent)" />
            <span style={{ fontSize: 11.5 }}>Shortcuts</span>
          </button>

          {voiceTranscript && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 999,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                maxWidth: 150,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
              title={voiceTranscript}
            >
              {voiceTranscript}
            </span>
          )}

          <button
            type="button"
            className={`icon-btn ${settings.mediaEngine?.enabled || activePopover === 'media' ? 'active' : ''}`}
            onClick={() => setActivePopover(activePopover === 'media' ? null : 'media')}
            data-tip="Media Engine & Notifications"
            style={settings.mediaEngine?.enabled ? { color: '#bf5af2' } : undefined}
          >
            <Sparkles size={15} />
          </button>

          <button
            type="button"
            className={`icon-btn ${activePopover === 'tools' || activeTab?.zapperActive || (activeTab?.hiddenElementsCount ?? 0) > 0 ? 'active' : ''}`}
            onClick={() => setActivePopover(activePopover === 'tools' ? null : 'tools')}
            data-tip="More Tools & Page Controls"
          >
            <MoreVertical size={15} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => onOpenSettings()}
            data-tip=".BROWSER Settings"
          >
            <Settings size={15} />
          </button>

          {/* Top-Right Profile (User) Button */}
          <button
            type="button"
            className={`group-pill ${activePopover === 'profile' ? 'active' : ''}`}
            onClick={() => setActivePopover(activePopover === 'profile' ? null : 'profile')}
            title="User Profile"
            style={{ marginLeft: 2, padding: '0 8px' }}
          >
            <User size={13} color="var(--accent)" />
            <span style={{ fontSize: 11.5 }}>
              {profiles.find((p) => p.id === settings.activeProfileId)?.name ?? 'Personal'}
            </span>
          </button>

          {/* Right-aligned Circle Window Controls (Blue Min, Green Max, Red Close) */}
          <div className="window-controls">
            <button
              type="button"
              className="win-circle min"
              onClick={() => window.safariAPI.minimizeWindow()}
              title="Minimize"
            >
              <Minus size={9} strokeWidth={3} />
            </button>
            <button
              type="button"
              className="win-circle max"
              onClick={() => window.safariAPI.maximizeWindow()}
              title="Maximize / Restore"
            >
              <Square size={8} strokeWidth={3} />
            </button>
            <button
              type="button"
              className="win-circle close"
              onClick={() => window.safariAPI.closeWindow()}
              title="Close Window"
            >
              <X size={9} strokeWidth={3} />
            </button>
          </div>
        </div>
      </div>

      {/* Separate Tab Strip Mode */}
      {!isCompact && (
        <TabBar
          tabs={groupTabs}
          activeTabId={activeTab?.id ?? ''}
          onActivate={(id) => window.safariAPI.activateTab(id)}
          onClose={(id) => window.safariAPI.closeTab(id)}
          onTogglePin={(id) => window.safariAPI.togglePinTab(id)}
          onToggleMute={(id) => window.safariAPI.toggleMuteTab(id)}
          onNewTab={() => window.safariAPI.createTab()}
          onContextMenuTab={(tab, x, y) => {
            setActivePopover(null);
            setTabContextMenu({ tab, x, y, showContainers: false });
          }}
        />
      )}

      {/* Safari Favorites Bar */}
      {settings.showFavoritesBar && bookmarks.length > 0 && (
        <div className="favorites-bar no-drag">
          {bookmarks.slice(0, 10).map((bm) => (
            <button
              key={bm.id}
              type="button"
              className="fav-bar-item"
              onClick={() => activeTab && window.safariAPI.navigateTab(activeTab.id, bm.url)}
              title={bm.url}
            >
              <Star size={11} style={{ opacity: 0.6 }} />
              <span>{bm.title}</span>
            </button>
          ))}
        </div>
      )}

      {/* Popovers */}
      {activePopover && (
        <>
          <div className="popover-backdrop" onClick={() => setActivePopover(null)} />

          {activePopover === 'favorite' && (
            <div ref={popoverRef} className="popover-card" style={{ top: 52, right: 200, minWidth: 270 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                FAVORITES &amp; TAB ACTIONS
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {activeTab && !activeTab.isStartPage && (
                  <>
                    <button
                      type="button"
                      className="sidebar-item"
                      onClick={() => {
                        onToggleBookmark();
                        setActivePopover(null);
                      }}
                    >
                      <Star size={14} fill={isBookmarked ? 'currentColor' : 'none'} />
                      <span>{isBookmarked ? 'Remove from Favorites' : 'Add to Favorites'}</span>
                    </button>
                    <button
                      type="button"
                      className="sidebar-item"
                      onClick={() => {
                        onAddReadingList();
                        setActivePopover(null);
                      }}
                    >
                      <BookMarked size={14} />
                      <span>Add to Reading List</span>
                    </button>
                  </>
                )}
                {activeTab && (
                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      window.safariAPI.togglePinTab(activeTab.id);
                      setActivePopover(null);
                    }}
                  >
                    <Pin size={14} />
                    <span>{activeTab.isPinned ? 'Unpin Current Tab' : 'Pin Current Tab'}</span>
                  </button>
                )}
                {bookmarks.length > 0 && (
                  <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 4, paddingTop: 6, maxHeight: 190, overflowY: 'auto' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      SAVED FAVORITES
                    </div>
                    {bookmarks.slice(0, 8).map((bm) => (
                      <button
                        key={bm.id}
                        type="button"
                        className="sidebar-item"
                        style={{ padding: '5px 8px' }}
                        onClick={() => {
                          if (activeTab) window.safariAPI.navigateTab(activeTab.id, bm.url);
                          setActivePopover(null);
                        }}
                      >
                        <Star size={12} style={{ opacity: 0.65, flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12 }}>
                          {bm.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activePopover === 'profile' && (() => {
            const currentProfile = profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0];
            return (
              <div ref={popoverRef} className="popover-card" style={{ top: 52, right: 64, minWidth: 280 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)', marginBottom: 8 }}>
                  <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--accent-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <User size={17} color="var(--accent)" />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{currentProfile?.name ?? 'Personal'}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {currentProfile?.account ? currentProfile.account.email : 'Local Profile'}
                    </div>
                  </div>
                </div>

                {/* Quick Details: Passwords, Addresses, Cards, History */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                    onClick={() => {
                      setActivePopover(null);
                      onOpenPasswords();
                    }}
                  >
                    <KeyRound size={13} /> Passwords
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                    onClick={() => {
                      setActivePopover(null);
                      onOpenSettings('passwords');
                    }}
                  >
                    <MapPin size={13} /> Addresses
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                    onClick={() => {
                      setActivePopover(null);
                      onOpenSettings('passwords');
                    }}
                  >
                    <CreditCard size={13} /> Cards
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                    onClick={() => {
                      setActivePopover(null);
                      onOpenHistory();
                    }}
                  >
                    <Clock size={13} /> History
                  </button>
                </div>

                {/* Lock Browser Now (when enabled for current profile) */}
                {currentProfile?.lockEnabled && (
                  <button
                    type="button"
                    className="sidebar-item"
                    style={{ marginBottom: 4, color: 'var(--accent)' }}
                    onClick={() => {
                      setActivePopover(null);
                      onLockBrowser();
                    }}
                  >
                    <Lock size={14} />
                    <span>Lock Browser Now</span>
                  </button>
                )}

                {/* View as Guest */}
                <button
                  type="button"
                  className="sidebar-item"
                  style={{ marginBottom: 6 }}
                  onClick={() => {
                    onSwitchProfile('profile-guest');
                    setActivePopover(null);
                  }}
                >
                  <UserCheck size={14} />
                  <span>View as Guest</span>
                </button>

                {/* Switch User */}
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    SWITCH USER
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {profiles.map((p) => {
                      const isBlocked = Boolean(p.lockoutUntil && p.lockoutUntil > Date.now());
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={isBlocked}
                          className="sidebar-item"
                          style={{
                            padding: '5px 8px',
                            background: p.id === settings.activeProfileId ? 'var(--accent-soft)' : 'transparent',
                            justifyContent: 'space-between',
                            opacity: isBlocked ? 0.5 : 1,
                            cursor: isBlocked ? 'not-allowed' : 'pointer'
                          }}
                          onClick={() => {
                            if (isBlocked) return;
                            onSwitchProfile(p.id);
                            setActivePopover(null);
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <User size={13} />
                            <span style={{ fontSize: 12.5 }}>{p.name}</span>
                          </span>
                          {isBlocked ? (
                            <span style={{ fontSize: 10, color: '#ff453a', fontWeight: 600 }}>Blocked</span>
                          ) : (
                            p.lockEnabled && <Lock size={11} style={{ opacity: 0.7 }} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ width: '100%', marginTop: 8, fontSize: 12 }}
                    onClick={() => {
                      setActivePopover(null);
                      onOpenSettings('profiles');
                    }}
                  >
                    Manage Profiles &amp; Accounts
                  </button>
                </div>
              </div>
            );
          })()}

          {activePopover === 'tools' && (() => {
            let origin = '';
            try {
              if (activeTab && !activeTab.isStartPage) origin = new URL(activeTab.url).origin;
            } catch {
              origin = '';
            }
            const siteReduced = origin ? Boolean(sitePermissions[origin]?.disableTrackerBlocking) : !settings.trackerBlocking;
            const currentZoom = Math.round((activeTab?.zoomFactor ?? 1) * 100);

            return (
              <div ref={popoverRef} className="popover-card" style={{ top: 52, right: 64, minWidth: 300, maxHeight: '78vh', overflowY: 'auto' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  PAGE TOOLS & CONTROLS
                </div>

                {/* Page Zoom */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 8, background: 'var(--bg-hover)', marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 500 }}>Page Zoom</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 24, height: 24 }}
                      disabled={!activeTab || activeTab.isStartPage}
                      onClick={() => activeTab && window.safariAPI.setPageZoom(activeTab.id, (activeTab.zoomFactor ?? 1) - 0.1)}
                      title="Zoom Out"
                    >
                      <ZoomOut size={13} />
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ fontSize: 11.5, padding: '2px 8px' }}
                      disabled={!activeTab || activeTab.isStartPage}
                      onClick={() => activeTab && window.safariAPI.setPageZoom(activeTab.id, 1)}
                      title="Reset Zoom"
                    >
                      {currentZoom}%
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 24, height: 24 }}
                      disabled={!activeTab || activeTab.isStartPage}
                      onClick={() => activeTab && window.safariAPI.setPageZoom(activeTab.id, (activeTab.zoomFactor ?? 1) + 0.1)}
                      title="Zoom In"
                    >
                      <ZoomIn size={13} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => {
                      onToggleBookmark();
                      setActivePopover(null);
                    }}
                  >
                    <Star size={14} fill={isBookmarked ? 'currentColor' : 'none'} />
                    <span>{isBookmarked ? 'Remove from Favorites' : 'Add to Favorites'}</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => {
                      onAddReadingList();
                      setActivePopover(null);
                    }}
                  >
                    <BookMarked size={14} />
                    <span>Add to Reading List</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => {
                      onOpenFind();
                      setActivePopover(null);
                    }}
                  >
                    <Search size={14} />
                    <span>Find in Page (Ctrl+F)</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => {
                      onToggleReader();
                      setActivePopover(null);
                    }}
                  >
                    <BookOpen size={14} />
                    <span>Reading Mode (Ctrl+Shift+R)</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      handleToggleReadAloud();
                      setActivePopover(null);
                    }}
                  >
                    {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    <span>{isSpeaking ? 'Stop Read Aloud' : 'Read Aloud Page Contents'}</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => {
                      if (activeTab) window.safariAPI.toggleMobileView(activeTab.id);
                      setActivePopover(null);
                    }}
                  >
                    <Smartphone size={14} />
                    <span>{activeTab?.isMobileView ? 'Request Desktop Website' : 'Request Mobile Website'}</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => {
                      if (activeTab) window.safariAPI.hideDistractingItems(activeTab.id);
                      setActivePopover(null);
                    }}
                  >
                    <EyeOff size={14} />
                    <span>{activeTab?.zapperActive ? 'Stop Hiding Distractions' : 'Hide Distractions'}</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      setActivePopover(null);
                      onToggleNetworkHub();
                    }}
                  >
                    <Radio size={14} />
                    <span>LAN/Wi-Fi Community Pool &amp; B2B Mesh</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      setActivePopover(null);
                      onOpenVaultSecurity();
                    }}
                  >
                    <ShieldCheck size={14} />
                    <span>KATTABOMMAN Security Engine (.rtxvault)</span>
                  </button>

                  {activeTab && !activeTab.isStartPage && (activeTab.hiddenElementsCount ?? 0) > 0 && (
                    <button
                      type="button"
                      className="sidebar-item"
                      style={{
                        color: 'var(--accent)',
                        fontWeight: 700,
                        background: 'rgba(0, 122, 255, 0.12)'
                      }}
                      onClick={() => {
                        window.safariAPI.restoreHiddenElements(activeTab.id);
                        setActivePopover(null);
                      }}
                    >
                      <RotateCw size={14} />
                      <span>Show Hidden Items ({activeTab.hiddenElementsCount})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      if (origin) {
                        window.safariAPI.setSitePermission(origin, { disableTrackerBlocking: !siteReduced });
                      } else {
                        window.safariAPI.updateSettings({ trackerBlocking: !settings.trackerBlocking });
                      }
                      setActivePopover(null);
                    }}
                  >
                    <ShieldAlert size={14} color={siteReduced ? 'var(--danger)' : 'var(--shield-green)'} />
                    <span>Reduce Privacy Protection: {siteReduced ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      window.safariAPI.updateSettings({ disableWebsiteAnimations: !settings.disableWebsiteAnimations });
                    }}
                  >
                    <Sparkles size={14} />
                    <span>Website Animations: {settings.disableWebsiteAnimations ? 'OFF' : 'ON'}</span>
                  </button>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', margin: '4px 0' }} />

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      onOpenPrint();
                      setActivePopover(null);
                    }}
                  >
                    <Printer size={14} />
                    <span>Print Tool (Ctrl+P)</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => {
                      if (activeTab) window.safariAPI.savePageAs(activeTab.id);
                      setActivePopover(null);
                    }}
                  >
                    <FileDown size={14} />
                    <span>Save Page As (HTML)</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      onOpenScreenshot();
                      setActivePopover(null);
                    }}
                  >
                    <Camera size={14} />
                    <span>Screenshot Tool (Area / Full Page)</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    disabled={!activeTab || activeTab.isStartPage}
                    onClick={() => setActivePopover('translate')}
                  >
                    <Languages size={14} />
                    <span>Translate Page</span>
                  </button>

                  <button
                    type="button"
                    className="sidebar-item"
                    onClick={() => {
                      onOpenHistory();
                      setActivePopover(null);
                    }}
                  >
                    <Clock size={14} />
                    <span>History (Ctrl+H)</span>
                  </button>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 4, paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, padding: '4px 6px' }}>
                      <span>Show Toolbar Shortcut Symbols</span>
                      <input
                        type="checkbox"
                        checked={settings.showToolbarShortcuts}
                        onChange={(e) => window.safariAPI.updateSettings({ showToolbarShortcuts: e.target.checked })}
                      />
                    </label>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ fontSize: 11.5 }}
                      onClick={() =>
                        window.safariAPI.updateSettings({
                          showToolbarShortcuts: true,
                          toolbarShortcutOrder: ['readAloud', 'reader', 'print', 'save', 'screenshot', 'translate', 'history', 'performance']
                        })
                      }
                    >
                      Restore All Default Shortcuts
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {activePopover === 'translate' && (
            <div ref={popoverRef} className="popover-card" style={{ top: 52, right: 160, minWidth: 260 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                <Languages size={14} />
                <span>TRANSLATE CURRENT PAGE</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <select
                  value={translateLang}
                  onChange={(e) => setTranslateLang(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    fontSize: 12.5
                  }}
                >
                  <option value="en">English</option>
                  <option value="es">Spanish</option>
                  <option value="fr">French</option>
                  <option value="de">German</option>
                  <option value="hi">Hindi</option>
                  <option value="ta">Tamil</option>
                  <option value="ja">Japanese</option>
                  <option value="zh-CN">Chinese</option>
                  <option value="ar">Arabic</option>
                </select>
                <button
                  type="button"
                  className="pill-btn primary"
                  disabled={!activeTab || activeTab.isStartPage}
                  onClick={() => {
                    if (activeTab && !activeTab.isStartPage) {
                      const target = `https://translate.google.com/translate?sl=auto&tl=${translateLang}&u=${encodeURIComponent(activeTab.url)}`;
                      window.safariAPI.navigateTab(activeTab.id, target);
                    }
                    setActivePopover(null);
                  }}
                >
                  Translate
                </button>
              </div>
            </div>
          )}

          {activePopover === 'containers' && (
            <div ref={popoverRef} className="popover-card" style={{ top: 52, left: 165, minWidth: 320 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                SEPARATE CONTAINERS & AUTO-SHUT
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                {containers.map((c) => {
                  const tabCount = allTabs.filter((t) => t.containerId === c.id).length;
                  const isCurrent = c.id === activeContainer?.id;
                  return (
                    <div
                      key={c.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragHoverContainerId(c.id);
                      }}
                      onDragLeave={() => setDragHoverContainerId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragHoverContainerId(null);
                        const tabId = e.dataTransfer.getData('text/tab-id');
                        if (tabId) {
                          window.safariAPI.moveTabToContainer(tabId, c.id);
                          setActivePopover(null);
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        padding: '7px 8px',
                        borderRadius: 8,
                        border: dragHoverContainerId === c.id ? '2px dashed var(--accent)' : '1px solid transparent',
                        background: isCurrent ? 'var(--accent-soft)' : 'var(--bg-hover)'
                      }}
                    >
                      <button
                        type="button"
                        style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, textAlign: 'left', minWidth: 0 }}
                        onClick={() => {
                          window.safariAPI.activateContainer(c.id);
                          setActivePopover(null);
                        }}
                      >
                        <span className="group-dot" style={{ background: GROUP_COLORS[c.color] }} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.name} ({tabCount})
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Timer size={10} />
                            {c.autoShutMinutes ? `Auto-shut after ${c.autoShutMinutes}m idle` : 'Keep tabs open'}
                          </div>
                        </div>
                      </button>

                      <select
                        value={c.autoShutMinutes ?? 'never'}
                        onChange={(e) => {
                          const val = e.target.value === 'never' ? null : Number(e.target.value);
                          window.safariAPI.setContainerAutoShut(c.id, val);
                        }}
                        style={{
                          fontSize: 11,
                          padding: '3px 5px',
                          borderRadius: 6,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-surface)',
                          color: 'var(--text-primary)'
                        }}
                        title="Auto-Shut Time Limit"
                      >
                        <option value="never">Keep Open</option>
                        <option value="1">1 min</option>
                        <option value="5">5 min</option>
                        <option value="15">15 min</option>
                        <option value="30">30 min</option>
                        <option value="60">60 min</option>
                      </select>

                      {tabCount > 0 && (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          onClick={() => window.safariAPI.shutContainerNow(c.id)}
                          title="Shut All Tabs in Container Now"
                        >
                          <Power size={12} />
                        </button>
                      )}

                      {c.id !== 'container-main' && (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          onClick={() => window.safariAPI.deleteContainer(c.id)}
                          title="Delete Container"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                <input
                  type="text"
                  placeholder="New container (e.g. Banking, Temp)..."
                  value={newContainerName}
                  onChange={(e) => setNewContainerName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12.5,
                    marginBottom: 8
                  }}
                />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {(Object.keys(GROUP_COLORS) as TabGroupColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewContainerColor(c)}
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: '50%',
                          background: GROUP_COLORS[c],
                          outline: newContainerColor === c ? '2px solid var(--text-primary)' : 'none',
                          outlineOffset: 2
                        }}
                      />
                    ))}
                  </div>
                  <select
                    value={newContainerShut ?? 'never'}
                    onChange={(e) => setNewContainerShut(e.target.value === 'never' ? null : Number(e.target.value))}
                    style={{
                      fontSize: 11.5,
                      padding: '4px 6px',
                      borderRadius: 6,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-surface)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    <option value="never">Keep Open</option>
                    <option value="1">Auto-Shut: 1m</option>
                    <option value="5">Auto-Shut: 5m</option>
                    <option value="15">Auto-Shut: 15m</option>
                    <option value="30">Auto-Shut: 30m</option>
                    <option value="60">Auto-Shut: 60m</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="pill-btn primary"
                  style={{ width: '100%' }}
                  onClick={() => {
                    window.safariAPI.createContainer(newContainerName || 'Isolated', newContainerColor, newContainerShut);
                    setNewContainerName('');
                    setActivePopover(null);
                  }}
                >
                  + Create Separate Container
                </button>
              </div>
            </div>
          )}

          {activePopover === 'groups' && (
            <div ref={popoverRef} className="popover-card" style={{ top: 52, left: 90 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                PROFILE: {profiles.find((p) => p.id === settings.activeProfileId)?.name.toUpperCase() ?? 'PERSONAL'}
              </div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`pill-btn ${p.id === settings.activeProfileId ? 'primary' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => window.safariAPI.switchProfile(p.id)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                TAB GROUPS
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}>
                {groups.map((g) => (
                  <div
                    key={g.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: g.id === activeGroup?.id ? 'var(--accent-soft)' : 'transparent'
                    }}
                  >
                    <button
                      type="button"
                      style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, textAlign: 'left', fontSize: 13 }}
                      onClick={() => {
                        window.safariAPI.activateGroup(g.id);
                        setActivePopover(null);
                      }}
                    >
                      <span
                        className="group-dot"
                        style={{ background: g.isPrivate ? '#bf5af2' : GROUP_COLORS[g.color] }}
                      />
                      <span>{g.name}</span>
                      {g.isPrivate && (
                        <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'rgba(191,90,242,0.2)', color: '#bf5af2' }}>
                          Private
                        </span>
                      )}
                    </button>
                    {groups.length > 1 && (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 22, height: 22 }}
                        onClick={() => window.safariAPI.deleteGroup(g.id)}
                        title="Delete Group"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                <input
                  type="text"
                  placeholder="New group name..."
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12.5,
                    marginBottom: 8
                  }}
                />
                <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                  {(Object.keys(GROUP_COLORS) as TabGroupColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewGroupColor(c)}
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: GROUP_COLORS[c],
                        outline: newGroupColor === c ? '2px solid var(--text-primary)' : 'none',
                        outlineOffset: 2
                      }}
                    />
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="pill-btn primary"
                    style={{ flex: 1 }}
                    onClick={() => {
                      window.safariAPI.createGroup(newGroupName || 'Work', newGroupColor, false);
                      setNewGroupName('');
                      setActivePopover(null);
                    }}
                  >
                    + Tab Group
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => {
                      window.safariAPI.createGroup(newGroupName || 'Private', 'purple', true);
                      setNewGroupName('');
                      setActivePopover(null);
                    }}
                  >
                    + Private
                  </button>
                </div>
              </div>
            </div>
          )}

          {activePopover === 'privacy' && (
            <div ref={popoverRef} className="popover-card" style={{ top: 52, left: '50%', transform: 'translateX(-50%)', minWidth: 300 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <ShieldCheck size={18} color="var(--shield-green)" />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>Intelligent Tracking Prevention</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {activeTab?.isHttps ? 'Encrypted HTTPS Connection' : activeTab?.isStartPage ? 'Local Start Page' : 'Unencrypted HTTP'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                <div className="glass-card" style={{ padding: 10 }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{privacyStats.totalTrackersBlocked}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Trackers Blocked</div>
                </div>
                <div className="glass-card" style={{ padding: 10 }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{privacyStats.httpsUpgrades}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>HTTPS Upgrades</div>
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                DNT & Global Privacy Control (Sec-GPC) headers are active on all requests.
              </div>
              {activeTab && !activeTab.isStartPage && (() => {
                let origin = '';
                try {
                  origin = new URL(activeTab.url).origin;
                } catch {
                  return null;
                }
                const perms = sitePermissions[origin] ?? {};
                return (
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                      PERMISSIONS FOR {origin}
                    </div>
                    <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span>Camera & Microphone</span>
                      <input
                        type="checkbox"
                        checked={Boolean(perms.media)}
                        onChange={(e) => window.safariAPI.setSitePermission(origin, { media: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span>Location</span>
                      <input
                        type="checkbox"
                        checked={Boolean(perms.geolocation)}
                        onChange={(e) => window.safariAPI.setSitePermission(origin, { geolocation: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span>Notifications</span>
                      <input
                        type="checkbox"
                        checked={Boolean(perms.notifications)}
                        onChange={(e) => window.safariAPI.setSitePermission(origin, { notifications: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span>Disable Tracker Blocking on this site</span>
                      <input
                        type="checkbox"
                        checked={Boolean(perms.disableTrackerBlocking)}
                        onChange={(e) => window.safariAPI.setSitePermission(origin, { disableTrackerBlocking: e.target.checked })}
                      />
                    </label>
                  </div>
                );
              })()}
            </div>
          )}


          {activePopover === 'addCustomShortcut' && (() => {
            const pinned = settings.pinnedMainShortcuts ?? ['ghost', 'screenshot', 'performance', 'translate'];
            const allBuiltins: Array<{ id: BuiltinShortcutId; label: string }> = [
              { id: 'ghost', label: 'Ghost Mode' },
              { id: 'screenshot', label: 'Screenshot' },
              { id: 'performance', label: 'Performance Mode' },
              { id: 'translate', label: 'Translate' },
              { id: 'readAloud', label: 'Read Aloud' },
              { id: 'reader', label: 'Reader Mode' },
              { id: 'print', label: 'Print' },
              { id: 'save', label: 'Save Page' },
              { id: 'history', label: 'History' },
              { id: 'voice', label: 'Voice Nav' },
              { id: 'aiSummary', label: 'AI Summary' },
              { id: 'searchTabs', label: 'Search Tabs' },
              { id: 'splitView', label: 'Split View' },
              { id: 'zapper', label: 'Hide Ads' },
              { id: 'networkHub', label: 'Mesh Hub' },
              { id: 'chat', label: 'E2E Chat' }
            ];
            return (
            <div ref={popoverRef} className="popover-card" style={{ top: 52, right: 160, minWidth: 290 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                PIN TO MAIN BAR ({pinned.length}/10)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                {allBuiltins.map((b) => {
                  const isPinned = pinned.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`pill-btn ${isPinned ? 'primary' : ''}`}
                      style={{ fontSize: 10.5, padding: '3px 8px' }}
                      onClick={() => {
                        if (isPinned) {
                          window.safariAPI.updateSettings({ pinnedMainShortcuts: pinned.filter((x) => x !== b.id) });
                        } else if (pinned.length < 10) {
                          window.safariAPI.updateSettings({ pinnedMainShortcuts: [...pinned, b.id] });
                        }
                      }}
                    >
                      {isPinned ? '✓ ' : '+ '}{b.label}
                    </button>
                  );
                })}
              </div>
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8, fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                ADD CUSTOM URL SHORTCUT ({(settings.customShortcuts ?? []).length}/10)
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const label = customScLabel.trim();
                  const raw = customScUrl.trim();
                  if (!label || !raw) return;
                  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
                  const existing = settings.customShortcuts ?? [];
                  if (existing.length < 10) {
                    window.safariAPI.updateSettings({
                      customShortcuts: [
                        ...existing,
                        { id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, label: label.slice(0, 20), url }
                      ]
                    });
                  }
                  setCustomScLabel('');
                  setCustomScUrl('');
                  setActivePopover(null);
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: 7 }}
              >
                <input
                  type="text"
                  placeholder="Shortcut name (e.g. Gmail)"
                  value={customScLabel}
                  onChange={(e) => setCustomScLabel(e.target.value)}
                  maxLength={20}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    color: 'var(--text-primary)',
                    fontSize: 12
                  }}
                />
                <input
                  type="text"
                  placeholder="URL (e.g. https://mail.google.com)"
                  value={customScUrl}
                  onChange={(e) => setCustomScUrl(e.target.value)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    color: 'var(--text-primary)',
                    fontSize: 12
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                  <button type="button" className="pill-btn" onClick={() => setActivePopover(null)}>
                    Close
                  </button>
                  <button type="submit" className="pill-btn primary" disabled={(settings.customShortcuts ?? []).length >= 10}>
                    Add URL
                  </button>
                </div>
              </form>
            </div>
            );
          })()}

          {activePopover === 'media' && (() => {
            const me = settings.mediaEngine ?? {
              enabled: false,
              preset: 'cinema' as MediaEnginePreset,
              videoEnhance: true,
              audioEnhance: true,
              bassBoost: 4,
              volumeBoost: 1.15
            };
            const isSnoozed = Boolean(settings.notificationsSnoozedUntil && settings.notificationsSnoozedUntil > Date.now());
            return (
              <div ref={popoverRef} className="popover-card" style={{ top: 52, right: 110, minWidth: 310 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    INBUILT MEDIA ENGINE
                  </span>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, cursor: 'pointer' }}>
                    <span style={{ fontWeight: 700, color: me.enabled ? '#bf5af2' : 'var(--text-tertiary)' }}>
                      {me.enabled ? 'ON' : 'OFF'}
                    </span>
                    <input
                      type="checkbox"
                      checked={me.enabled}
                      onChange={(e) => window.safariAPI.updateMediaEngine({ enabled: e.target.checked })}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                  {(['cinema', 'music', 'voice', 'night', 'off'] as MediaEnginePreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`pill-btn ${me.preset === preset ? 'primary' : ''}`}
                      style={{ fontSize: 11, padding: '3px 9px', textTransform: 'capitalize' }}
                      onClick={() => window.safariAPI.updateMediaEngine({ enabled: preset !== 'off', preset })}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12, marginBottom: 10 }}>
                  <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Video Clarity &amp; Color Enhance</span>
                    <input
                      type="checkbox"
                      checked={me.videoEnhance}
                      onChange={(e) => window.safariAPI.updateMediaEngine({ videoEnhance: e.target.checked })}
                    />
                  </label>
                  <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Audio EQ &amp; Loudness Normalizer</span>
                    <input
                      type="checkbox"
                      checked={me.audioEnhance}
                      onChange={(e) => window.safariAPI.updateMediaEngine({ audioEnhance: e.target.checked })}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Bass Boost</span>
                      <span>+{me.bassBoost} dB</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={1}
                      value={me.bassBoost}
                      onChange={(e) => window.safariAPI.updateMediaEngine({ bassBoost: Number(e.target.value) })}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Audio Gain Boost</span>
                      <span>{me.volumeBoost.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={1.6}
                      step={0.05}
                      value={me.volumeBoost}
                      onChange={(e) => window.safariAPI.updateMediaEngine({ volumeBoost: Number(e.target.value) })}
                    />
                  </label>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 9 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    DYNAMIC ISLAND NOTIFICATIONS
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`pill-btn ${settings.notificationsDnd ? 'primary' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px' }}
                      onClick={() => window.safariAPI.setNotificationsDnd(!settings.notificationsDnd)}
                    >
                      {settings.notificationsDnd ? "Don't Disturb: ON" : "Don't Disturb"}
                    </button>
                    <button
                      type="button"
                      className={`pill-btn ${isSnoozed ? 'primary' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px' }}
                      onClick={() => window.safariAPI.snoozeNotifications(10)}
                    >
                      {isSnoozed ? 'Snoozed 10m' : 'Snooze 10m'}
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ fontSize: 11, padding: '4px 9px' }}
                      onClick={() =>
                        window.safariAPI.showDynamicNotification({
                          title: 'Media & Shield Ready',
                          body: 'Dynamic Island alerts appear cleanly at the lower-right.',
                          source: '.BROWSER',
                          tabId: activeTab?.id,
                          kind: 'media'
                        })
                      }
                    >
                      Test Alert
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {activePopover === 'downloads' && (
            <div ref={popoverRef} className="popover-card" style={{ top: 52, right: 90, minWidth: 300 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
                DOWNLOADS
              </div>
              {downloads.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', padding: '12px 0' }}>
                  No recent downloads.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                  {downloads.slice(0, 10).map((dl) => (
                    <div
                      key={dl.id}
                      style={{
                        fontSize: 12.5,
                        padding: '7px 8px',
                        borderRadius: 8,
                        background: 'var(--bg-hover)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {dl.filename}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {dl.state === 'completed'
                            ? `Completed (${Math.round(dl.receivedBytes / 1024)} KB)`
                            : `${dl.state} (${Math.round(dl.receivedBytes / 1024)} KB)`}
                        </div>
                      </div>
                      {dl.state === 'completed' && dl.savePath && (
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          {dl.filename.toLowerCase().endsWith('.pdf') && (
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 24, height: 24 }}
                              onClick={() => {
                                const fileUrl = 'file:///' + dl.savePath.replace(/\\/g, '/');
                                window.safariAPI.createTab({ url: fileUrl, activate: true });
                                setActivePopover(null);
                              }}
                              title="Open PDF Inbuilt"
                            >
                              <FileText size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            onClick={() => window.safariAPI.showDownloadInFolder(dl.savePath)}
                            title="Show File Location"
                          >
                            <FolderOpen size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {/* Scam / Phishing Risk Warning Banner */}
      {activeTab?.scamRisk && !activeTab.scamRisk.dismissed && (
        <div
          className="no-drag"
          style={{
            height: 38,
            padding: '0 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background:
              activeTab.scamRisk.level === 'high'
                ? 'rgba(255, 69, 58, 0.16)'
                : 'rgba(255, 159, 10, 0.16)',
            borderTop: '1px solid rgba(255, 69, 58, 0.35)',
            fontSize: 12
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
            <ShieldAlert size={15} color={activeTab.scamRisk.level === 'high' ? '#ff453a' : '#ff9f0a'} style={{ flexShrink: 0 }} />
            <span style={{ fontWeight: 700, color: activeTab.scamRisk.level === 'high' ? '#ff453a' : '#ff9f0a', flexShrink: 0 }}>
              {activeTab.scamRisk.level === 'high' ? 'High Scam / Phishing Risk:' : 'Security Caution:'}
            </span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
              {activeTab.scamRisk.reasons.join(' â€¢ ')}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {activeTab.canGoBack && (
              <button
                type="button"
                className="pill-btn primary"
                style={{ fontSize: 11, padding: '3px 10px', background: '#ff453a', borderColor: '#ff453a' }}
                onClick={() => window.safariAPI.goBack(activeTab.id)}
              >
                Go Back to Safety
              </button>
            )}
            <button
              type="button"
              className="pill-btn"
              style={{ fontSize: 11, padding: '3px 10px' }}
              onClick={() => window.safariAPI.dismissScamWarning(activeTab.id)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Ad Ghosting & Ad-Gate Alert Bar */}
      {activeTab?.incursionState &&
        !activeTab.incursionState.adAlertDismissed &&
        (activeTab.incursionState.adsGhosted >= 2 ||
          activeTab.incursionState.popupsBlocked >= 1 ||
          activeTab.incursionState.adGatesEscaped >= 1) && (
          <div
            className="no-drag"
            style={{
              height: 34,
              padding: '0 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              background: 'rgba(48, 209, 88, 0.12)',
              borderTop: '1px solid rgba(48, 209, 88, 0.28)',
              fontSize: 11.5
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
              <Ghost size={14} color="#30d158" style={{ flexShrink: 0 }} />
              <span style={{ fontWeight: 700, color: '#30d158', flexShrink: 0 }}>Ad Alert:</span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                {[
                  activeTab.incursionState.adsGhosted > 0
                    ? `${activeTab.incursionState.adsGhosted} ads ghosted`
                    : null,
                  activeTab.incursionState.popupsBlocked > 0
                    ? `${activeTab.incursionState.popupsBlocked} popups blocked`
                    : null,
                  activeTab.incursionState.adGatesEscaped > 0
                    ? `${activeTab.incursionState.adGatesEscaped} ad gate escaped`
                    : null
                ]
                  .filter(Boolean)
                  .join(' â€¢ ')}{' '}
                without affecting page quality
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="pill-btn"
                style={{ fontSize: 11, padding: '2px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                onClick={() => window.safariAPI.escapeAdGate(activeTab.id)}
                title="Solve and escape click/watch-to-continue ad overlays"
              >
                <Sparkles size={11} /> Escape Ad Gate
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ fontSize: 11, padding: '2px 9px' }}
                onClick={() => onOpenIncursionInspector(true)}
              >
                Inspect
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ fontSize: 11, padding: '2px 9px' }}
                onClick={() => window.safariAPI.dismissAdAlert(activeTab.id)}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

      {/* Informative Drop Zone to Remove Shortcut when Dragged Down */}
      {draggingShortcut && (
        <div
          className={`shortcut-drop-remove-zone ${removeZoneHover ? 'active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setRemoveZoneHover(true);
          }}
          onDragLeave={() => setRemoveZoneHover(false)}
          onDrop={(e) => {
            e.preventDefault();
            const id = e.dataTransfer.getData('text/shortcut-id') as ToolbarShortcutId;
            if (id) handleShortcutRemove(id);
            setDraggingShortcut(null);
            setRemoveZoneHover(false);
          }}
        >
          <Trash2 size={15} color="#ff453a" />
          <span>Drop shortcut here to remove from toolbar</span>
        </div>
      )}

      {/* Tab Right-Click Context Menu */}
      {tabContextMenu && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 9990 }}
          onClick={() => setTabContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setTabContextMenu(null);
          }}
        >
          <div
            className="glass-card tab-context-menu-card"
            style={{
              position: 'fixed',
              left: Math.max(8, Math.min(tabContextMenu.x, window.innerWidth - 250)),
              top: Math.max(8, Math.min(tabContextMenu.y, window.innerHeight - 360)),
              width: 240,
              padding: 6,
              zIndex: 9991,
              boxShadow: 'var(--shadow-popover)',
              display: 'flex',
              flexDirection: 'column',
              gap: 2
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Pin Tab */}
            <button
              type="button"
              className="sidebar-item"
              onClick={() => {
                window.safariAPI.togglePinTab(tabContextMenu.tab.id);
                setTabContextMenu(null);
              }}
            >
              <Pin size={14} />
              <span>{tabContextMenu.tab.isPinned ? 'Unpin Tab' : 'Pin Tab'}</span>
            </button>

            {/* Add to Favorite */}
            {!tabContextMenu.tab.isStartPage && (
              <button
                type="button"
                className="sidebar-item"
                onClick={() => {
                  window.safariAPI.addBookmark({
                    title: tabContextMenu.tab.title || tabContextMenu.tab.url,
                    url: tabContextMenu.tab.url,
                    folder: 'Favorites'
                  });
                  setTabContextMenu(null);
                }}
              >
                <Star size={14} />
                <span>Add to Favorite</span>
              </button>
            )}

            {/* Move to Container */}
            <button
              type="button"
              className="sidebar-item"
              style={{ justifyContent: 'space-between' }}
              onClick={() =>
                setTabContextMenu((prev) =>
                  prev ? { ...prev, showContainers: !prev.showContainers } : null
                )
              }
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Layers size={14} />
                <span>Move to Container</span>
              </span>
              <ChevronRight
                size={13}
                style={{
                  transform: tabContextMenu.showContainers ? 'rotate(90deg)' : 'none',
                  transition: 'transform 120ms ease'
                }}
              />
            </button>
            {tabContextMenu.showContainers && (
              <div
                style={{
                  paddingLeft: 18,
                  paddingBottom: 4,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2
                }}
              >
                {containers.map((c) => {
                  const isCurrent = tabContextMenu.tab.containerId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className="sidebar-item"
                      style={{
                        padding: '4px 8px',
                        fontSize: 12,
                        background: isCurrent ? 'var(--accent-soft)' : 'transparent'
                      }}
                      onClick={() => {
                        window.safariAPI.moveTabToContainer(tabContextMenu.tab.id, c.id);
                        setTabContextMenu(null);
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: GROUP_COLORS[c.color] || '#007aff',
                          flexShrink: 0
                        }}
                      />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Mute (shown when media is played or tab is muted) */}
            {(tabContextMenu.tab.isAudible || tabContextMenu.tab.isMuted) && (
              <button
                type="button"
                className="sidebar-item"
                onClick={() => {
                  window.safariAPI.toggleMuteTab(tabContextMenu.tab.id);
                  setTabContextMenu(null);
                }}
              >
                {tabContextMenu.tab.isMuted ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>{tabContextMenu.tab.isMuted ? 'Unmute Tab' : 'Mute Tab'}</span>
              </button>
            )}

            {/* Open as Ghost Mode */}
            <button
              type="button"
              className="sidebar-item"
              onClick={() => {
                window.safariAPI.openTabInGhost(tabContextMenu.tab.id);
                setTabContextMenu(null);
              }}
            >
              <Ghost size={14} />
              <span>Open as Ghost Mode</span>
            </button>

            {/* Open in Separate Window */}
            <button
              type="button"
              className="sidebar-item"
              onClick={() => {
                window.safariAPI.openTabInNewWindow(tabContextMenu.tab.id);
                setTabContextMenu(null);
              }}
            >
              <ExternalLink size={14} />
              <span>Open in Separate Window</span>
            </button>

            {/* Open in Split Screen */}
            <button
              type="button"
              className="sidebar-item"
              onClick={() => {
                window.safariAPI.openSplitView(tabContextMenu.tab.id);
                setTabContextMenu(null);
              }}
            >
              <Columns2 size={14} />
              <span>Open in Split Screen</span>
            </button>

            {/* Block the Tab */}
            {!tabContextMenu.tab.isStartPage && (
              <>
                <div style={{ height: 1, background: 'var(--border-subtle)', margin: '3px 0' }} />
                <button
                  type="button"
                  className="sidebar-item"
                  style={{ color: '#ff453a' }}
                  onClick={() => {
                    const t = tabContextMenu.tab;
                    setTabContextMenu(null);
                    setBlockConfirmTab(t);
                  }}
                >
                  <Ban size={14} />
                  <span>Block the Tab</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Block Tab Confirmation Modal */}
      {blockConfirmTab && (() => {
        const activeProf = profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0];
        return (
        <div
          className="modal-overlay"
          style={{ zIndex: 9995 }}
          onClick={() => setBlockConfirmTab(null)}
        >
          <div
            className="modal-card"
            style={{ width: 390, padding: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Ban size={18} color="#ff453a" />
              <h3 style={{ fontSize: 15.5, fontWeight: 700 }}>Block Website for {activeProf?.name ?? 'Profile'}?</h3>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 14 }}>
              Are you sure you want to block <strong>{blockConfirmTab.title || blockConfirmTab.url}</strong> (
              <code>{(() => {
                try {
                  return new URL(blockConfirmTab.url).hostname.replace(/^www\./, '');
                } catch {
                  return blockConfirmTab.url;
                }
              })()}</code>
              ) for user <strong>{activeProf?.name ?? 'Personal'}</strong>? You can manage blocked websites under Settings &rarr; Profiles.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="pill-btn" onClick={() => setBlockConfirmTab(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="pill-btn primary"
                style={{ background: '#ff453a', borderColor: '#ff453a' }}
                onClick={async () => {
                  await window.safariAPI.blockWebsiteForProfile(
                    activeProf?.id || settings.activeProfileId,
                    blockConfirmTab.url
                  );
                  setBlockConfirmTab(null);
                }}
              >
                Block Website
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </header>
  );
};
