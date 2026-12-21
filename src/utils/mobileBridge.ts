import { BrowserStateSnapshot, TabInfo } from '../../shared/types';

const STORAGE_KEY = 'dot_browser_mobile_state_v1';

function createInitialMobileState(): BrowserStateSnapshot {
  const startTab: TabInfo = {
    id: 'mobile-tab-1',
    groupId: 'default',
    containerId: 'container-main',
    title: 'Start Page',
    url: 'safari://start',
    isLoading: false,
    canGoBack: false,
    canGoForward: false,
    isPinned: false,
    isPrivate: false,
    isMuted: false,
    isAudible: false,
    isStartPage: true,
    isHttps: true,
    trackersBlocked: 0,
    readerAvailable: false,
    lastActiveAt: Date.now()
  };

  return {
    tabs: [startTab],
    groups: [{ id: 'default', name: 'Personal', color: 'blue', isPrivate: false }],
    containers: [
      { id: 'container-main', name: 'Default', color: 'blue', autoShutMinutes: null, lastActivityAt: Date.now() }
    ],
    profiles: [{ id: 'profile-personal', name: 'Personal', color: 'blue', blockedWebsites: [] }],
    activeTabId: startTab.id,
    activeGroupId: 'default',
    activeContainerId: 'container-main',
    bookmarks: [
      {
        id: 'bm-ddg',
        title: 'DuckDuckGo',
        url: 'https://duckduckgo.com',
        folder: 'Favorites',
        createdAt: Date.now()
      }
    ],
    readingList: [],
    history: [],
    downloads: [],
    privacyStats: { totalTrackersBlocked: 0, httpsUpgrades: 0, blockedDomains: {} },
    sitePermissions: {},
    passwords: [],
    paymentMethods: [],
    addresses: [],
    frequentSearches: [],
    hasGhostPin: false,
    hasGeminiApiKey: false,
    researchFolders: [{ id: 'rf-default', name: 'Research Notes', clips: [], createdAt: Date.now() }],
    offlinePages: [],
    systemSpecs: {
      totalRamGb: 4,
      freeRamGb: 2,
      cpuCores: navigator.hardwareConcurrency || 4,
      cpuModel: 'Android Mobile SoC',
      freeDiskGb: 16,
      totalDiskGb: 64,
      tier: 'mid',
      recommendedEdition: 'minimal',
      activeEdition: 'minimal',
      editionChosen: true,
      limits: {
        maxActiveTabsInRam: 4,
        tabSleepMs: 90_000,
        disableMeshBackground: true,
        disableGlassBlur: true,
        disableWallpapers: true,
        disableSplitView: true,
        maxHistoryEntries: 150,
        maxOfflinePages: 20
      }
    },
    settings: {
      tabBarStyle: 'compact',
      theme: 'dark',
      searchEngine: 'duckduckgo',
      httpsOnly: true,
      trackerBlocking: true,
      scamDetectorEnabled: true,
      incursionShieldEnabled: true,
      adGhostEnabled: true,
      showFavoritesBar: true,
      showFavoritesOnStart: true,
      showPrivacyReportOnStart: false,
      showReadingListOnStart: false,
      wallpaperId: 'aurora',
      glassIntensity: 0,
      activeProfileId: 'profile-personal',
      performanceMode: 'eco',
      showToolbarShortcuts: false,
      toolbarShortcutOrder: ['reader', 'history', 'performance'],
      disableWebsiteAnimations: true,
      siteSignInPrompt: false,
      autoFillCredentials: false,
      externalLinkBehavior: 'new-tab',
      askToSavePasswords: false,
      autoUpgradePasswords: false,
      savePaymentMethods: false,
      saveAddresses: false,
      autoFillPasswords: false,
      suggestPasskeys: false,
      promptDeviceAuthBeforeFill: false,
      showRevealPasswordButton: true,
      suggestStrongPasswords: true,
      trackingPreventionLevel: 'strict',
      typoProtection: true,
      clearOnCloseGhost: false,
      enablePrivateIp: false,
      sendDoNotTrack: true,
      familySafetyMode: 'off',
      ghostMode: false,
      decoyTemplate: 'notes',
      decoyUrl: 'https://en.wikipedia.org/wiki/Main_Page',
      pageColorMode: 'system',
      fontFamily: 'Roboto',
      fontSize: 16,
      preferredLanguage: 'en',
      offlineTranslationEnabled: false,
      downloadedLanguages: [],
      askDownloadLocation: false,
      highVisibilityFocusOutline: false,
      defaultPageZoom: 1,
      showMiniSelectionMenu: false,
      startupBoost: false,
      continueBackgroundRunning: false,
      graphicsAcceleration: true,
      enhanceVideos: false,
      autoCheckUpdates: false,
      downloadUpdatesOnMetered: false,
      updateWhenIdle: false,
      searchSuggestionsEnabled: true,
      pinnedMainShortcuts: ['ghost', 'screenshot', 'performance', 'translate'],
      spotlightEnabled: true,
      spotlightSuggestionsEnabled: true,
      sessionRestoreMode: 'off',
      closeBehavior: 'quit',
      appEdition: 'minimal',
      editionChosen: true
    }
  };
}

/**
 * Installs a lightweight localStorage-backed safariAPI shim when running
 * inside Android WebView / Capacitor (outside Electron).
 */
export function installMobileWebBridge(): void {
  const win = window as unknown as Record<string, unknown>;
  if (win.safariAPI) return;
  win.__RETINA_MOBILE_BRIDGE__ = true;

  let state: BrowserStateSnapshot;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    state = saved ? (JSON.parse(saved) as BrowserStateSnapshot) : createInitialMobileState();
  } catch {
    state = createInitialMobileState();
  }

  const listeners = new Set<(snap: BrowserStateSnapshot) => void>();
  const emit = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
    for (const cb of listeners) cb(state);
  };

  const normalizeInputUrl = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'safari://start') return 'safari://start';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-z0-9-]+\.[a-z]{2,}/i.test(trimmed) && !trimmed.includes(' ')) {
      return `https://${trimmed}`;
    }
    return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
  };

  const handlers: Record<string, (...args: unknown[]) => unknown> = {
    getInitialState: async () => state,
    onStateChange: (cb: unknown) => {
      const fn = cb as (snap: BrowserStateSnapshot) => void;
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onFindResult: () => () => {},
    onOpenSettingsFromMenu: () => () => {},
    onShowShortcutToast: () => () => {},
    onConfirmExit: () => () => {},
    onShortcut: () => () => {},
    setLayoutMetrics: () => {},
    getAboutInfo: async () => ({
      appVersion: '2.1.1-android',
      electronVersion: 'Capacitor Android',
      chromiumVersion: navigator.userAgent,
      nodeVersion: 'Mobile',
      v8Version: 'V8',
      platform: 'android',
      arch: 'arm64'
    }),
    getSystemSpecs: async () => state.systemSpecs,
    setAppEdition: async (edition: unknown) => {
      state = {
        ...state,
        settings: { ...state.settings, appEdition: edition as 'full' | 'minimal', editionChosen: true }
      };
      emit();
      return state.systemSpecs;
    },
    navigateTab: async (tabId: unknown, rawUrl: unknown) => {
      const target = normalizeInputUrl(String(rawUrl || ''));
      const isStart = target === 'safari://start';
      const id = String(tabId || state.activeTabId);
      state = {
        ...state,
        tabs: state.tabs.map((t) =>
          t.id === id
            ? {
                ...t,
                url: target,
                title: isStart ? 'Start Page' : target.replace(/^https?:\/\//i, ''),
                isStartPage: isStart,
                isHttps: target.startsWith('https://'),
                lastActiveAt: Date.now()
              }
            : t
        ),
        history:
          !isStart && target.startsWith('http')
            ? [{ id: `hist-${Date.now()}`, title: target, url: target, visitedAt: Date.now() }, ...state.history].slice(0, 150)
            : state.history
      };
      emit();
    },
    createTab: async (opts?: unknown) => {
      const o = (opts as { url?: string; groupId?: string; containerId?: string; pinned?: boolean; activate?: boolean }) || {};
      const target = normalizeInputUrl(o.url || 'safari://start');
      const isStart = target === 'safari://start';
      const newTab: TabInfo = {
        id: `mobile-tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        groupId: o.groupId || state.activeGroupId,
        containerId: o.containerId || state.activeContainerId,
        title: isStart ? 'Start Page' : target.replace(/^https?:\/\//i, ''),
        url: target,
        isLoading: false,
        canGoBack: false,
        canGoForward: false,
        isPinned: Boolean(o.pinned),
        pinnedUrl: o.pinned && !isStart ? target : undefined,
        isPrivate: false,
        isMuted: false,
        isAudible: false,
        isStartPage: isStart,
        isHttps: target.startsWith('https://'),
        trackersBlocked: 0,
        readerAvailable: false,
        lastActiveAt: Date.now()
      };
      state = {
        ...state,
        tabs: [...state.tabs, newTab],
        activeTabId: o.activate === false ? state.activeTabId : newTab.id
      };
      emit();
    },
    closeTab: async (tabId: unknown) => {
      const id = String(tabId || '');
      const remaining = state.tabs.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fallback = createInitialMobileState().tabs[0];
        state = { ...state, tabs: [fallback], activeTabId: fallback.id };
      } else {
        state = {
          ...state,
          tabs: remaining,
          activeTabId: state.activeTabId === id ? remaining[remaining.length - 1].id : state.activeTabId
        };
      }
      emit();
    },
    activateTab: async (tabId: unknown) => {
      const id = String(tabId || '');
      if (state.tabs.some((t) => t.id === id)) {
        state = { ...state, activeTabId: id };
        emit();
      }
    },
    togglePinTab: async (tabId: unknown) => {
      const id = String(tabId || '');
      state = {
        ...state,
        tabs: state.tabs.map((t) =>
          t.id === id
            ? { ...t, isPinned: !t.isPinned, pinnedUrl: !t.isPinned ? t.url : undefined }
            : t
        )
      };
      emit();
    },
    addBookmark: async (title: unknown, url: unknown, folder?: unknown) => {
      const bm = {
        id: `bm-${Date.now()}`,
        title: String(title || url),
        url: String(url || ''),
        folder: String(folder || 'Favorites'),
        createdAt: Date.now()
      };
      state = { ...state, bookmarks: [bm, ...state.bookmarks] };
      emit();
    },
    removeBookmark: async (id: unknown) => {
      state = { ...state, bookmarks: state.bookmarks.filter((b) => b.id !== String(id)) };
      emit();
    },
    updateSettings: async (patch: unknown) => {
      state = { ...state, settings: { ...state.settings, ...(patch as Record<string, unknown>) } };
      emit();
      return state.settings;
    },
    checkForUpdates: async () => ({
      upToDate: true,
      latestVersion: '2.1.1-android',
      checkedAt: Date.now()
    }),
    getSearchSuggestions: async () => [],
    listPrinters: async () => [],
    minimizeWindow: () => {},
    maximizeWindow: () => {},
    closeWindow: () => {}
  };

  win.safariAPI = new Proxy(handlers, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (/^on[A-Z]/.test(prop)) return () => () => {};
      return async () => undefined;
    }
  });
}
