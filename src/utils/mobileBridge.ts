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
      searchSuggestionsEnabled: true,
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
    setLayoutMetrics: () => {},
    getAboutInfo: async () => ({
      appVersion: '0.2.0-android',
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
    navigateTab: async (_tabId: unknown, rawUrl: unknown) => {
      const target = normalizeInputUrl(String(rawUrl || ''));
      if (target !== 'safari://start') {
        window.open(target, '_blank', 'noopener,noreferrer');
      }
    },
    createTab: async (opts?: unknown) => {
      const o = (opts as { url?: string }) || {};
      if (o.url && o.url !== 'safari://start') {
        window.open(normalizeInputUrl(o.url), '_blank', 'noopener,noreferrer');
      }
    },
    updateSettings: async (patch: unknown) => {
      state = { ...state, settings: { ...state.settings, ...(patch as Record<string, unknown>) } };
      emit();
      return state.settings;
    },
    getSearchSuggestions: async () => [],
    listPrinters: async () => [],
    minimizeWindow: () => {},
    maximizeWindow: () => {},
    closeWindow: () => {}
  };

  win.safariAPI = new Proxy(handlers, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      return async () => undefined;
    }
  });
}
