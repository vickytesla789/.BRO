import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, FileText, Fingerprint, FolderOpen, Lock, X } from 'lucide-react';
import { BrowserStateSnapshot, DownloadItem, ReaderArticle } from '../shared/types';
import { AISummaryDrawer } from './components/AISummaryDrawer';
import { DotBrandIcon } from './components/DotBrandIcon';
import { EncryptedChatDrawer } from './components/EncryptedChatDrawer';
import { FindBar } from './components/FindBar';
import { GhostAuthModal } from './components/GhostAuthModal';
import { NetworkHubPanel } from './components/NetworkHubPanel';
import { PasswordVaultModal } from './components/PasswordVaultModal';
import { PrintModal } from './components/PrintModal';
import { ReaderView } from './components/ReaderView';
import { ScreenshotModal } from './components/ScreenshotModal';
import { SearchTabsModal } from './components/SearchTabsModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar, SidebarSection } from './components/Sidebar';
import { StartPage } from './components/StartPage';
import { TabOverviewModal } from './components/TabOverviewModal';
import { Toolbar } from './components/Toolbar';
import { VaultAlertBanner } from './components/VaultAlertBanner';
import { IncursionAlertModal } from './components/IncursionAlertModal';
import { EditionSetupModal } from './components/EditionSetupModal';
import { VaultLockOverlay } from './components/VaultLockOverlay';
import { getAccessiblePalette } from './utils/contrastEngine';

export const App: React.FC = () => {
  const [state, setState] = useState<BrowserStateSnapshot | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarSection, setSidebarSection] = useState<SidebarSection>('bookmarks');
  const [chatOpen, setChatOpen] = useState(false);
  const [networkHubOpen, setNetworkHubOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<'profiles' | 'passwords' | 'privacy' | 'appearance'>('appearance');
  const [passwordsOpen, setPasswordsOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [searchTabsOpen, setSearchTabsOpen] = useState(false);
  const [ghostCreateModalOpen, setGhostCreateModalOpen] = useState(false);
  const [alwaysAllowRedirect, setAlwaysAllowRedirect] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [screenshotOpen, setScreenshotOpen] = useState(false);
  const [vaultLocked, setVaultLocked] = useState(false);
  const [vaultSettingsOpen, setVaultSettingsOpen] = useState(false);
  const [vaultAlert, setVaultAlert] = useState<string | null>(null);
  const [incursionInspectState, setIncursionInspectState] = useState<{ open: boolean; showRequests: boolean }>({
    open: false,
    showRequests: false
  });
  const [exitConfirmCount, setExitConfirmCount] = useState<number | null>(null);
  const [screenTimePin, setScreenTimePin] = useState('');
  const [screenTimeErr, setScreenTimeErr] = useState('');
  const [pdfPrompt, setPdfPrompt] = useState<DownloadItem | null>(null);
  const promptedPdfIdsRef = useRef<Set<string>>(new Set());
  const [lockedProfileId, setLockedProfileId] = useState<string | null>(null);
  const [lockPinInput, setLockPinInput] = useState('');
  const [showLockPin, setShowLockPin] = useState(false);
  const [lockError, setLockError] = useState('');
  const [lockNotice, setLockNotice] = useState('');
  const [lockNowTs, setLockNowTs] = useState(() => Date.now());
  const [lockForgotMode, setLockForgotMode] = useState(false);
  const [lockSecurityAnswer, setLockSecurityAnswer] = useState('');
  const [showLockSecurityAnswer, setShowLockSecurityAnswer] = useState(false);
  const [lockNewPin, setLockNewPin] = useState('');
  const [showLockNewPin, setShowLockNewPin] = useState(false);
  const initialLockCheckedRef = useRef(false);
  const [toolbarOverlayOpen, setToolbarOverlayOpen] = useState(false);
  const [searchDropdownHeight, setSearchDropdownHeight] = useState(0);
  const [findMatchInfo, setFindMatchInfo] = useState({ activeMatchOrdinal: 0, matches: 0 });
  const [readerArticle, setReaderArticle] = useState<ReaderArticle | null>(null);

  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.safariAPI.getInitialState().then((snap) => {
      setState(snap);
      if (!initialLockCheckedRef.current) {
        initialLockCheckedRef.current = true;
        const activeProfile = snap.profiles.find((p) => p.id === snap.settings.activeProfileId);
        if (activeProfile?.lockEnabled) {
          setLockedProfileId(activeProfile.id);
        }
      }
    });
    const unsubState = window.safariAPI.onStateChange((snap) => {
      setState((prev) => {
        if (
          prev &&
          snap.settings.customWallpaperDataUrl === '__RETINA_WALLPAPER_CACHED__'
        ) {
          return {
            ...snap,
            settings: {
              ...snap.settings,
              customWallpaperDataUrl: prev.settings.customWallpaperDataUrl
            }
          };
        }
        return snap;
      });
      const completedPdf = snap.downloads.find(
        (d) =>
          d.state === 'completed' &&
          d.savePath &&
          d.filename.toLowerCase().endsWith('.pdf') &&
          !promptedPdfIdsRef.current.has(d.id)
      );
      if (completedPdf) {
        promptedPdfIdsRef.current.add(completedPdf.id);
        setPdfPrompt(completedPdf);
      }
    });
    const unsubFind = window.safariAPI.onFindResult((res) => setFindMatchInfo(res));
    window.retinaxVault?.getStatus().then((s) => {
      if (s.locked) setVaultLocked(true);
    }).catch(() => {});
    const unsubVaultLock = window.retinaxVault?.onLocked(() => {
      setVaultLocked(true);
    }) ?? (() => {});
    const unsubKattabommanAlert = window.kattabomman?.onAlert((err) => {
      setVaultAlert(err);
    }) ?? (() => {});
    const unsubConfirmExit = window.safariAPI.onConfirmExit((count) => {
      setExitConfirmCount(count);
    });
    return () => {
      unsubState();
      unsubFind();
      unsubVaultLock();
      unsubKattabommanAlert();
      unsubConfirmExit();
    };
  }, []);

  const activeTab = useMemo(
    () => state?.tabs.find((t) => t.id === state.activeTabId),
    [state]
  );

  const activeGroup = useMemo(
    () => state?.groups.find((g) => g.id === state.activeGroupId),
    [state]
  );

  const activeContainer = useMemo(
    () => state?.containers.find((c) => c.id === state.activeContainerId),
    [state]
  );

  const groupTabs = useMemo(
    () =>
      state?.tabs.filter(
        (t) => t.groupId === state.activeGroupId && t.containerId === state.activeContainerId
      ) ?? [],
    [state]
  );

  const toggleReaderMode = useCallback(async () => {
    if (!activeTab || activeTab.isStartPage) return;
    if (readerArticle) {
      setReaderArticle(null);
      window.safariAPI.setReaderModeActive(false);
      return;
    }
    const article = await window.safariAPI.extractReaderArticle(activeTab.id);
    if (article) {
      setReaderArticle(article);
      window.safariAPI.setReaderModeActive(true);
    }
  }, [activeTab, readerArticle]);

  // Reset reader mode when switching tabs
  useEffect(() => {
    setReaderArticle(null);
    window.safariAPI.setReaderModeActive(false);
  }, [activeTab?.id, activeTab?.url]);

  // Keyboard shortcuts forwarded from Electron menu
  useEffect(() => {
    return window.safariAPI.onShortcut((action) => {
      if (!state) return;
      switch (action) {
        case 'new-tab':
          window.safariAPI.createTab();
          break;
        case 'close-tab':
          if (activeTab) window.safariAPI.closeTab(activeTab.id);
          break;
        case 'reopen-tab':
          window.safariAPI.reopenClosedTab();
          break;
        case 'focus-url':
          urlInputRef.current?.focus();
          break;
        case 'find-in-page':
          if (activeTab && !activeTab.isStartPage) setFindOpen((v) => !v);
          break;
        case 'search-tabs':
          setSearchTabsOpen((v) => !v);
          break;
        case 'reload':
          if (activeTab && !activeTab.isStartPage) window.safariAPI.reloadTab(activeTab.id);
          break;
        case 'toggle-sidebar':
          setSidebarOpen((v) => !v);
          break;
        case 'new-private-group':
          window.safariAPI.createGroup('Private', 'purple', true);
          break;
        case 'toggle-reader':
          toggleReaderMode();
          break;
        case 'toggle-chat':
          setChatOpen((v) => !v);
          break;
        case 'toggle-mesh':
          setNetworkHubOpen((v) => !v);
          break;
        case 'open-history':
          setSidebarSection('history');
          setSidebarOpen(true);
          break;
        case 'print-page':
          if (activeTab) setPrintOpen(true);
          break;
        case 'print-system':
          if (activeTab) window.safariAPI.printSystemDialog(activeTab.id);
          break;
        case 'toggle-ghost':
          setGhostCreateModalOpen(true);
          break;
      }
    });
  }, [state, activeTab, toggleReaderMode]);

  // Sync theme attribute to both root <html> and .browser-shell
  const resolvedTheme = useMemo(() => {
    if (!state) return 'light';
    if (state.settings.theme === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return state.settings.theme;
  }, [state?.settings.theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (!lockedProfileId) return;
    setLockNowTs(Date.now());
    const timer = setInterval(() => setLockNowTs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lockedProfileId]);

  const activeIncursion = activeTab?.incursionState ?? null;
  const autoShowIncursion = Boolean(
    activeIncursion &&
      !activeIncursion.popupDismissed &&
      activeIncursion.requests.length > 0 &&
      (activeIncursion.category === 'data-leak' ||
        activeIncursion.category === 'hacker' ||
        activeIncursion.category === 'spammer') &&
      (activeIncursion.level === 'critical' || activeIncursion.level === 'warning')
  );
  const showIncursionModal = Boolean(activeIncursion && (autoShowIncursion || incursionInspectState.open));

  const isCompactBar = state?.settings.tabBarStyle === 'compact';
  const favBarHeight = state && state.settings.showFavoritesBar && state.bookmarks.length > 0 ? 29 : 0;
  const scamBannerHeight = activeTab?.scamRisk && !activeTab.scamRisk.dismissed ? 38 : 0;
  const adAlertVisible = Boolean(
    activeIncursion &&
      !activeIncursion.adAlertDismissed &&
      (activeIncursion.adsGhosted >= 2 ||
        activeIncursion.popupsBlocked >= 1 ||
        activeIncursion.adGatesEscaped >= 1)
  );
  const adAlertBannerHeight = adAlertVisible ? 34 : 0;
  const baseTopBarHeight = (isCompactBar ? 51 : 85) + favBarHeight + scamBannerHeight + adAlertBannerHeight;
  const findBarVisible = Boolean(findOpen && activeTab && !activeTab.isStartPage);
  const findBarHeight = findBarVisible ? 46 : 0;

  const showEditionModal = Boolean(state?.systemSpecs && !state.systemSpecs.editionChosen);
  const showRestorePrompt = Boolean(state?.restoreTabsPrompt && state.restoreTabsPrompt.length > 0 && !showEditionModal);

  // Sync layout metrics to Electron main process so WebContentsView aligns cleanly
  useEffect(() => {
    if (!state) return;
    if (state.systemSpecs?.limits.disableGlassBlur) {
      document.body.classList.add('minimal-mode');
    } else {
      document.body.classList.remove('minimal-mode');
    }
    const topBarHeight = baseTopBarHeight + Math.max(findBarHeight, searchDropdownHeight);
    const sidebarWidth = sidebarOpen ? 272 : 0;
    const chatDrawerWidth = chatOpen ? 330 : 0;
    const aiDrawerWidth = (aiDrawerOpen ? 340 : 0) + (networkHubOpen ? 390 : 0);
    const hasOverlay =
      toolbarOverlayOpen ||
      settingsOpen ||
      passwordsOpen ||
      overviewOpen ||
      searchTabsOpen ||
      ghostCreateModalOpen ||
      printOpen ||
      screenshotOpen ||
      pdfPrompt !== null ||
      lockedProfileId !== null ||
      vaultLocked ||
      vaultSettingsOpen ||
      vaultAlert !== null ||
      showIncursionModal ||
      showEditionModal ||
      exitConfirmCount !== null ||
      showRestorePrompt ||
      Boolean(state.pendingTabRedirect) ||
      Boolean(state.screenTimeLocked);

    window.safariAPI.setLayoutMetrics({
      topBarHeight,
      sidebarWidth,
      chatDrawerWidth,
      aiDrawerWidth,
      hasOverlay
    });
  }, [
    state?.settings.tabBarStyle,
    state?.settings.showFavoritesBar,
    state?.bookmarks.length,
    activeTab?.scamRisk?.url,
    activeTab?.scamRisk?.dismissed,
    activeIncursion?.adAlertDismissed,
    activeIncursion?.adsGhosted,
    activeIncursion?.popupsBlocked,
    activeIncursion?.adGatesEscaped,
    showIncursionModal,
    showEditionModal,
    exitConfirmCount,
    showRestorePrompt,
    state?.pendingTabRedirect?.id,
    state?.screenTimeLocked,
    state?.systemSpecs?.limits.disableGlassBlur,
    baseTopBarHeight,
    findBarHeight,
    searchDropdownHeight,
    sidebarOpen,
    chatOpen,
    networkHubOpen,
    aiDrawerOpen,
    toolbarOverlayOpen,
    settingsOpen,
    passwordsOpen,
    overviewOpen,
    findOpen,
    searchTabsOpen,
    ghostCreateModalOpen,
    printOpen,
    screenshotOpen,
    pdfPrompt,
    lockedProfileId,
    vaultLocked,
    vaultSettingsOpen,
    vaultAlert
  ]);

  const handleSwitchProfile = useCallback(
    async (profileId: string) => {
      const target = state?.profiles.find((p) => p.id === profileId);
      const res = await window.safariAPI.switchProfile(profileId);
      if (!res.ok) {
        setLockError(res.message || 'This profile is currently blocked.');
        return;
      }
      if (target?.lockEnabled) {
        setLockPinInput('');
        setLockError('');
        setLockNotice('');
        setLockForgotMode(false);
        setLockedProfileId(target.id);
      } else {
        setLockedProfileId(null);
      }
    },
    [state?.profiles]
  );

  const customTextStyle = useMemo(() => {
    const customBg =
      state?.settings.pageColorMode === 'custom' && state?.settings.customPageBg
        ? state.settings.customPageBg
        : undefined;
    const palette = getAccessiblePalette(resolvedTheme, state?.settings.textColor, customBg);
    const intensity = state?.settings.glassIntensity ?? 70;
    const blurPx = Math.round((intensity / 100) * 44);
    const wallpaperBlurPx = Math.round((intensity / 100) * 28);
    const wallpaperTintAlpha = ((intensity / 100) * 0.24).toFixed(2);
    const cardAlpha = resolvedTheme === 'dark'
      ? (0.9 - (intensity / 100) * 0.65).toFixed(2)
      : (0.92 - (intensity / 100) * 0.62).toFixed(2);
    const tileAlpha = resolvedTheme === 'dark'
      ? (0.92 - (intensity / 100) * 0.6).toFixed(2)
      : (0.94 - (intensity / 100) * 0.58).toFixed(2);

    const elevatedAlpha = resolvedTheme === 'dark'
      ? (0.96 - (intensity / 100) * 0.52).toFixed(2)
      : (0.96 - (intensity / 100) * 0.54).toFixed(2);

    const fontMap: Record<string, string> = {
      Roboto: "'Roboto', 'Segoe UI', sans-serif",
      Inter: "'Inter', 'Segoe UI', sans-serif",
      'Segoe UI': "'Segoe UI', sans-serif",
      System: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif",
      Georgia: "Georgia, 'Times New Roman', serif",
      Monospace: "'Cascadia Code', 'Consolas', monospace"
    };
    const chosenFont = fontMap[state?.settings.fontFamily || 'Roboto'] ?? fontMap.Roboto;
    const chosenSize = state?.settings.fontSize ?? 13;

    return {
      '--text-primary': palette.primary,
      '--text-secondary': palette.secondary,
      '--text-tertiary': palette.tertiary,
      '--font-sans': chosenFont,
      fontFamily: chosenFont,
      fontSize: `${chosenSize}px`,
      ...(customBg ? { '--bg-surface': customBg } : {}),
      '--glass-blur': `${blurPx}px`,
      '--wallpaper-glass-blur': `${wallpaperBlurPx}px`,
      '--bg-wallpaper-glass': resolvedTheme === 'dark'
        ? `rgba(10, 12, 18, ${wallpaperTintAlpha})`
        : `rgba(255, 255, 255, ${wallpaperTintAlpha})`,
      '--bg-surface-elevated': resolvedTheme === 'dark'
        ? `rgba(22, 26, 38, ${elevatedAlpha})`
        : `rgba(255, 255, 255, ${elevatedAlpha})`,
      '--bg-glass-card': resolvedTheme === 'dark'
        ? `rgba(24, 28, 40, ${cardAlpha})`
        : `rgba(255, 255, 255, ${cardAlpha})`,
      '--bg-glass-tile': resolvedTheme === 'dark'
        ? `rgba(28, 33, 46, ${tileAlpha})`
        : `rgba(255, 255, 255, ${tileAlpha})`
    } as React.CSSProperties;
  }, [
    resolvedTheme,
    state?.settings.textColor,
    state?.settings.glassIntensity,
    state?.settings.pageColorMode,
    state?.settings.customPageBg,
    state?.settings.fontFamily,
    state?.settings.fontSize
  ]);

  if (!state) {
    return (
      <div
        style={{
          width: '100vw',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          background: 'radial-gradient(circle at 50% 42%, rgba(0, 122, 255, 0.16), transparent 55%), #0b1020',
          color: '#f5f5f7'
        }}
      >
        <DotBrandIcon size={76} />
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.18em', opacity: 0.85 }}>.BROWSER</div>
      </div>
    );
  }

  const isBookmarked = Boolean(
    activeTab && !activeTab.isStartPage && state.bookmarks.some((b) => b.url === activeTab.url)
  );

  const handleToggleBookmark = () => {
    if (!activeTab || activeTab.isStartPage) return;
    const existing = state.bookmarks.find((b) => b.url === activeTab.url);
    if (existing) {
      window.safariAPI.removeBookmark(existing.id);
    } else {
      window.safariAPI.addBookmark({
        title: activeTab.title || activeTab.url,
        url: activeTab.url,
        favicon: activeTab.favicon,
        folder: 'Favorites'
      });
    }
  };

  const handleAddReadingList = () => {
    if (!activeTab || activeTab.isStartPage) return;
    window.safariAPI.addReadingList(activeTab.title || activeTab.url, activeTab.url);
  };

  return (
    <div
      className="browser-shell"
      data-theme={resolvedTheme}
      data-private={activeGroup?.isPrivate ? 'true' : 'false'}
      data-focus-outline={state.settings.highVisibilityFocusOutline ? 'true' : 'false'}
      style={customTextStyle}
    >
      {!state.isCinematicFullscreen && (
      <Toolbar
        activeTab={activeTab}
        groupTabs={groupTabs}
        allTabs={state.tabs}
        groups={state.groups}
        activeGroup={activeGroup}
        containers={state.containers}
        activeContainer={activeContainer}
        profiles={state.profiles}
        researchFolders={state.researchFolders ?? []}
        bookmarks={state.bookmarks}
        frequentSearches={state.frequentSearches}
        sitePermissions={state.sitePermissions}
        settings={state.settings}
        privacyStats={state.privacyStats}
        downloads={state.downloads}
        sidebarOpen={sidebarOpen}
        chatOpen={chatOpen}
        networkHubOpen={networkHubOpen}
        aiDrawerOpen={aiDrawerOpen}
        readerActive={Boolean(readerArticle)}
        isBookmarked={isBookmarked}
        urlInputRef={urlInputRef}
        onOverlayChange={setToolbarOverlayOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleChat={() => setChatOpen((v) => !v)}
        onToggleNetworkHub={() => setNetworkHubOpen((v) => !v)}
        onToggleAISummary={() => setAiDrawerOpen((v) => !v)}
        onToggleReader={toggleReaderMode}
        onToggleBookmark={handleToggleBookmark}
        onAddReadingList={handleAddReadingList}
        onOpenSettings={(sec) => {
          setSettingsInitialSection(sec ?? 'appearance');
          setSettingsOpen(true);
        }}
        onOpenPasswords={() => setPasswordsOpen(true)}
        onOpenHistory={() => {
          setSidebarSection('history');
          setSidebarOpen(true);
        }}
        onOpenFind={() => {
          if (activeTab && !activeTab.isStartPage) setFindOpen(true);
        }}
        onOpenSearchTabs={() => setSearchTabsOpen(true)}
        splitActive={Boolean(state.splitTabId)}
        onOpenGhost={() => setGhostCreateModalOpen(true)}
        onOpenVaultSecurity={() => setVaultSettingsOpen(true)}
        onOpenIncursionInspector={(showRequests = true) =>
          setIncursionInspectState({ open: true, showRequests })
        }
        onSearchDropdownHeightChange={setSearchDropdownHeight}
        onOpenPrint={() => setPrintOpen(true)}
        onOpenScreenshot={() => setScreenshotOpen(true)}
        onSwitchProfile={handleSwitchProfile}
        onLockBrowser={() => {
          const active = state.profiles.find((p) => p.id === state.settings.activeProfileId);
          if (active?.lockEnabled) {
            setLockPinInput('');
            setLockError('');
            setLockedProfileId(active.id);
          }
        }}
      />
      )}

      <div className="browser-body">
        {sidebarOpen && (
          <Sidebar
            bookmarks={state.bookmarks}
            readingList={state.readingList}
            history={state.history}
            downloads={state.downloads}
            researchFolders={state.researchFolders ?? []}
            offlinePages={state.offlinePages ?? []}
            activeSection={sidebarSection}
            onNavigate={(url) => activeTab && window.safariAPI.navigateTab(activeTab.id, url)}
          />
        )}

        <main className="viewport-stage" style={{ position: 'relative' }}>
          {readerArticle ? (
            <ReaderView
              article={readerArticle}
              onClose={() => {
                setReaderArticle(null);
                window.safariAPI.setReaderModeActive(false);
              }}
            />
          ) : state.splitTabId && state.splitTabId !== state.activeTabId ? (() => {
            const secondaryTab = state.tabs.find((t) => t.id === state.splitTabId);
            const leftId = state.splitLeftTabId === secondaryTab?.id ? secondaryTab?.id : activeTab?.id;
            const leftTab = state.tabs.find((t) => t.id === leftId);
            const rightTab = leftId === activeTab?.id ? secondaryTab : activeTab;
            const ratio = Math.min(0.8, Math.max(0.2, state.splitRatio ?? 0.5));
            const leftPct = `${(ratio * 100).toFixed(2)}%`;
            const rightPct = `${((1 - ratio) * 100).toFixed(2)}%`;

            const handleDividerMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
              e.preventDefault();
              const stageEl = e.currentTarget.parentElement;
              if (!stageEl) return;
              const rect = stageEl.getBoundingClientRect();
              const onMove = (ev: MouseEvent) => {
                if (rect.width <= 0) return;
                const next = Math.min(0.8, Math.max(0.2, (ev.clientX - rect.left) / rect.width));
                window.safariAPI.setSplitRatio(next);
              };
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            };

            return (
              <div style={{ display: 'flex', width: '100%', height: '100%', position: 'relative' }}>
                <div
                  style={{ width: leftPct, height: '100%', overflow: 'auto', position: 'relative' }}
                  onMouseDown={() => leftTab && window.safariAPI.focusSplitPane(leftTab.id)}
                >
                  {leftTab?.isStartPage && (
                    <StartPage
                      isPrivate={Boolean(activeGroup?.isPrivate)}
                      tabCount={groupTabs.length}
                      bookmarks={state.bookmarks}
                      readingList={state.readingList}
                      privacyStats={state.privacyStats}
                      settings={state.settings}
                      onNavigate={(url) => leftTab && window.safariAPI.navigateTab(leftTab.id, url)}
                      onOpenSettings={() => {
                        setSettingsInitialSection('appearance');
                        setSettingsOpen(true);
                      }}
                      onOpenTabOverview={() => setOverviewOpen(true)}
                    />
                  )}
                </div>
                <div
                  onMouseDown={handleDividerMouseDown}
                  title="Drag to resize split screen"
                  style={{
                    width: 6,
                    height: '100%',
                    cursor: 'col-resize',
                    background: 'var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    zIndex: 15,
                    position: 'relative'
                  }}
                >
                  <div
                    style={{
                      width: 2,
                      height: 36,
                      borderRadius: 2,
                      background: 'var(--accent)',
                      opacity: 0.75
                    }}
                  />
                </div>
                <div
                  style={{ width: rightPct, height: '100%', overflow: 'auto', position: 'relative' }}
                  onMouseDown={() => rightTab && window.safariAPI.focusSplitPane(rightTab.id)}
                >
                  {rightTab?.isStartPage && (
                    <StartPage
                      isPrivate={Boolean(activeGroup?.isPrivate)}
                      tabCount={groupTabs.length}
                      bookmarks={state.bookmarks}
                      readingList={state.readingList}
                      privacyStats={state.privacyStats}
                      settings={state.settings}
                      onNavigate={(url) => rightTab && window.safariAPI.navigateTab(rightTab.id, url)}
                      onOpenSettings={() => {
                        setSettingsInitialSection('appearance');
                        setSettingsOpen(true);
                      }}
                      onOpenTabOverview={() => setOverviewOpen(true)}
                    />
                  )}
                </div>
              </div>
            );
          })() : activeTab?.isStartPage ? (
            <StartPage
              isPrivate={Boolean(activeGroup?.isPrivate)}
              tabCount={groupTabs.length}
              bookmarks={state.bookmarks}
              readingList={state.readingList}
              privacyStats={state.privacyStats}
              settings={state.settings}
              onNavigate={(url) => activeTab && window.safariAPI.navigateTab(activeTab.id, url)}
              onOpenSettings={() => {
                setSettingsInitialSection('appearance');
                setSettingsOpen(true);
              }}
              onOpenTabOverview={() => setOverviewOpen(true)}
            />
          ) : activeTab && (window as unknown as { __RETINA_MOBILE_BRIDGE__?: boolean }).__RETINA_MOBILE_BRIDGE__ ? (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0e1117' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 12px',
                  fontSize: 12,
                  background: 'rgba(255,255,255,0.06)',
                  borderBottom: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)'
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: 8 }}>
                  {activeTab.url}
                </span>
                <button
                  type="button"
                  className="pill-btn primary"
                  style={{ flexShrink: 0, fontSize: 11.5, padding: '4px 10px' }}
                  onClick={() => window.open(activeTab.url, '_blank', 'noopener,noreferrer')}
                >
                  Open Externally
                </button>
              </div>
              <iframe
                key={activeTab.id + ':' + activeTab.url}
                src={activeTab.url}
                title={activeTab.title}
                style={{ flex: 1, width: '100%', border: 'none', background: '#ffffff' }}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              />
            </div>
          ) : (
            <div style={{ width: '100%', height: '100%' }} />
          )}
        </main>

        {chatOpen && <EncryptedChatDrawer onClose={() => setChatOpen(false)} />}
        {networkHubOpen && <NetworkHubPanel onClose={() => setNetworkHubOpen(false)} />}
        {aiDrawerOpen && (
          <AISummaryDrawer
            activeTab={activeTab}
            hasGeminiApiKey={Boolean(state.hasGeminiApiKey)}
            onOpenSettings={() => {
              setSettingsInitialSection('privacy');
              setSettingsOpen(true);
            }}
            onClose={() => setAiDrawerOpen(false)}
          />
        )}
      </div>

      {findBarVisible && activeTab && (
        <FindBar
          tabId={activeTab.id}
          matchInfo={findMatchInfo}
          topOffset={baseTopBarHeight + 4}
          onClose={() => setFindOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={state.settings}
          profiles={state.profiles}
          paymentMethods={state.paymentMethods}
          addresses={state.addresses}
          privacyStats={state.privacyStats}
          sitePermissions={state.sitePermissions}
          downloadsCount={state.downloads.length}
          familySafety={state.familySafety}
          hasGeminiApiKey={Boolean(state.hasGeminiApiKey)}
          updateStatus={state.updateStatus}
          initialSection={settingsInitialSection}
          onOpenPasswords={() => setPasswordsOpen(true)}
          onOpenGhost={() => setGhostCreateModalOpen(true)}
          onOpenVaultSecurity={() => setVaultSettingsOpen(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {passwordsOpen && (
        <PasswordVaultModal
          passwords={state.passwords}
          showRevealButton={state.settings.showRevealPasswordButton}
          suggestStrongPasswords={state.settings.suggestStrongPasswords}
          promptDeviceAuth={state.settings.promptDeviceAuthBeforeFill}
          defaultOrigin={activeTab && !activeTab.isStartPage ? (() => { try { return new URL(activeTab.url).origin; } catch { return ''; } })() : ''}
          onClose={() => setPasswordsOpen(false)}
        />
      )}

      {overviewOpen && (
        <TabOverviewModal
          tabs={groupTabs}
          activeTabId={state.activeTabId}
          onSelect={(id) => window.safariAPI.activateTab(id)}
          onCloseTab={(id) => window.safariAPI.closeTab(id)}
          onNewTab={() => window.safariAPI.createTab()}
          onCloseModal={() => setOverviewOpen(false)}
        />
      )}

      {ghostCreateModalOpen && (
        <GhostAuthModal
          mode="create"
          title="Launch Sandboxed Ghost Window"
          subtitle="Create a one-time session password for this Ghost Window. It is stored only in memory and cleared when you exit."
          onSuccess={(pw) => {
            setGhostCreateModalOpen(false);
            window.safariAPI.openGhostWindow(pw);
          }}
          onCancel={() => setGhostCreateModalOpen(false)}
        />
      )}

      {printOpen && activeTab && (
        <PrintModal tabId={activeTab.id} onClose={() => setPrintOpen(false)} />
      )}

      {screenshotOpen && activeTab && (
        <ScreenshotModal tabId={activeTab.id} onClose={() => setScreenshotOpen(false)} />
      )}

      {searchTabsOpen && (
        <SearchTabsModal
          activeTabId={state.activeTabId}
          onSelectTab={(id) => window.safariAPI.activateTab(id)}
          onClose={() => setSearchTabsOpen(false)}
        />
      )}

      {(vaultLocked || vaultSettingsOpen) && (
        <VaultLockOverlay
          mode={vaultLocked ? 'locked' : 'settings'}
          onUnlocked={() => setVaultLocked(false)}
          onCloseSettings={() => setVaultSettingsOpen(false)}
        />
      )}

      {vaultAlert && (
        <VaultAlertBanner error={vaultAlert} onDismiss={() => setVaultAlert(null)} />
      )}

      {showIncursionModal && activeIncursion && activeTab && (
        <IncursionAlertModal
          incursion={activeIncursion}
          initialShowRequests={incursionInspectState.showRequests}
          onCloseWebsite={(blockDomain) => {
            setIncursionInspectState({ open: false, showRequests: false });
            window.safariAPI.closeIncursionWebsite(activeTab.id, blockDomain);
          }}
          onBlockDomain={(hostname) => {
            window.safariAPI.blockIncursionDomain(activeTab.id, hostname);
          }}
          onEscapeAdGate={() => {
            window.safariAPI.escapeAdGate(activeTab.id);
          }}
          onDismiss={() => {
            setIncursionInspectState({ open: false, showRequests: false });
            window.safariAPI.dismissIncursionPopup(activeTab.id);
          }}
        />
      )}

      {showEditionModal && state.systemSpecs && (
        <EditionSetupModal
          specs={state.systemSpecs}
          onSelectEdition={async (edition) => {
            await window.safariAPI.setAppEdition(edition);
          }}
        />
      )}

      {exitConfirmCount !== null && (
        <div
          className="modal-overlay"
          style={{ zIndex: 9999, backdropFilter: 'blur(14px)', background: 'rgba(10, 12, 20, 0.75)' }}
          onClick={() => setExitConfirmCount(null)}
        >
          <div className="modal-card" style={{ width: 440, padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>
              Close .BROWSER?
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              You have {exitConfirmCount} open tab{exitConfirmCount === 1 ? '' : 's'}. Do you want to close all tabs (and save them for next launch) or close only the current tab?
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="pill-btn"
                onClick={() => setExitConfirmCount(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  setExitConfirmCount(null);
                  window.safariAPI.confirmExitAction('close-tab');
                }}
              >
                Close Current Tab
              </button>
              <button
                type="button"
                className="pill-btn primary"
                style={{ background: '#ff453a', borderColor: '#ff453a' }}
                onClick={() => {
                  setExitConfirmCount(null);
                  window.safariAPI.confirmExitAction('close-all');
                }}
              >
                Close All &amp; Save
              </button>
            </div>
          </div>
        </div>
      )}

      {showRestorePrompt && state.restoreTabsPrompt && (
        <div
          className="modal-overlay"
          style={{ zIndex: 9996, backdropFilter: 'blur(14px)', background: 'rgba(10, 12, 20, 0.7)' }}
        >
          <div className="modal-card" style={{ width: 450, padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>
              Reload Previous Tabs?
            </h3>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              You had {state.restoreTabsPrompt.length} tab{state.restoreTabsPrompt.length === 1 ? '' : 's'} saved from your last session:
            </p>
            <div
              style={{
                maxHeight: 120,
                overflowY: 'auto',
                marginBottom: 14,
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--bg-subtle)',
                fontSize: 11.5,
                color: 'var(--text-primary)'
              }}
            >
              {state.restoreTabsPrompt.map((t, i) => (
                <div key={`${t.url}-${i}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 3 }}>
                  • {t.title || t.url}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="pill-btn"
                onClick={() => window.safariAPI.restoreSessionTabs(false)}
              >
                Dismiss
              </button>
              <button
                type="button"
                className="pill-btn primary"
                onClick={() => window.safariAPI.restoreSessionTabs(true)}
              >
                Reload Tabs
              </button>
            </div>
          </div>
        </div>
      )}

      {pdfPrompt && (
        <div
          className="glass-card"
          style={{
            position: 'fixed',
            bottom: 20,
            right: 24,
            zIndex: 85,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            boxShadow: 'var(--shadow-popover)'
          }}
        >
          <FileText size={16} color="var(--accent)" />
          <div style={{ fontSize: 12.5 }}>
            <strong>{pdfPrompt.filename}</strong> downloaded. Open inbuilt?
          </div>
          <button
            type="button"
            className="pill-btn primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5 }}
            onClick={() => {
              const fileUrl = 'file:///' + pdfPrompt.savePath.replace(/\\/g, '/');
              window.safariAPI.createTab({ url: fileUrl, activate: true });
              setPdfPrompt(null);
            }}
            title="Open PDF Inbuilt"
          >
            <FileText size={12} /> Open
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => window.safariAPI.showDownloadInFolder(pdfPrompt.savePath)}
            title="Show File Location"
          >
            <FolderOpen size={14} />
          </button>
          <button type="button" className="icon-btn" onClick={() => setPdfPrompt(null)} title="Dismiss">
            <X size={13} />
          </button>
        </div>
      )}

      {state.pendingTabRedirect && (() => {
        const req = state.pendingTabRedirect!;
        return (
          <div className="modal-backdrop" style={{ zIndex: 9500 }}>
            <div className="modal-panel glass-panel" style={{ maxWidth: 440, padding: 20, gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 15.5, fontWeight: 700 }}>Allow website to open a new tab?</div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    setAlwaysAllowRedirect(false);
                    window.safariAPI.resolveTabRedirectPermission(req.id, false);
                  }}
                  title="Deny"
                >
                  <X size={15} />
                </button>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                <strong>{req.sourceHost}</strong> is trying to open or redirect to another tab:
              </div>
              <div
                className="glass-card"
                style={{
                  padding: '9px 12px',
                  fontSize: 12,
                  wordBreak: 'break-all',
                  maxHeight: 84,
                  overflowY: 'auto'
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 2 }}>{req.targetHost}</div>
                <div style={{ color: 'var(--text-secondary)' }}>{req.targetUrl}</div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={alwaysAllowRedirect}
                  onChange={(e) => setAlwaysAllowRedirect(e.target.checked)}
                />
                <span>Always allow new tabs from <strong>{req.sourceHost}</strong> (this session)</span>
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => {
                    setAlwaysAllowRedirect(false);
                    window.safariAPI.resolveTabRedirectPermission(req.id, false);
                  }}
                >
                  Deny
                </button>
                <button
                  type="button"
                  className="pill-btn primary"
                  onClick={() => {
                    const remember = alwaysAllowRedirect;
                    setAlwaysAllowRedirect(false);
                    window.safariAPI.resolveTabRedirectPermission(req.id, true, remember);
                  }}
                >
                  Allow &amp; Open Tab
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {lockedProfileId && (() => {
        const lockedProfile = state.profiles.find((p) => p.id === lockedProfileId);
        const unlockedFallback = state.profiles.find((p) => !p.lockEnabled && p.id !== lockedProfileId);
        const lockoutUntil = lockedProfile?.lockoutUntil ?? 0;
        const isLockedOut = lockoutUntil > lockNowTs;
        const remainingSec = isLockedOut ? Math.ceil((lockoutUntil - lockNowTs) / 1000) : 0;
        const remMins = Math.floor(remainingSec / 60);
        const remSecs = remainingSec % 60;
        const remainingFormatted = `${remMins}m ${String(remSecs).padStart(2, '0')}s`;

        const handleUnlockSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          if (isLockedOut) return;
          if (!lockPinInput.trim()) {
            setLockError('Please enter your PIN or password.');
            return;
          }
          const res = await window.safariAPI.verifyProfileLock(lockedProfileId, lockPinInput, false);
          if (res.ok) {
            setLockedProfileId(null);
            setLockPinInput('');
            setLockError('');
            setLockNotice('');
            setLockForgotMode(false);
          } else {
            setLockError(res.message || 'Incorrect PIN or password.');
            setLockNotice('');
            setLockPinInput('');
          }
        };
        const handleBiometricUnlock = async () => {
          const res = await window.safariAPI.verifyProfileLock(lockedProfileId, '', true);
          if (res.ok) {
            setLockedProfileId(null);
            setLockPinInput('');
            setLockError('');
            setLockNotice('');
            setLockForgotMode(false);
          } else {
            setLockError(res.message || 'Biometric verification unavailable or cancelled — enter your PIN.');
          }
        };
        const handleSecurityResetSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!lockSecurityAnswer.trim() || !lockNewPin.trim()) {
            setLockError('Please enter your security answer and a new PIN.');
            return;
          }
          const res = await window.safariAPI.resetProfilePinWithSecurityAnswer(
            lockedProfileId,
            lockSecurityAnswer.trim(),
            lockNewPin.trim()
          );
          if (res.ok) {
            setLockSecurityAnswer('');
            setLockNewPin('');
            setLockForgotMode(false);
            setLockError('');
            setLockNotice('PIN reset! Enter your new PIN or use Biometric to login.');
          } else {
            setLockError(res.message || 'Incorrect security answer.');
          }
        };
        return (
          <div
            className="modal-overlay"
            style={{
              zIndex: 9999,
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
              background: 'rgba(10, 12, 20, 0.72)'
            }}
          >
            <div className="modal-card" style={{ width: 420, textAlign: 'center', padding: 24 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  background: lockedProfile?.color ? `${lockedProfile.color}22` : 'var(--accent-soft)',
                  border: `1.5px solid ${lockedProfile?.color || 'var(--accent)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px'
                }}
              >
                <Lock size={22} color={lockedProfile?.color || 'var(--accent)'} />
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
                {lockedProfile ? `${lockedProfile.name} is Locked` : 'Browser Locked'}
              </h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 14, lineHeight: 1.5 }}>
                {lockForgotMode
                  ? 'Answer your profile security question to reset your PIN.'
                  : 'Enter your PIN or use Biometric authentication to unlock .BROWSER for this user.'}
              </p>

              {isLockedOut && !lockForgotMode && (
                <div
                  style={{
                    fontSize: 12,
                    color: '#ff453a',
                    background: 'rgba(255, 69, 58, 0.12)',
                    border: '1px solid rgba(255, 69, 58, 0.3)',
                    borderRadius: 8,
                    padding: '8px 10px',
                    marginBottom: 12
                  }}
                >
                  {lockedProfile?.lockoutDurationMinutes === 30
                    ? `Account blocked for 30 minutes due to consecutive failures. Try again in ${remainingFormatted}.`
                    : `Account locked for 10 minutes due to multiple wrong PINs. Try again in ${remainingFormatted}.`}
                </div>
              )}

              {!lockForgotMode ? (
                <form onSubmit={handleUnlockSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      autoFocus
                      disabled={isLockedOut}
                      type={showLockPin ? 'text' : 'password'}
                      placeholder={isLockedOut ? `Locked (${remainingFormatted})` : 'Enter PIN or password...'}
                      value={lockPinInput}
                      onChange={(e) => {
                        setLockPinInput(e.target.value);
                        setLockError('');
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 36px 9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-url-bar)',
                        fontSize: 14,
                        textAlign: 'center',
                        opacity: isLockedOut ? 0.55 : 1
                      }}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setShowLockPin((v) => !v)}
                      title={showLockPin ? 'Hide password' : 'Show password'}
                      style={{ position: 'absolute', right: 6 }}
                    >
                      {showLockPin ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  {lockNotice && <div style={{ fontSize: 12, color: '#30d158' }}>{lockNotice}</div>}
                  {lockError && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{lockError}</div>}

                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button type="submit" className="pill-btn primary" style={{ flex: 1 }} disabled={isLockedOut}>
                      Unlock Browser
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      onClick={handleBiometricUnlock}
                      title="Unlock with Biometric"
                    >
                      <Fingerprint size={14} /> Biometric
                    </button>
                  </div>

                  {lockedProfile?.securityQuestion && !isLockedOut && (
                    <button
                      type="button"
                      style={{
                        marginTop: 4,
                        background: 'none',
                        border: 'none',
                        color: 'var(--accent)',
                        fontSize: 12,
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                      onClick={() => {
                        setLockForgotMode(true);
                        setLockError('');
                        setLockNotice('');
                      }}
                    >
                      Forgot PIN? Answer Security Question
                    </button>
                  )}
                </form>
              ) : (
                <form onSubmit={handleSecurityResetSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                    {lockedProfile?.securityQuestion}
                  </div>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      autoFocus
                      type={showLockSecurityAnswer ? 'text' : 'password'}
                      placeholder="Enter security answer..."
                      value={lockSecurityAnswer}
                      onChange={(e) => {
                        setLockSecurityAnswer(e.target.value);
                        setLockError('');
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 36px 9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-url-bar)',
                        fontSize: 13.5
                      }}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setShowLockSecurityAnswer((v) => !v)}
                      title={showLockSecurityAnswer ? 'Hide answer' : 'Show answer'}
                      style={{ position: 'absolute', right: 6 }}
                    >
                      {showLockSecurityAnswer ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type={showLockNewPin ? 'text' : 'password'}
                      placeholder="Enter new PIN..."
                      value={lockNewPin}
                      onChange={(e) => {
                        setLockNewPin(e.target.value);
                        setLockError('');
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 36px 9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-url-bar)',
                        fontSize: 13.5
                      }}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setShowLockNewPin((v) => !v)}
                      title={showLockNewPin ? 'Hide PIN' : 'Show PIN'}
                      style={{ position: 'absolute', right: 6 }}
                    >
                      {showLockNewPin ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  {lockError && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{lockError}</div>}

                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button type="submit" className="pill-btn primary" style={{ flex: 1 }}>
                      Verify & Reset PIN
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => {
                        setLockForgotMode(false);
                        setLockError('');
                      }}
                    >
                      Back
                    </button>
                  </div>
                </form>
              )}

              {unlockedFallback && (
                <button
                  type="button"
                  style={{
                    marginTop: 14,
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    fontSize: 12,
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                  onClick={() => handleSwitchProfile(unlockedFallback.id)}
                >
                  Switch to {unlockedFallback.name}
                </button>
              )}
            </div>
          </div>
        );
      })()}
      {state.screenTimeLocked && (
        <div
          className="modal-overlay"
          style={{
            zIndex: 10000,
            backdropFilter: 'blur(22px)',
            WebkitBackdropFilter: 'blur(22px)',
            background: 'rgba(10, 12, 20, 0.88)'
          }}
        >
          <div className="modal-card" style={{ width: 460, padding: 26, textAlign: 'center' }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 19, fontWeight: 700, color: '#ff9f0a' }}>
              Screen Time Limit Reached ({state.screenTimeLocked.childName})
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.55, color: 'var(--text-primary)' }}>
              {state.screenTimeLocked.message}
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                type="password"
                value={screenTimePin}
                onChange={(e) => setScreenTimePin(e.target.value)}
                placeholder="Parent Password to add +30m..."
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-url-bar)',
                  color: 'var(--text-primary)',
                  fontSize: 13
                }}
              />
              <button
                type="button"
                className="pill-btn primary"
                onClick={async () => {
                  setScreenTimeErr('');
                  const res = await window.safariAPI.familyUnlockScreenTime(screenTimePin, false, 30);
                  if (res.ok) setScreenTimePin('');
                  else setScreenTimeErr(res.error || 'Incorrect Parent Password.');
                }}
              >
                +30m Unlock
              </button>
              {state.familySafety?.parentBiometricEnabled && (
                <button
                  type="button"
                  className="pill-btn"
                  onClick={async () => {
                    setScreenTimeErr('');
                    const res = await window.safariAPI.familyUnlockScreenTime('', true, 30);
                    if (!res.ok) setScreenTimeErr(res.error || 'Fingerprint verification failed.');
                  }}
                >
                  Fingerprint
                </button>
              )}
            </div>
            {screenTimeErr && <div style={{ fontSize: 12, color: '#ff453a' }}>{screenTimeErr}</div>}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
