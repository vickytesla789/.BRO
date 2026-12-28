import {
  app,
  BaseWindow,
  BrowserWindow,
  crashReporter,
  dialog,
  ipcMain,
  Menu,
  powerMonitor,
  safeStorage,
  session,
  shell,
  systemPreferences,
  WebContentsView
} from 'electron';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  AISummaryResult,
  AppEdition,
  BookmarkItem,
  BrowserSettings,
  BrowserStateSnapshot,
  ClearDataRequest,
  DownloadItem,
  DynamicNotificationItem,
  FamilyChildProfile,
  FamilyRole,
  FullPageSliceResult,
  LayoutMetrics,
  MediaEngineConfig,
  PendingTabRedirectRequest,
  PrinterOption,
  PrintJobOptions,
  ReaderArticle,
  SavedSessionTab,
  ScamRiskAlert,
  SearchEngineId,
  SitePermissionEntry,
  TabContainer,
  TabGroup,
  TabGroupColor,
  TabIncursionState,
  TabInfo,
  TabSearchResult,
  UpdateStatusState
} from '../shared/types';
import { EncryptedChatStub } from './chatStub';
import { GhostWindowManager } from './ghostManager';
import {
  analyzePostLoadDomRisk,
  analyzeUrlRisk,
  attachSessionSecurity,
  isTrackerDomain,
  SecurityHooks
} from './security';
import {
  AD_GHOST_CSS,
  buildInitialIncursionState,
  getIncursionAndAdGhostScript,
  isPopupAdDomain,
  recordIncursionRequest
} from './incursionGuard';
import {
  getYouTubeAdBlockScript,
  isYouTubeHost,
  YOUTUBE_AD_CSS
} from './youtubeAdBlocker';
import { DynamicIslandManager } from './dynamicIsland';
import { ShortcutsOverlayManager } from './shortcutsOverlay';
import { SpotlightOverlayManager } from './spotlightOverlay';
import { FamilyLanSyncManager } from './familyLanSync';
import {
  DEFAULT_MEDIA_ENGINE,
  getMediaEngineCSS,
  getMediaEngineScript
} from './mediaEngine';
import { KattabommanEngine } from './kattabommanEngine';
import { DiscoveryManager, SignalingMode, SignalingEnvelope, WanSignalingConfig } from './network/discoveryManager';
import { PeerIdentityManager } from './network/peerIdentity';
import {
  getEditionSettingsPatch,
  getSystemSpecsProfile,
  readInstallerEditionFlag
} from './systemProfile';
import { assertTrustedSender, installRuntimeSecurityGuard } from './runtimeGuard';
import { BrowserStore } from './store';
import { autoUpdater } from 'electron-updater';

interface ManagedTab {
  info: TabInfo;
  view: WebContentsView | null;
  isGhost?: boolean;
}

const SEARCH_URLS: Record<SearchEngineId, string> = {
  duckduckgo: 'https://duckduckgo.com/?q=',
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  ecosia: 'https://www.ecosia.org/search?q='
};

let mainWindow: BrowserWindow | null = null;
let chromeView: BrowserWindow | null = null;
let store: BrowserStore;
let securityEngine: KattabommanEngine;
let peerIdentity: PeerIdentityManager;
let discoveryManager: DiscoveryManager;
let dynamicIsland: DynamicIslandManager | null = null;
let shortcutsOverlay: ShortcutsOverlayManager | null = null;
let spotlightOverlay: SpotlightOverlayManager | null = null;
let familyLanSync: FamilyLanSyncManager | null = null;
let fullscreenTabId: string | null = null;
let allowAppClose = false;
let sessionRestoreTabs: SavedSessionTab[] = [];
let chatStub: EncryptedChatStub;
let ghostManager: GhostWindowManager;

const tabs = new Map<string, ManagedTab>();
const tabOrder: string[] = [];
const closedTabsStack: Array<{ url: string; title: string; groupId: string }> = [];
let groups: TabGroup[] = [];
let containers: TabContainer[] = [
  {
    id: 'container-main',
    name: 'Main Container',
    color: 'blue',
    autoShutMinutes: null,
    lastActivityAt: Date.now()
  }
];
let activeTabId = '';
let splitTabId: string | null = null;
let splitLeftTabId: string | null = null;
let splitRatio = 0.5;
let activeGroupId = 'default';
let activeContainerId = 'container-main';
let downloads: DownloadItem[] = [];
const attachedViews = new Set<WebContentsView>();
const tabTextSnippets = new Map<string, string>();
const zapperActiveTabs = new Set<string>();
const tabRedirectCounts = new Map<string, number>();
const tabScamRisks = new Map<string, ScamRiskAlert>();
const tabIncursionStates = new Map<string, TabIncursionState>();
const tabPopupTimestamps = new Map<string, number[]>();
let decoyView: WebContentsView | null = null;
let isDecoyViewActive = false;
let isReaderModeActive = false;
let sleepTimer: NodeJS.Timeout | null = null;
let containerTimer: NodeJS.Timeout | null = null;
const TAB_SLEEP_MS = 10 * 60 * 1000;
const CHROME_VERSION = process.versions.chrome || '136.0.0.0';
const CHROME_MAJOR = CHROME_VERSION.split('.')[0] || '136';
const DESKTOP_CHROME_UA =
  process.platform === 'darwin'
    ? `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`
    : process.platform === 'linux'
      ? `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`
      : `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;

app.userAgentFallback = DESKTOP_CHROME_UA;
const FIREFOX_AUTH_UA =
  process.platform === 'darwin'
    ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:136.0) Gecko/20100101 Firefox/136.0'
    : process.platform === 'linux'
      ? 'Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0'
      : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0';
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const DISABLE_ANIMATIONS_CSS = `
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
`;
const HIGH_VISIBILITY_FOCUS_CSS = `
  *:focus, *:focus-visible {
    outline: 3px solid #ff9f0a !important;
    outline-offset: 2px !important;
    box-shadow: 0 0 0 5px rgba(255, 159, 10, 0.35) !important;
  }
`;
const ENHANCE_VIDEOS_CSS = `
  video {
    filter: contrast(1.06) saturate(1.08) brightness(1.02) !important;
    image-rendering: high-quality;
  }
`;

function injectMiniSelectionMenu(wc: Electron.WebContents, defaultLang: string): void {
  const safeLang = (defaultLang || 'en').replace(/[^a-zA-Z-]/g, '');
  wc.executeJavaScript(`
    (() => {
      if (window.__retinaMiniMenuInstalled) return;
      window.__retinaMiniMenuInstalled = true;
      const host = document.createElement('div');
      host.id = '__retina-mini-menu-host';
      host.style.cssText = 'position:fixed;z-index:2147483647;display:none;pointer-events:auto;';
      const shadow = host.attachShadow({ mode: 'open' });
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;align-items:center;gap:4px;padding:5px 8px;border-radius:10px;background:rgba(24,26,34,0.92);backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,0.2);box-shadow:0 10px 28px rgba(0,0,0,0.45);font-family:system-ui,sans-serif;font-size:12px;color:#fff;';
      const actions = [
        { id: 'copy', label: 'Copy' },
        { id: 'search', label: 'Search' },
        { id: 'print', label: 'Print' },
        { id: 'translate', label: 'Translate' },
        { id: 'visual', label: 'Visual Search' },
        { id: 'inspect', label: 'Inspect' }
      ];
      let lastText = '';
      let lastX = 0;
      let lastY = 0;
      for (const act of actions) {
        const btn = document.createElement('button');
        btn.textContent = act.label;
        btn.style.cssText = 'background:rgba(255,255,255,0.1);color:#fff;border:none;border-radius:6px;padding:4px 8px;cursor:pointer;font-size:11.5px;font-weight:500;';
        btn.onmouseenter = () => { btn.style.background = 'rgba(56,152,255,0.65)'; };
        btn.onmouseleave = () => { btn.style.background = 'rgba(255,255,255,0.1)'; };
        btn.onclick = (ev) => {
          ev.stopPropagation();
          if (act.id === 'copy') {
            navigator.clipboard?.writeText(lastText).catch(() => document.execCommand('copy'));
          } else if (act.id === 'search') {
            window.open('https://duckduckgo.com/?q=' + encodeURIComponent(lastText), '_blank');
          } else if (act.id === 'print') {
            window.print();
          } else if (act.id === 'translate') {
            window.open('https://translate.google.com/?sl=auto&tl=${safeLang}&text=' + encodeURIComponent(lastText), '_blank');
          } else if (act.id === 'visual') {
            window.open('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(lastText), '_blank');
          } else if (act.id === 'inspect') {
            console.debug('__RETINA_INSPECT__:' + Math.round(lastX) + ':' + Math.round(lastY));
          }
          host.style.display = 'none';
        };
        bar.appendChild(btn);
      }
      shadow.appendChild(bar);
      document.documentElement.appendChild(host);
      document.addEventListener('mouseup', (e) => {
        if (e.target === host) return;
        setTimeout(() => {
          const sel = window.getSelection()?.toString().trim() || '';
          if (!sel) {
            host.style.display = 'none';
            return;
          }
          lastText = sel;
          lastX = e.clientX;
          lastY = e.clientY;
          host.style.left = Math.max(8, Math.min(window.innerWidth - 360, e.clientX - 100)) + 'px';
          host.style.top = Math.max(8, e.clientY - 46) + 'px';
          host.style.display = 'block';
        }, 15);
      });
      document.addEventListener('mousedown', (e) => {
        if (e.target !== host) host.style.display = 'none';
      });
    })();
  `).catch(() => {});
}

app.commandLine.appendSwitch('renderer-process-limit', '4');
app.commandLine.appendSwitch('disk-cache-size', '104857600');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-accessibility');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('enable-quic');
app.commandLine.appendSwitch('enable-gpu-rasterization');

let layoutMetrics: LayoutMetrics = {
  topBarHeight: 92,
  sidebarWidth: 0,
  chatDrawerWidth: 0,
  hasOverlay: false
};

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

const TYPO_DOMAIN_FIXES: Record<string, string> = {
  'gogle.com': 'google.com',
  'googel.com': 'google.com',
  'githbu.com': 'github.com',
  'facebok.com': 'facebook.com',
  'youtub.com': 'youtube.com',
  'amazn.com': 'amazon.com',
  'wikpedia.org': 'wikipedia.org'
};

function resolveUserInputToUrl(input: string, settings: BrowserSettings): string {
  const trimmed = input.trim();
  if (!trimmed || trimmed === 'safari://start') {
    return 'safari://start';
  }
  if (/^(https?|file):\/\//i.test(trimmed)) {
    return trimmed;
  }
  // Looks like a domain/host (e.g. apple.com, localhost:3000)
  if (!/\s/.test(trimmed) && (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(:\d+)?(\/.*)?$/.test(trimmed) || /^localhost(:\d+)?(\/.*)?$/i.test(trimmed))) {
    let hostInput = trimmed;
    if (settings.typoProtection) {
      const lower = trimmed.toLowerCase();
      for (const [typo, fixed] of Object.entries(TYPO_DOMAIN_FIXES)) {
        if (lower === typo || lower.startsWith(typo + '/')) {
          hostInput = fixed + trimmed.slice(typo.length);
          break;
        }
      }
    }
    const isLocal = /^localhost/i.test(hostInput) || /^127\.0\.0\.1/.test(hostInput);
    const scheme = isLocal || !settings.httpsOnly ? 'http://' : 'https://';
    return scheme + hostInput;
  }
  return SEARCH_URLS[settings.searchEngine] + encodeURIComponent(trimmed);
}

let visitedHostsCacheLen = -1;
let visitedHostsCacheTopUrl = '';
const visitedHostsCache = new Set<string>();

function getVisitedHostsSet(): Set<string> {
  const hist = store.getData().history;
  const topUrl = hist[0]?.url ?? '';
  if (hist.length !== visitedHostsCacheLen || topUrl !== visitedHostsCacheTopUrl) {
    visitedHostsCache.clear();
    for (const h of hist) {
      try {
        visitedHostsCache.add(new URL(h.url).hostname.toLowerCase());
      } catch {
        // Ignore invalid URL
      }
    }
    visitedHostsCacheLen = hist.length;
    visitedHostsCacheTopUrl = topUrl;
  }
  return visitedHostsCache;
}

function getSecurityHooks(): SecurityHooks {
  return {
    getSettings: () => store.getData().settings,
    getSitePermissions: (origin: string) => store.getData().sitePermissions[origin],
    hasVisitedDomain: (trackerDomain: string) => {
      const hosts = getVisitedHostsSet();
      if (hosts.has(trackerDomain)) return true;
      for (const host of hosts) {
        if (host.endsWith('.' + trackerDomain)) return true;
      }
      return false;
    },
    onTrackerBlocked: (webContentsId, domain) => {
      store.recordTrackerBlocked(domain);
      if (webContentsId !== undefined) {
        for (const tab of tabs.values()) {
          if (tab.view && tab.view.webContents.id === webContentsId) {
            tab.info.trackersBlocked += 1;
            break;
          }
        }
      }
      scheduleStatsBroadcast();
    },
    onHttpsUpgrade: () => {
      store.recordHttpsUpgrade();
    },
    onIncursionDetected: (webContentsId, payload) => {
      if (webContentsId === undefined) return;
      for (const tab of tabs.values()) {
        if (tab.view && tab.view.webContents.id === webContentsId) {
          let pageHost = '';
          try {
            pageHost = new URL(tab.info.url).hostname.replace(/^www\./, '');
          } catch {
            pageHost = payload.hostname;
          }
          const updated = recordIncursionRequest(tabIncursionStates.get(tab.info.id), tab.info.id, pageHost, {
            url: payload.url,
            hostname: payload.hostname,
            method: payload.method,
            resourceType: payload.resourceType,
            category: payload.category,
            reason: payload.reason,
            action: payload.action,
            severity: payload.severity
          });
          tabIncursionStates.set(tab.info.id, updated);
          if (payload.severity === 'critical') {
            dynamicIsland?.show({
              id: `inc-${Date.now()}`,
              title: updated.title,
              body: payload.reason,
              source: pageHost || payload.hostname,
              tabId: tab.info.id,
              kind: 'security',
              createdAt: Date.now()
            });
          }
          broadcastState();
          break;
        }
      }
    }
  };
}

function configureDownloadHandling(targetSession: Electron.Session): void {
  if ((targetSession as unknown as { __veloceDownloads?: boolean }).__veloceDownloads) return;
  (targetSession as unknown as { __veloceDownloads?: boolean }).__veloceDownloads = true;

  targetSession.on('will-download', (_event, item) => {
    const id = makeId('dl');
    const settings = store.getData().settings;
    if (!settings.askDownloadLocation) {
      const baseDir =
        settings.defaultDownloadPath && fs.existsSync(settings.defaultDownloadPath)
          ? settings.defaultDownloadPath
          : app.getPath('downloads');
      item.setSavePath(path.join(baseDir, item.getFilename()));
    }
    const dl: DownloadItem = {
      id,
      filename: item.getFilename(),
      url: item.getURL(),
      savePath: item.getSavePath(),
      receivedBytes: 0,
      totalBytes: item.getTotalBytes(),
      state: 'progressing',
      startedAt: Date.now()
    };
    downloads.unshift(dl);
    if (downloads.length > 50) downloads = downloads.slice(0, 50);
    broadcastState();

    item.on('updated', (_e, state) => {
      dl.receivedBytes = item.getReceivedBytes();
      dl.totalBytes = item.getTotalBytes();
      dl.savePath = item.getSavePath();
      dl.state = state === 'interrupted' ? 'interrupted' : 'progressing';
      broadcastState();
    });

    item.once('done', (_e, state) => {
      dl.receivedBytes = item.getReceivedBytes();
      dl.totalBytes = item.getTotalBytes();
      dl.savePath = item.getSavePath();
      dl.state = state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'interrupted';
      broadcastState();
    });
  });
}

function getSessionForTab(groupId: string, containerId: string): Electron.Session {
  if (store.getData().settings.ghostMode) {
    const ghostSession = session.fromPartition('ghost-ephemeral', { cache: false });
    ghostSession.setUserAgent(DESKTOP_CHROME_UA);
    attachSessionSecurity(ghostSession, getSecurityHooks());
    configureDownloadHandling(ghostSession);
    return ghostSession;
  }
  const group = groups.find((g) => g.id === groupId);
  if (group?.isPrivate) {
    const privSession = session.fromPartition(`private-${groupId}`, { cache: false });
    privSession.setUserAgent(DESKTOP_CHROME_UA);
    attachSessionSecurity(privSession, getSecurityHooks());
    configureDownloadHandling(privSession);
    return privSession;
  }
  const container = containers.find((c) => c.id === containerId);
  const profileId = store.getData().settings.activeProfileId || 'profile-personal';
  const isTemp = container && container.autoShutMinutes !== null;
  const partition = isTemp
    ? `temp-container-${containerId}`
    : `persist:${profileId}-${containerId}`;
  const sess = isTemp
    ? session.fromPartition(partition, { cache: false })
    : session.fromPartition(partition);
  sess.setUserAgent(DESKTOP_CHROME_UA);
  attachSessionSecurity(sess, getSecurityHooks());
  configureDownloadHandling(sess);
  return sess;
}

let lastSentWallpaperDataUrl = '';

function getSnapshot(allowWallpaperCache = false): BrowserStateSnapshot {
  const persisted = store.getData();
  let settingsOut = persisted.settings;
  const wp = persisted.settings.customWallpaperDataUrl;
  if (allowWallpaperCache && wp && wp.length > 65536 && wp === lastSentWallpaperDataUrl) {
    settingsOut = { ...persisted.settings, customWallpaperDataUrl: '__RETINA_WALLPAPER_CACHED__' };
  } else if (wp && wp.length > 65536) {
    lastSentWallpaperDataUrl = wp;
  } else {
    lastSentWallpaperDataUrl = '';
  }
  const orderedTabs = tabOrder
    .map((id): TabInfo | undefined => {
      const info = tabs.get(id)?.info;
      if (!info) return undefined;
      return {
        ...info,
        zapperActive: zapperActiveTabs.has(id),
        hiddenElementsCount: info.isStartPage ? 0 : store.getHiddenSelectors(info.url).length,
        scamRisk: tabScamRisks.get(id) ?? null,
        incursionState: tabIncursionStates.get(id) ?? null
      };
    })
    .filter((t): t is TabInfo => Boolean(t));

  return {
    tabs: orderedTabs,
    groups,
    containers,
    profiles: persisted.profiles,
    activeTabId,
    splitTabId,
    splitLeftTabId,
    splitRatio,
    activeGroupId,
    activeContainerId,
    bookmarks: persisted.bookmarks,
    readingList: persisted.readingList,
    history: persisted.history,
    downloads,
    privacyStats: persisted.privacyStats,
    sitePermissions: persisted.sitePermissions,
    passwords: store.getPasswordViews(false),
    paymentMethods: persisted.paymentMethods,
    addresses: persisted.addresses,
    frequentSearches: persisted.frequentSearches,
    hasGhostPin: store.hasGhostPin(),
    hasGeminiApiKey: store.hasGeminiApiKey(),
    researchFolders: store.getResearchFolders(),
    offlinePages: persisted.offlinePages,
    systemSpecs: getSystemSpecsProfile(persisted.settings),
    isCinematicFullscreen: Boolean(fullscreenTabId),
    restoreTabsPrompt: sessionRestoreTabs.length > 0 ? sessionRestoreTabs : undefined,
    familySafety: {
      ...store.getFamilySafetyView(),
      lanEndpoint: familyLanSync?.getLocalEndpoint(),
      lanPeers: familyLanSync?.getDiscoveredPeers() ?? [],
      lanConnectedTarget: familyLanSync?.getConnectedTarget() || ''
    },
    screenTimeLocked: store.getScreenTimeLockState(),
    pendingTabRedirect: pendingTabRedirectQueue[0] ?? null,
    updateStatus: currentUpdateStatus,
    settings: settingsOut
  };
}

let broadcastTimer: NodeJS.Timeout | null = null;
let lastBroadcastAt = 0;

let pendingTabRedirectQueue: PendingTabRedirectRequest[] = [];
const allowedTabRedirectHosts = new Set<string>();

let currentUpdateStatus: UpdateStatusState = {
  phase: 'idle',
  currentVersion: app.getVersion()
};
let lastUpdateProgressAt = 0;
let lastUpdateProgressPct = -1;

function flushBroadcastState(): void {
  if (broadcastTimer) {
    clearTimeout(broadcastTimer);
    broadcastTimer = null;
  }
  if (!chromeView || chromeView.webContents.isDestroyed()) return;
  lastBroadcastAt = Date.now();
  try {
    chromeView.webContents.send('browser:state-updated', getSnapshot(true));
  } catch (err) {
    appendCrashLog('broadcastState-error', err);
  }
}

function broadcastState(): void {
  if (!chromeView || chromeView.webContents.isDestroyed()) return;
  const elapsed = Date.now() - lastBroadcastAt;
  if (elapsed >= 120 && !broadcastTimer) {
    flushBroadcastState();
    return;
  }
  if (!broadcastTimer) {
    broadcastTimer = setTimeout(() => {
      flushBroadcastState();
    }, Math.max(24, 120 - elapsed));
    broadcastTimer.unref();
  }
}

let statsBroadcastTimer: NodeJS.Timeout | null = null;
function scheduleStatsBroadcast(): void {
  if (statsBroadcastTimer) return;
  statsBroadcastTimer = setTimeout(() => {
    statsBroadcastTimer = null;
    broadcastState();
  }, 300);
  statsBroadcastTimer.unref();
}

function detachView(view: WebContentsView | null | undefined): void {
  if (!view || !mainWindow) return;
  if (attachedViews.has(view)) {
    try {
      mainWindow.contentView.removeChildView(view);
    } catch {
      // Ignore if already removed
    }
    attachedViews.delete(view);
  }
}

function detachAllContentViews(except?: Set<WebContentsView>): void {
  for (const v of Array.from(attachedViews)) {
    if (!except || !except.has(v)) {
      detachView(v);
    }
  }
}

function syncViewBounds(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = mainWindow.getContentBounds();

  // Cinematic HTML5 Fullscreen: hide all browser chrome & give 100% edge-to-edge viewport
  if (fullscreenTabId) {
    const fsTab = tabs.get(fullscreenTabId);
    if (fsTab?.view && !fsTab.info.isStartPage) {
      const keep = new Set<WebContentsView>([fsTab.view]);
      detachAllContentViews(keep);
      if (!attachedViews.has(fsTab.view)) {
        mainWindow.contentView.addChildView(fsTab.view);
        attachedViews.add(fsTab.view);
      }
      fsTab.view.setBounds({ x: 0, y: 0, width: bounds.width, height: bounds.height });
      dynamicIsland?.syncBounds();
      return;
    }
    fullscreenTabId = null;
  }

  const x = Math.max(0, Math.round(layoutMetrics.sidebarWidth));
  const y = Math.max(0, Math.round(layoutMetrics.topBarHeight));
  const width = Math.max(
    0,
    Math.round(bounds.width - x - layoutMetrics.chatDrawerWidth - (layoutMetrics.aiDrawerWidth ?? 0))
  );
  const height = Math.max(0, Math.round(bounds.height - y));

  // If Decoy Website is active and no modal overlay is blocking it, show the non-ghosted decoyView
  if (isDecoyViewActive && !layoutMetrics.hasOverlay) {
    const keep = new Set<WebContentsView>();
    if (!decoyView) {
      const profileId = store.getData().settings.activeProfileId || 'profile-personal';
      const normalSess = session.fromPartition(`persist:${profileId}-container-main`);
      attachSessionSecurity(normalSess, getSecurityHooks());
      decoyView = new WebContentsView({
        webPreferences: {
          session: normalSess,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true
        }
      });
      const targetDecoy = store.getData().settings.decoyUrl || 'https://en.wikipedia.org/wiki/Main_Page';
      decoyView.webContents.loadURL(targetDecoy).catch(() => {});
    }
    keep.add(decoyView);
    detachAllContentViews(keep);
    if (!attachedViews.has(decoyView)) {
      mainWindow.contentView.addChildView(decoyView);
      attachedViews.add(decoyView);
    }
    decoyView.setBounds({ x: 0, y, width: bounds.width, height });
    return;
  }

  if (layoutMetrics.hasOverlay || isReaderModeActive || isDecoyViewActive) {
    detachAllContentViews();
    return;
  }

  const activeTab = tabs.get(activeTabId);
  const secondaryTab = splitTabId && splitTabId !== activeTabId ? tabs.get(splitTabId) : undefined;

  if (activeTab && secondaryTab) {
    const leftId = splitLeftTabId === secondaryTab.info.id ? secondaryTab.info.id : activeTab.info.id;
    const rightId = leftId === activeTab.info.id ? secondaryTab.info.id : activeTab.info.id;
    const leftTab = tabs.get(leftId);
    const rightTab = tabs.get(rightId);
    const dividerW = 6;
    const clampedRatio = Math.min(0.8, Math.max(0.2, splitRatio));
    const leftWidth = Math.max(120, Math.round((width - dividerW) * clampedRatio));
    const rightWidth = Math.max(120, width - leftWidth - dividerW);

    const keep = new Set<WebContentsView>();
    if (leftTab?.view && !leftTab.info.isStartPage) keep.add(leftTab.view);
    if (rightTab?.view && !rightTab.info.isStartPage) keep.add(rightTab.view);
    detachAllContentViews(keep);

    if (leftTab?.view && !leftTab.info.isStartPage) {
      if (!attachedViews.has(leftTab.view)) {
        mainWindow.contentView.addChildView(leftTab.view);
        attachedViews.add(leftTab.view);
      }
      leftTab.view.setBounds({ x, y, width: leftWidth, height });
    }
    if (rightTab?.view && !rightTab.info.isStartPage) {
      if (!attachedViews.has(rightTab.view)) {
        mainWindow.contentView.addChildView(rightTab.view);
        attachedViews.add(rightTab.view);
      }
      rightTab.view.setBounds({ x: x + leftWidth + dividerW, y, width: rightWidth, height });
    }
    return;
  }

  const shouldShowWebView = Boolean(activeTab?.view) && !activeTab?.info.isStartPage;
    if (!shouldShowWebView || !activeTab?.view) {
    detachAllContentViews();
    shortcutsOverlay?.syncBounds();
    dynamicIsland?.syncBounds();
    return;
  }

  const keep = new Set<WebContentsView>([activeTab.view]);
  detachAllContentViews(keep);
  if (!attachedViews.has(activeTab.view)) {
    mainWindow.contentView.addChildView(activeTab.view);
    attachedViews.add(activeTab.view);
  }
  activeTab.view.setBounds({ x, y, width, height });
  shortcutsOverlay?.syncBounds();
  spotlightOverlay?.syncBounds();
  dynamicIsland?.syncBounds();
}

function ensureTabWebContents(managed: ManagedTab): WebContentsView {
  if (managed.view) return managed.view;

  const targetSession = getSessionForTab(managed.info.groupId, managed.info.containerId);
  const view = new WebContentsView({
    webPreferences: {
      session: targetSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      backgroundThrottling: true,
      spellcheck: false
    }
  });

  const wc = view.webContents;

  // Handle target=_blank / window.open according to externalLinkBehavior setting + Ad/Spammer Popup Guard
  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const settings = store.getData().settings;
      if (settings.adGhostEnabled !== false || settings.incursionShieldEnabled !== false) {
        let targetHost = '';
        let pageHost = '';
        try {
          targetHost = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
        } catch {
          targetHost = '';
        }
        try {
          pageHost = new URL(managed.info.url).hostname.toLowerCase().replace(/^www\./, '');
        } catch {
          pageHost = '';
        }

        const now = Date.now();
        const recent = (tabPopupTimestamps.get(managed.info.id) ?? []).filter((t) => now - t < 2500);
        recent.push(now);
        tabPopupTimestamps.set(managed.info.id, recent);

        const isKnownAdPopup = Boolean(targetHost && (isTrackerDomain(targetHost) || isPopupAdDomain(targetHost)));
        const isPopupBurst = recent.length >= 2;
        if (isKnownAdPopup || isPopupBurst) {
          const updated = recordIncursionRequest(
            tabIncursionStates.get(managed.info.id),
            managed.info.id,
            pageHost || targetHost,
            {
              url,
              hostname: targetHost || 'popup',
              method: 'POPUP',
              resourceType: 'window',
              category: isPopupBurst && !isKnownAdPopup ? 'spammer' : 'ad-burst',
              reason: isKnownAdPopup
                ? `Blocked auto-popup ad window to ${targetHost}`
                : `Blocked rapid popup burst (${recent.length} popups in 2.5s)`,
              action: 'blocked',
              severity: isPopupBurst ? 'warning' : 'warning'
            }
          );
          tabIncursionStates.set(managed.info.id, {
            ...updated,
            popupsBlocked: updated.popupsBlocked + 1
          });
          broadcastState();
          return { action: 'deny' };
        }
      }

      // Allow standard OAuth / Sign-In popups (keeps window.opener intact for Google/Apple/Microsoft login)
      try {
        const openHost = new URL(url).hostname.toLowerCase();
        if (
          openHost === 'accounts.google.com' ||
          openHost === 'appleid.apple.com' ||
          openHost === 'login.microsoftonline.com' ||
          openHost === 'login.live.com'
        ) {
          return {
            action: 'allow',
            overrideBrowserWindowOptions: {
              webPreferences: {
                spellcheck: false
              }
            }
          };
        }
      } catch {
        // Ignore invalid URL
      }

      const behavior = settings.externalLinkBehavior ?? 'new-tab';
      if (behavior === 'new-window') {
        return { action: 'allow' };
      }
      if (behavior === 'current-tab') {
        navigateTab(managed.info.id, url);
        return { action: 'deny' };
      }

      let sourceHost = 'this site';
      let targetHost = url;
      try {
        sourceHost = new URL(managed.info.url).hostname.toLowerCase().replace(/^www\./, '') || 'this site';
      } catch {
        // Keep default
      }
      try {
        targetHost = new URL(url).hostname.toLowerCase().replace(/^www\./, '') || url;
      } catch {
        // Keep default
      }

      if (allowedTabRedirectHosts.has(sourceHost)) {
        createTab({
          url,
          groupId: managed.info.groupId,
          containerId: managed.info.containerId,
          activate: true
        });
        return { action: 'deny' };
      }

      if (
        pendingTabRedirectQueue.length < 5 &&
        !pendingTabRedirectQueue.some((req) => req.sourceTabId === managed.info.id && req.targetUrl === url)
      ) {
        pendingTabRedirectQueue.push({
          id: makeId('redir'),
          sourceTabId: managed.info.id,
          sourceHost,
          targetUrl: url,
          targetHost,
          createdAt: Date.now()
        });
        broadcastState();
      }
    }
    return { action: 'deny' };
  });

  wc.on('did-create-window', (childWindow, details) => {
    try {
      const host = new URL(details.url).hostname.toLowerCase();
      if (host === 'accounts.google.com' || host === 'accounts.youtube.com') {
        childWindow.webContents.setUserAgent(FIREFOX_AUTH_UA);
      }
    } catch {
      // Ignore invalid URL
    }
  });

  wc.on('render-process-gone', (_e, details) => {
    appendCrashLog(`tab-${managed.info.id}-render-process-gone`, `${details.reason} (exitCode=${details.exitCode}) url=${managed.info.url}`);
    if (fullscreenTabId === managed.info.id) {
      fullscreenTabId = null;
      if (mainWindow && mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
    }
    managed.info.isLoading = false;
    managed.view = null;
    managed.info.isSleeping = true;
    broadcastState();
  });

  wc.on('enter-html-full-screen', () => {
    fullscreenTabId = managed.info.id;
    if (mainWindow && !mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(true);
    }
    syncViewBounds();
    broadcastState();
  });

  wc.on('leave-html-full-screen', () => {
    if (fullscreenTabId === managed.info.id) {
      fullscreenTabId = null;
      if (mainWindow && mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(false);
      }
      syncViewBounds();
      broadcastState();
    }
  });

  wc.on('did-start-loading', () => {
    managed.info.isLoading = true;
    managed.info.trackersBlocked = 0;
    tabRedirectCounts.set(managed.info.id, 0);
    tabIncursionStates.delete(managed.info.id);
    tabPopupTimestamps.delete(managed.info.id);
    broadcastState();
  });

  wc.on('did-redirect-navigation', (_e, url) => {
    if (store.getData().settings.scamDetectorEnabled === false) return;
    const nextCount = (tabRedirectCounts.get(managed.info.id) ?? 0) + 1;
    tabRedirectCounts.set(managed.info.id, nextCount);
    const activeProf = store.getData().profiles.find((p) => p.id === store.getData().settings.activeProfileId);
    const risk = analyzeUrlRisk(url, activeProf?.blockedWebsites ?? [], nextCount);
    if (risk.level !== 'none') {
      tabScamRisks.set(managed.info.id, {
        tabId: managed.info.id,
        url,
        hostname: risk.hostname,
        level: risk.level,
        reasons: risk.reasons
      });
      broadcastState();
    }
  });

  wc.on('console-message', (_e, _level, message) => {
    if (message.startsWith('__RETINA_INSPECT__:')) {
      const parts = message.split(':');
      const x = Number(parts[1]) || 0;
      const y = Number(parts[2]) || 0;
      wc.inspectElement(x, y);
    } else if (message.startsWith('__RETINA_ZAP__:')) {
      const selector = message.slice('__RETINA_ZAP__:'.length).trim();
      if (selector && !managed.info.isStartPage) {
        store.addHiddenSelector(managed.info.url, selector);
        broadcastState();
      }
    } else if (message.startsWith('__RETINA_ZAP_COMMIT__:')) {
      try {
        const list = JSON.parse(message.slice('__RETINA_ZAP_COMMIT__:'.length)) as string[];
        if (Array.isArray(list) && !managed.info.isStartPage) {
          for (const sel of list) {
            if (typeof sel === 'string' && sel.trim()) {
              store.addHiddenSelector(managed.info.url, sel.trim());
            }
          }
        }
      } catch {
        // Ignore malformed selector batch
      }
      zapperActiveTabs.delete(managed.info.id);
      broadcastState();
    } else if (message === '__RETINA_ZAP_STOP__') {
      zapperActiveTabs.delete(managed.info.id);
      broadcastState();
    } else if (message.startsWith('__RETINA_INCURSION__:')) {
      try {
        const payload = JSON.parse(message.slice('__RETINA_INCURSION__:'.length)) as {
          type: 'ad-ghost' | 'ad-gate' | 'dom-threat';
          count?: number;
          category?: 'data-leak' | 'hacker' | 'spammer';
          url?: string;
          hostname?: string;
          method?: string;
          resourceType?: string;
          reason?: string;
        };
        let pageHost = '';
        try {
          pageHost = new URL(managed.info.url).hostname.replace(/^www\./, '');
        } catch {
          pageHost = '';
        }
        const prev = tabIncursionStates.get(managed.info.id) ?? buildInitialIncursionState(managed.info.id, pageHost);
        if (payload.type === 'ad-ghost') {
          tabIncursionStates.set(managed.info.id, {
            ...prev,
            adsGhosted: prev.adsGhosted + (payload.count || 1),
            updatedAt: Date.now()
          });
          broadcastState();
        } else if (payload.type === 'ad-gate') {
          tabIncursionStates.set(managed.info.id, {
            ...prev,
            adGatesEscaped: prev.adGatesEscaped + (payload.count || 1),
            updatedAt: Date.now()
          });
          broadcastState();
        } else if (payload.type === 'dom-threat' && payload.reason) {
          const updated = recordIncursionRequest(prev, managed.info.id, pageHost, {
            url: payload.url || managed.info.url,
            hostname: payload.hostname || pageHost,
            method: payload.method || 'POST',
            resourceType: payload.resourceType || 'form',
            category: payload.category || 'data-leak',
            reason: payload.reason,
            action: 'flagged',
            severity: 'critical'
          });
          tabIncursionStates.set(managed.info.id, updated);
          broadcastState();
        }
      } catch {
        // Ignore malformed bridge payload
      }
    } else if (message.startsWith('__RETINA_FAMILY_REQ__:')) {
      const rest = message.slice('__RETINA_FAMILY_REQ__:'.length);
      const [encUrl, encReason] = rest.split('|');
      try {
        const reqUrl = decodeURIComponent(encUrl || managed.info.url);
        const reqReason = decodeURIComponent(encReason || 'Restricted Site');
        const created = store.addFamilyAccessRequest(reqUrl, reqReason);
        if (created) {
          dynamicIsland?.show({
            id: created.id,
            title: `Access Request (${created.childName})`,
            body: `Requested access to ${created.hostname}`,
            source: 'Family Safety',
            kind: 'security',
            createdAt: Date.now()
          });
        }
        broadcastState();
      } catch {
        // Ignore malformed request
      }
    }
  });

  wc.on('focus', () => {
    if (splitTabId && (managed.info.id === activeTabId || managed.info.id === splitTabId)) {
      if (managed.info.id !== activeTabId) {
        const prevActive = activeTabId;
        activeTabId = managed.info.id;
        splitTabId = prevActive;
        broadcastState();
      }
    }
  });

  wc.on('did-finish-load', () => {
    if (wc.isDestroyed()) return;
    if (!managed.info.isStartPage && managed.info.url.startsWith('http')) {
      try {
        const hidden = store.getHiddenSelectors(managed.info.url);
        if (hidden.length > 0) {
          const css = `${hidden.join(', ')} { display: none !important; visibility: hidden !important; }`;
          wc.insertCSS(css).catch(() => {});
        }
        const currentSettings = store.getData().settings;
        const adGhostEnabled = currentSettings.adGhostEnabled !== false;
        const incursionShieldEnabled = currentSettings.incursionShieldEnabled !== false;
        if (adGhostEnabled) {
          wc.insertCSS(AD_GHOST_CSS).catch(() => {});
        }
        if (currentSettings.youtubeAdBlockEnabled) {
          try {
            const ytHost = new URL(managed.info.url).hostname;
            if (isYouTubeHost(ytHost)) {
              wc.insertCSS(YOUTUBE_AD_CSS).catch(() => {});
            }
          } catch {
            // Ignore invalid URL
          }
        }
        if (currentSettings.mediaEngine?.enabled) {
          const css = getMediaEngineCSS(currentSettings.mediaEngine);
          if (css) wc.insertCSS(css).catch(() => {});
        }
      } catch (err) {
        appendCrashLog('did-finish-load-css-error', err);
      }

      setTimeout(() => {
        if (wc.isDestroyed() || managed.info.isStartPage || !managed.info.url.startsWith('http')) return;
        const currentSettings = store.getData().settings;
        if (currentSettings.youtubeAdBlockEnabled) {
          try {
            const ytHost = new URL(managed.info.url).hostname;
            if (isYouTubeHost(ytHost)) {
              wc.executeJavaScript(getYouTubeAdBlockScript()).catch(() => {});
            }
          } catch {
            // Ignore invalid URL
          }
        }
        if (currentSettings.mediaEngine?.enabled) {
          wc.executeJavaScript(getMediaEngineScript(currentSettings.mediaEngine)).catch(() => {});
        }
      }, 150);
    }
  });

  wc.on('did-stop-loading', () => {
    if (wc.isDestroyed()) return;
    try {
      managed.info.isLoading = false;
      managed.info.canGoBack = wc.navigationHistory.canGoBack();
      managed.info.canGoForward = wc.navigationHistory.canGoForward();
      managed.info.readerAvailable = !managed.info.isStartPage && managed.info.url.startsWith('http');
      const s = store.getData().settings;
      const targetZoom = managed.info.zoomFactor ?? s.defaultPageZoom ?? 1;
      if (Math.abs(wc.getZoomFactor() - targetZoom) > 0.001) {
        wc.setZoomFactor(targetZoom);
      }
      managed.info.zoomFactor = targetZoom;
      if (s.disableWebsiteAnimations && !managed.info.isStartPage) {
        wc.insertCSS(DISABLE_ANIMATIONS_CSS).catch(() => {});
      }
      if (s.highVisibilityFocusOutline && !managed.info.isStartPage) {
        wc.insertCSS(HIGH_VISIBILITY_FOCUS_CSS).catch(() => {});
      }
      if (s.enhanceVideos && !managed.info.isStartPage) {
        wc.insertCSS(ENHANCE_VIDEOS_CSS).catch(() => {});
      }
      if (s.showMiniSelectionMenu && !managed.info.isStartPage) {
        injectMiniSelectionMenu(wc, s.preferredLanguage || 'en');
      }
      broadcastState();
    } catch (err) {
      appendCrashLog('did-stop-loading-error', err);
    }
  });

  wc.on('page-title-updated', (_event, title) => {
    managed.info.title = title || managed.info.url;
    broadcastState();
  });

  wc.on('page-favicon-updated', (_event, favicons) => {
    if (favicons && favicons.length > 0) {
      managed.info.favicon = favicons[0];
      broadcastState();
    }
  });

  const handleNav = (url: string) => {
    managed.info.url = url;
    managed.info.isHttps = url.startsWith('https://');
    managed.info.isStartPage = false;
    managed.info.canGoBack = wc.navigationHistory.canGoBack();
    managed.info.canGoForward = wc.navigationHistory.canGoForward();

    if (
      !managed.info.isPrivate &&
      !store.getData().settings.ghostMode &&
      (url.startsWith('http://') || url.startsWith('https://'))
    ) {
      store.recordHistory({
        id: makeId('hist'),
        title: managed.info.title || url,
        url,
        visitedAt: Date.now()
      });
      store.recordChildHistory(url, managed.info.title || url);
    }
    broadcastState();
  };

  wc.on('did-navigate', (_e, url) => handleNav(url));
  wc.on('did-navigate-in-page', (_e, url) => handleNav(url));

  wc.on('media-started-playing', () => {
    managed.info.isAudible = true;
    broadcastState();
  });

  wc.on('media-paused', () => {
    managed.info.isAudible = false;
    broadcastState();
  });

  wc.on('found-in-page', (_event, result) => {
    if (chromeView && !chromeView.webContents.isDestroyed()) {
      chromeView.webContents.send('browser:find-result', {
        activeMatchOrdinal: result.activeMatchOrdinal,
        matches: result.matches
      });
    }
  });

  wc.on('will-navigate', (event, url) => {
    const familyCheck = store.isUrlBlockedByFamilySafety(url);
    if (familyCheck.blocked) {
      event.preventDefault();
      managed.info.title = 'Restricted by Family Safety';
      managed.info.isLoading = false;
      wc.loadURL(getFamilyBlockedDataUrl(url, familyCheck.reason)).catch(() => {});
      broadcastState();
      return;
    }
    if (!managed.info.isPrivate && !store.getData().settings.ghostMode && store.isWebsiteBlockedForActiveProfile(url)) {
      event.preventDefault();
      managed.info.title = 'Website Blocked';
      managed.info.isLoading = false;
      wc.loadURL(getBlockedWebsiteDataUrl(url)).catch(() => {});
      broadcastState();
      return;
    }
    if (isPdfTargetUrl(url)) {
      event.preventDefault();
      openInternalPdfInTab(managed, url);
    }
  });

  // Basic context menu on web pages
  wc.on('context-menu', (_event, params) => {
    const template: Electron.MenuItemConstructorOptions[] = [];
    if (params.linkURL) {
      template.push({
        label: 'Open Link in New Tab',
        click: () => createTab({ url: params.linkURL, groupId: managed.info.groupId, activate: false })
      });
      template.push({ type: 'separator' });
    }
    if (params.isEditable) {
      template.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { type: 'separator' });
    } else if (params.selectionText) {
      const selectedQuote = params.selectionText.trim();
      const folders = store.getResearchFolders();
      template.push(
        { role: 'copy' },
        {
          label: 'Clip to Research Vault',
          submenu: folders.map((folder) => ({
            label: folder.name,
            click: () => {
              store.addResearchClip(folder.id, {
                quote: selectedQuote,
                url: managed.info.url,
                title: managed.info.title || managed.info.url
              });
              broadcastState();
            }
          }))
        },
        { type: 'separator' }
      );
    }
    template.push(
      { label: 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
      { label: 'Forward', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
      { label: 'Reload', click: () => wc.reload() },
      { type: 'separator' },
      { label: 'Inspect Element', click: () => wc.inspectElement(params.x, params.y) }
    );
    Menu.buildFromTemplate(template).popup();
  });

  managed.view = view;
  return view;
}

function createTab(opts?: {
  url?: string;
  groupId?: string;
  containerId?: string;
  pinned?: boolean;
  activate?: boolean;
}): TabInfo {
  const groupId = opts?.groupId ?? activeGroupId;
  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  const containerId = opts?.containerId ?? activeContainerId;
  const container = containers.find((c) => c.id === containerId) ?? containers[0];
  container.lastActivityAt = Date.now();

  const rawUrl = opts?.url ?? 'safari://start';
  const settings = store.getData().settings;
  const resolvedUrl = resolveUserInputToUrl(rawUrl, settings);
  const isStart = resolvedUrl === 'safari://start';

  const id = makeId('tab');
  const info: TabInfo = {
    id,
    groupId: group.id,
    containerId: container.id,
    title: isStart ? 'Start Page' : resolvedUrl,
    url: resolvedUrl,
    isLoading: !isStart,
    canGoBack: false,
    canGoForward: false,
    isPinned: Boolean(opts?.pinned),
    pinnedUrl: opts?.pinned && !isStart ? resolvedUrl : undefined,
    isPrivate: group.isPrivate,
    isMuted: false,
    isAudible: false,
    isStartPage: isStart,
    isHttps: resolvedUrl.startsWith('https://'),
    trackersBlocked: 0,
    readerAvailable: false,
    lastActiveAt: Date.now()
  };

  const managed: ManagedTab = { info, view: null, isGhost: store.getData().settings.ghostMode };
  tabs.set(id, managed);
  tabOrder.push(id);

  if (!isStart) {
    const view = ensureTabWebContents(managed);
    view.webContents.loadURL(resolvedUrl).catch(() => {});
  }

  if (opts?.activate !== false) {
    activeTabId = id;
    activeGroupId = group.id;
    activeContainerId = container.id;
    isReaderModeActive = false;
  }

  syncViewBounds();
  broadcastState();
  return info;
}

function suspendInactiveTabs(): void {
  const settings = store.getData().settings;
  const specs = getSystemSpecsProfile(settings);
  const mode = settings.performanceMode ?? 'balanced';
  if (mode === 'performance' && specs.activeEdition !== 'minimal' && specs.tier !== 'low') return;
  const sleepThresholdMs =
    specs.activeEdition === 'minimal' || specs.tier === 'low'
      ? specs.limits.tabSleepMs
      : mode === 'eco'
        ? 2 * 60 * 1000
        : specs.limits.tabSleepMs || TAB_SLEEP_MS;

  const now = Date.now();
  let changed = false;
  const activeBackgroundTabs: ManagedTab[] = [];
  for (const managed of tabs.values()) {
    if (
      managed.info.id !== activeTabId &&
      managed.info.id !== splitTabId &&
      !managed.info.isPinned &&
      !managed.info.isAudible &&
      !managed.info.isStartPage &&
      managed.view
    ) {
      if (now - managed.info.lastActiveAt > sleepThresholdMs) {
        try {
          detachView(managed.view);
          if (!managed.view.webContents.isDestroyed()) {
            managed.view.webContents.removeAllListeners();
            managed.view.webContents.close();
          }
        } catch {
          // Ignore cleanup errors
        }
        tabTextSnippets.delete(managed.info.id);
        tabIncursionStates.delete(managed.info.id);
        tabRedirectCounts.delete(managed.info.id);
        managed.view = null;
        managed.info.isSleeping = true;
        managed.info.isLoading = false;
        changed = true;
      } else {
        activeBackgroundTabs.push(managed);
      }
    }
  }

  // Enforce RAM cap by sleeping oldest background tabs beyond maxActiveTabsInRam
  const maxBgAllowed = mode === 'eco' ? 1 : Math.min(3, Math.max(1, specs.limits.maxActiveTabsInRam - 1));
  if (activeBackgroundTabs.length > maxBgAllowed) {
    activeBackgroundTabs.sort((a, b) => a.info.lastActiveAt - b.info.lastActiveAt);
    const excess = activeBackgroundTabs.length - maxBgAllowed;
    for (let i = 0; i < excess; i++) {
      const target = activeBackgroundTabs[i];
      if (!target?.view) continue;
      try {
        detachView(target.view);
        if (!target.view.webContents.isDestroyed()) {
          target.view.webContents.removeAllListeners();
          target.view.webContents.close();
        }
      } catch {
        // Ignore cleanup errors
      }
      tabTextSnippets.delete(target.info.id);
      tabIncursionStates.delete(target.info.id);
      tabRedirectCounts.delete(target.info.id);
      target.view = null;
      target.info.isSleeping = true;
      target.info.isLoading = false;
      changed = true;
    }
  }

  if (changed) {
    broadcastState();
  }
}

function shutContainerTabs(containerId: string): void {
  const toClose = tabOrder.filter((id) => tabs.get(id)?.info.containerId === containerId);
  for (const tid of toClose) {
    const m = tabs.get(tid);
    if (!m) continue;
    detachView(m.view);
    if (m.view && !m.view.webContents.isDestroyed()) {
      m.view.webContents.close();
    }
    tabs.delete(tid);
    const idx = tabOrder.indexOf(tid);
    if (idx !== -1) tabOrder.splice(idx, 1);
  }

  // Clear ephemeral session data for this container
  const tempSess = session.fromPartition(`temp-container-${containerId}`, { cache: false });
  tempSess.clearStorageData().catch(() => {});

  if (activeContainerId === containerId) {
    activeContainerId = containers[0]?.id ?? 'container-main';
  }

  const remaining = tabOrder.filter((id) => tabs.get(id)?.info.groupId === activeGroupId);
  if (remaining.length === 0) {
    createTab({ groupId: activeGroupId, containerId: activeContainerId, activate: true });
    return;
  }
  if (!tabs.has(activeTabId)) {
    activeTabId = remaining[0];
  }
  syncViewBounds();
  broadcastState();
}

function checkContainerAutoShut(): void {
  const now = Date.now();
  for (const c of containers) {
    if (c.autoShutMinutes !== null && c.autoShutMinutes > 0) {
      const hasTabs = tabOrder.some((id) => tabs.get(id)?.info.containerId === c.id);
      if (hasTabs && now - c.lastActivityAt >= c.autoShutMinutes * 60_000) {
        shutContainerTabs(c.id);
      }
    }
  }
}

async function wipeGhostEverything(): Promise<void> {
  isDecoyViewActive = false;
  if (decoyView) {
    try {
      detachView(decoyView);
      if (!decoyView.webContents.isDestroyed()) {
        decoyView.webContents.close();
      }
    } catch {
      // Ignore
    }
    decoyView = null;
  }

  const ghostTabIds = tabOrder.filter((id) => tabs.get(id)?.isGhost);
  for (const tid of ghostTabIds) {
    const m = tabs.get(tid);
    if (!m) continue;
    detachView(m.view);
    if (m.view && !m.view.webContents.isDestroyed()) {
      m.view.webContents.close();
    }
    tabs.delete(tid);
    const idx = tabOrder.indexOf(tid);
    if (idx !== -1) tabOrder.splice(idx, 1);
  }

  closedTabsStack.length = 0;

  const ghostSess = session.fromPartition('ghost-ephemeral', { cache: false });
  await ghostSess.clearCache().catch(() => {});
  await ghostSess.clearStorageData().catch(() => {});

  const remaining = tabOrder.filter((id) => tabs.get(id)?.info.groupId === activeGroupId);
  if (remaining.length === 0 && mainWindow) {
    createTab({ groupId: activeGroupId, activate: true });
  } else if (!tabs.has(activeTabId) && remaining.length > 0) {
    activeTabId = remaining[0];
  }
  syncViewBounds();
}

function activateTab(tabId: string): void {
  const managed = tabs.get(tabId);
  if (!managed) return;
  activeTabId = tabId;
  activeGroupId = managed.info.groupId;
  activeContainerId = managed.info.containerId;
  managed.info.lastActiveAt = Date.now();
  const c = containers.find((x) => x.id === managed.info.containerId);
  if (c) c.lastActivityAt = Date.now();
  isReaderModeActive = false;

  if (managed.info.isSleeping && !managed.info.isStartPage && !managed.view) {
    managed.info.isSleeping = false;
    managed.info.isLoading = true;
    const view = ensureTabWebContents(managed);
    view.webContents.loadURL(managed.info.url).catch(() => {});
  }

  syncViewBounds();
  broadcastState();
}

function syncPinnedTabsToStore(): void {
  if (!store) return;
  const pinned = tabOrder
    .map((id) => tabs.get(id)?.info)
    .filter((info): info is TabInfo => Boolean(info && info.isPinned && !info.isPrivate && !info.isStartPage && info.url.startsWith('http')))
    .map((info) => ({
      url: info.pinnedUrl || info.url,
      title: info.title,
      groupId: info.groupId,
      containerId: info.containerId
    }));
  store.setPinnedTabs(pinned);
}

function closeTab(tabId: string): void {
  const managed = tabs.get(tabId);
  if (!managed) return;
  const wasPinned = managed.info.isPinned;

  if (!managed.info.isPrivate && !managed.info.isStartPage && !store.getData().settings.ghostMode) {
    closedTabsStack.push({
      url: managed.info.url,
      title: managed.info.title,
      groupId: managed.info.groupId
    });
    if (closedTabsStack.length > 20) closedTabsStack.shift();
  }

  detachView(managed.view);

  if (managed.view && !managed.view.webContents.isDestroyed()) {
    managed.view.webContents.removeAllListeners();
    managed.view.webContents.close();
  }

  if (splitTabId === tabId) {
    splitTabId = null;
    splitLeftTabId = null;
  } else if (activeTabId === tabId && splitTabId) {
    activeTabId = splitTabId;
    splitTabId = null;
    splitLeftTabId = null;
  }
  tabTextSnippets.delete(tabId);
  zapperActiveTabs.delete(tabId);
  tabRedirectCounts.delete(tabId);
  tabScamRisks.delete(tabId);
  tabIncursionStates.delete(tabId);
  tabPopupTimestamps.delete(tabId);
  pendingTabRedirectQueue = pendingTabRedirectQueue.filter((r) => r.sourceTabId !== tabId);
  tabPopupTimestamps.delete(tabId);
  tabs.delete(tabId);
  const idx = tabOrder.indexOf(tabId);
  if (idx !== -1) tabOrder.splice(idx, 1);
  if (wasPinned) syncPinnedTabsToStore();

  const groupTabs = tabOrder.filter((id) => tabs.get(id)?.info.groupId === activeGroupId);
  if (groupTabs.length === 0) {
    createTab({ groupId: activeGroupId, activate: true });
    return;
  }

  if (activeTabId === tabId) {
    const nextId = groupTabs[Math.min(idx, groupTabs.length - 1)] ?? groupTabs[0];
    activeTabId = nextId;
  }

  syncViewBounds();
  broadcastState();
}

function isPdfTargetUrl(url: string): boolean {
  if (!url) return false;
  if (url.includes('?pdf=') || url.includes('&pdf=')) return false;
  return /^(https?|file):\/\/.+\.pdf($|[?#])/i.test(url.trim());
}

function getPdfViewerRouteUrl(pdfUrl: string): string {
  const isDev = !app.isPackaged && process.argv.includes('--dev');
  const encoded = encodeURIComponent(pdfUrl);
  if (isDev) {
    return `http://localhost:5173/?pdf=${encoded}`;
  }
  const indexPath = path.join(__dirname, '../../dist/index.html').replace(/\\/g, '/');
  return `file:///${indexPath.replace(/^\/+/, '')}?pdf=${encoded}`;
}

function openInternalPdfInTab(managed: ManagedTab, pdfUrl: string): void {
  managed.info.url = pdfUrl;
  managed.info.isStartPage = false;
  managed.info.isHttps = pdfUrl.startsWith('https://');
  managed.info.title = decodeURIComponent(pdfUrl.split('/').pop()?.split('?')[0] || 'PDF Document');
  managed.info.isLoading = false;

  if (managed.view) {
    detachView(managed.view);
    if (!managed.view.webContents.isDestroyed()) {
      managed.view.webContents.close();
    }
    managed.view = null;
  }

  const targetSession = getSessionForTab(managed.info.groupId, managed.info.containerId);
  const view = new WebContentsView({
    webPreferences: {
      session: targetSession,
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });
  managed.view = view;
  syncViewBounds();
  view.webContents.loadURL(getPdfViewerRouteUrl(pdfUrl)).catch(() => {});
  broadcastState();
}

function getBlockedWebsiteDataUrl(blockedUrl: string): string {
  const safeHost = blockedUrl.replace(/[<>&"']/g, '');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Website Blocked</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#121521;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}div.card{max-width:460px;padding:32px;border-radius:16px;background:rgba(28,32,48,.92);border:1px solid rgba(255,255,255,.12);text-align:center}h1{margin:0 0 10px;font-size:20px;color:#ff453a}p{margin:0;font-size:14px;line-height:1.55;color:#b8bfd4}code{display:inline-block;margin-top:12px;padding:4px 10px;border-radius:6px;background:rgba(255,69,58,.14);color:#ff8a80;font-size:12.5px}</style></head><body><div class="card"><h1>Website Blocked for This Profile</h1><p>This website has been blocked by the active profile&apos;s restrictions. You can unblock it in Settings &rarr; Profiles.</p><code>${safeHost}</code></div></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function navigateTab(tabId: string, input: string): void {
  const managed = tabs.get(tabId);
  if (!managed) return;

  const settings = store.getData().settings;
  const trimmedInput = input.trim();
  if (
    trimmedInput &&
    !managed.info.isPrivate &&
    !settings.ghostMode &&
    !/^(https?|file|safari|retina):\/\//i.test(trimmedInput) &&
    !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(trimmedInput)
  ) {
    store.recordSearchQuery(trimmedInput);
  }
  const resolved = resolveUserInputToUrl(input, settings);
  isReaderModeActive = false;

  // Pinned tabs stay on their pinned website; open Home in a new tab instead
  if (resolved === 'safari://start' && managed.info.isPinned) {
    createTab({
      url: 'safari://start',
      groupId: managed.info.groupId,
      containerId: managed.info.containerId,
      activate: true
    });
    return;
  }

  if (resolved === 'safari://start') {
    managed.info.url = 'safari://start';
    managed.info.title = 'Start Page';
    managed.info.isStartPage = true;
    managed.info.isLoading = false;
    managed.info.readerAvailable = false;
    syncViewBounds();
    broadcastState();
    return;
  }

  managed.info.url = resolved;
  managed.info.isStartPage = false;
  managed.info.isHttps = resolved.startsWith('https://');
  const familyCheck = store.isUrlBlockedByFamilySafety(resolved);
  if (familyCheck.blocked) {
    const view = ensureTabWebContents(managed);
    syncViewBounds();
    managed.info.title = 'Restricted by Family Safety';
    managed.info.isLoading = false;
    view.webContents.loadURL(getFamilyBlockedDataUrl(resolved, familyCheck.reason)).catch(() => {});
    broadcastState();
    return;
  }
  if (!managed.info.isPrivate && !settings.ghostMode && store.isWebsiteBlockedForActiveProfile(resolved)) {
    const view = ensureTabWebContents(managed);
    syncViewBounds();
    managed.info.title = 'Website Blocked';
    managed.info.isLoading = false;
    view.webContents.loadURL(getBlockedWebsiteDataUrl(resolved)).catch(() => {});
    broadcastState();
    return;
  }
  if (isPdfTargetUrl(resolved)) {
    openInternalPdfInTab(managed, resolved);
    return;
  }
  const view = ensureTabWebContents(managed);
  syncViewBounds();
  view.webContents.loadURL(resolved).catch(() => {});
  broadcastState();
}

function getFamilyBlockedDataUrl(blockedUrl: string, reason: string): string {
  const safeUrl = blockedUrl.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeReason = reason.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const payload = encodeURIComponent(blockedUrl) + '|' + encodeURIComponent(reason);
  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>Restricted</title>
  <style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0e121e;color:#f5f7ff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}
  .card{max-width:460px;padding:28px;border-radius:18px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,69,58,0.45);text-align:center;}
  h2{margin:0 0 8px;color:#ff453a;font-size:19px;}p{font-size:13px;color:rgba(255,255,255,0.78);line-height:1.5;word-break:break-all;}
  button{margin-top:16px;padding:9px 18px;border-radius:999px;border:none;background:#0a84ff;color:#fff;font-size:13px;font-weight:700;cursor:pointer;}
  button:disabled{background:#30d158;cursor:default;}</style></head>
  <body><div class="card"><h2>Blocked by Family Safety</h2><p><strong>${safeReason}</strong></p><p>${safeUrl}</p>
  <button id="reqBtn" onclick="console.log('__RETINA_FAMILY_REQ__:${payload}');this.textContent='Access Requested ✓';this.disabled=true;">Request Access from Parent</button>
  </div></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function registerShortcuts(): void {
  const shortcuts: Record<string, string> = {
    'CommandOrControl+T': 'new-tab',
    'CommandOrControl+W': 'close-tab',
    'CommandOrControl+Shift+T': 'reopen-tab',
    'CommandOrControl+L': 'focus-url',
    'CommandOrControl+F': 'find-in-page',
    'CommandOrControl+Shift+F': 'search-tabs',
    'CommandOrControl+R': 'reload',
    'CommandOrControl+B': 'toggle-sidebar',
    'CommandOrControl+Shift+N': 'new-private-group',
    'CommandOrControl+Shift+R': 'toggle-reader',
    'CommandOrControl+Shift+E': 'toggle-chat',
    'CommandOrControl+Shift+M': 'toggle-mesh',
    'CommandOrControl+H': 'open-history',
    'CommandOrControl+P': 'print-page',
    'CommandOrControl+Shift+P': 'print-system',
    'CommandOrControl+Shift+G': 'toggle-ghost',
    'CommandOrControl+Shift+X': 'toggle-decoy',
    'Alt+S': 'open-spotlight'
  };

  if (!mainWindow) return;

  const menuTemplate: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: Object.entries(shortcuts).map(([accelerator, action]) => ({
        label: action,
        accelerator,
        click: () => {
          if (action === 'open-spotlight') {
            spotlightOverlay?.toggle();
            return;
          }
          if (chromeView && !chromeView.webContents.isDestroyed()) {
            chromeView.webContents.send('browser:shortcut', action);
          }
        }
      }))
    },
    {
      label: 'Edit',
      submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));
}

async function extractArticleForTab(tabId: string): Promise<ReaderArticle | null> {
  const managed = tabs.get(tabId);
  if (!managed?.view || managed.info.isStartPage) return null;

  try {
    const result = await managed.view.webContents.executeJavaScript(`
      (() => {
        const title = document.querySelector('h1')?.innerText?.trim() || document.title || '';
        const byline = document.querySelector('[rel="author"], .author, .byline, meta[name="author"]')?.textContent?.trim()
          || document.querySelector('meta[name="author"]')?.getAttribute('content') || '';
        const siteName = document.querySelector('meta[property="og:site_name"]')?.getAttribute('content') || location.hostname;
        const root = document.querySelector('article, main, [role="main"]') || document.body;
        const blocks = Array.from(root.querySelectorAll('h1, h2, h3, p, blockquote, pre, ul, ol'))
          .filter(el => {
            const text = (el.innerText || '').trim();
            return text.length > 25 || el.tagName.startsWith('H');
          })
          .slice(0, 120)
          .map(el => {
            const tag = el.tagName.toLowerCase();
            const safeText = (el.innerText || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            return '<' + tag + '>' + safeText + '</' + tag + '>';
          });
        return {
          title,
          byline,
          siteName,
          contentHtml: blocks.join('\\n'),
          textContent: (root.innerText || '').slice(0, 15000),
          url: location.href
        };
      })()
    `);
    return result as ReaderArticle;
  } catch {
    return null;
  }
}

async function fetchSearchSuggestions(query: string): Promise<string[]> {
  const clean = query.trim();
  if (!clean) return [];
  const localMatches = store
    .getData()
    .frequentSearches.filter((s) => s.query.toLowerCase().includes(clean.toLowerCase()))
    .map((s) => s.query);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const resp = await fetch(
      `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(clean)}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as [string, string[]];
      const remote = Array.isArray(data?.[1]) ? data[1] : [];
      return Array.from(new Set([...localMatches, ...remote])).slice(0, 8);
    }
  } catch {
    // Fallback to local matches when offline
  }
  return localMatches.slice(0, 8);
}

function registerIpcHandlers(): void {
  ipcMain.handle('browser:get-state', () => getSnapshot());

  ipcMain.on('ui:layout-metrics', (_e, metrics: LayoutMetrics) => {
    layoutMetrics = metrics;
    if (typeof metrics.splitRatio === 'number') {
      splitRatio = Math.min(0.8, Math.max(0.2, metrics.splitRatio));
    }
    syncViewBounds();
  });

  ipcMain.on('ui:reader-mode', (_e, active: boolean) => {
    isReaderModeActive = active;
    syncViewBounds();
  });

  ipcMain.on('ui:decoy-view', (_e, active: boolean) => {
    isDecoyViewActive = active;
    if (!active && decoyView) {
      try {
        detachView(decoyView);
        if (!decoyView.webContents.isDestroyed()) {
          decoyView.webContents.close();
        }
      } catch {
        // Ignore
      }
      decoyView = null;
    }
    syncViewBounds();
  });

  ipcMain.handle('tabs:create', (_e, opts) => {
    createTab(opts);
  });

  ipcMain.handle('tabs:close', (_e, tabId: string) => {
    closeTab(tabId);
  });

  ipcMain.handle('tabs:reopen', () => {
    const last = closedTabsStack.pop();
    if (last) {
      createTab({ url: last.url, groupId: last.groupId, activate: true });
    }
  });

  ipcMain.handle('tabs:activate', (_e, tabId: string) => {
    activateTab(tabId);
  });

  ipcMain.handle('tabs:navigate', (_e, tabId: string, input: string) => {
    navigateTab(tabId, input);
  });

  ipcMain.handle('tabs:back', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (managed?.view?.webContents.navigationHistory.canGoBack()) {
      managed.view.webContents.navigationHistory.goBack();
    }
  });

  ipcMain.handle('tabs:forward', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (managed?.view?.webContents.navigationHistory.canGoForward()) {
      managed.view.webContents.navigationHistory.goForward();
    }
  });

  ipcMain.handle('tabs:reload', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (managed?.view && !managed.info.isStartPage) {
      managed.view.webContents.reload();
    }
  });

  ipcMain.handle('tabs:stop', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (managed?.view) {
      managed.view.webContents.stop();
    }
  });

  ipcMain.handle('tabs:pin', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (managed) {
      managed.info.isPinned = !managed.info.isPinned;
      managed.info.pinnedUrl = managed.info.isPinned ? managed.info.url : undefined;
      syncPinnedTabsToStore();
      broadcastState();
    }
  });

  ipcMain.handle(
    'tabs:resolve-redirect-permission',
    (_e, requestId: string, allow: boolean, alwaysAllowHost?: boolean) => {
      const idx = pendingTabRedirectQueue.findIndex((r) => r.id === requestId);
      if (idx === -1) return;
      const [req] = pendingTabRedirectQueue.splice(idx, 1);
      if (allow) {
        if (alwaysAllowHost && req.sourceHost && req.sourceHost !== 'this site') {
          allowedTabRedirectHosts.add(req.sourceHost);
        }
        const sourceTab = tabs.get(req.sourceTabId)?.info;
        createTab({
          url: req.targetUrl,
          groupId: sourceTab?.groupId ?? activeGroupId,
          containerId: sourceTab?.containerId ?? activeContainerId,
          activate: true
        });
      }
      broadcastState();
    }
  );

  ipcMain.handle('tabs:mute', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (managed) {
      managed.info.isMuted = !managed.info.isMuted;
      managed.view?.webContents.setAudioMuted(managed.info.isMuted);
      broadcastState();
    }
  });

  ipcMain.handle('tabs:move-group', (_e, tabId: string, groupId: string) => {
    const managed = tabs.get(tabId);
    const targetGroup = groups.find((g) => g.id === groupId);
    if (managed && targetGroup && !targetGroup.isPrivate && !managed.info.isPrivate) {
      managed.info.groupId = groupId;
      broadcastState();
    }
  });

  ipcMain.handle('tabs:move-container', (_e, tabId: string, containerId: string) => {
    const managed = tabs.get(tabId);
    const targetContainer = containers.find((c) => c.id === containerId);
    if (!managed || !targetContainer || managed.info.containerId === containerId) return;

    const prevContainerId = managed.info.containerId;
    managed.info.containerId = containerId;
    targetContainer.lastActivityAt = Date.now();

    if (managed.view) {
      detachView(managed.view);
      if (!managed.view.webContents.isDestroyed()) {
        managed.view.webContents.close();
      }
      managed.view = null;
      if (!managed.info.isStartPage) {
        const view = ensureTabWebContents(managed);
        view.webContents.loadURL(managed.info.url).catch(() => {});
      }
    }

    // Keep the user in their current container and do not keep the moved tab in the previous container
    if (activeTabId === tabId) {
      const nextInPrev = tabOrder.find(
        (id) => id !== tabId && tabs.get(id)?.info.groupId === activeGroupId && tabs.get(id)?.info.containerId === prevContainerId
      );
      if (nextInPrev) {
        activateTab(nextInPrev);
      } else {
        createTab({ groupId: activeGroupId, containerId: prevContainerId, activate: true });
      }
    }
    syncViewBounds();
    broadcastState();
  });

  ipcMain.handle('tabs:open-in-ghost', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (!managed) return;
    let privateGroup = groups.find((g) => g.isPrivate);
    if (!privateGroup) {
      privateGroup = {
        id: makeId('group-private'),
        name: 'Ghost Mode',
        color: 'purple',
        isPrivate: true
      };
      groups.push(privateGroup);
    }
    createTab({
      url: managed.info.isStartPage ? undefined : managed.info.url,
      groupId: privateGroup.id,
      activate: true
    });
  });

  ipcMain.handle('tabs:open-in-new-window', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (!managed) return;
    const targetUrl = managed.info.isStartPage ? 'about:blank' : managed.info.url;
    const profileId = store.getData().settings.activeProfileId || 'default';
    const partition = managed.info.isPrivate
      ? `ghost-win-${Date.now()}`
      : `persist:${profileId}-${managed.info.containerId}`;
    const win = new BrowserWindow({
      width: 1200,
      height: 800,
      title: managed.info.title || '.BROWSER',
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    if (targetUrl !== 'about:blank') {
      win.loadURL(targetUrl).catch(() => {});
    }
  });

  ipcMain.handle('tabs:print', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    const targetWc = managed?.view && !managed.info.isStartPage ? managed.view.webContents : chromeView?.webContents;
    targetWc?.print({ printBackground: true });
  });

  ipcMain.handle('tabs:print-system', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    const targetWc = managed?.view && !managed.info.isStartPage ? managed.view.webContents : chromeView?.webContents;
    targetWc?.print({ silent: false, printBackground: true });
  });

  ipcMain.handle('tabs:get-printers', async (_e, tabId: string): Promise<PrinterOption[]> => {
    const managed = tabs.get(tabId);
    const targetWc = managed?.view && !managed.info.isStartPage ? managed.view.webContents : chromeView?.webContents;
    if (!targetWc) return [];
    try {
      const list = await targetWc.getPrintersAsync();
      return list.map((p, idx) => {
        const label = `${p.displayName || ''} ${p.name || ''}`;
        const isVirtualOrMono = /\b(pdf|xps|fax|onenote|mono|monochrome|black|b&w|bw)\b/i.test(label);
        return {
          name: p.name,
          displayName: p.displayName || p.name,
          isDefault: Boolean((p as unknown as { isDefault?: boolean }).isDefault) || idx === 0,
          supportsColor: !isVirtualOrMono
        };
      });
    } catch {
      return [];
    }
  });

  ipcMain.handle('tabs:print-custom', async (_e, tabId: string, opts: PrintJobOptions): Promise<boolean> => {
    const managed = tabs.get(tabId);
    const targetWc = managed?.view && !managed.info.isStartPage ? managed.view.webContents : chromeView?.webContents;
    if (!targetWc) return false;

    const toInches = (val: number, unit: PrintJobOptions['marginUnit']): number => {
      if (unit === 'in') return val;
      if (unit === 'cm') return val / 2.54;
      if (unit === 'mm') return val / 25.4;
      return val / 96; // px
    };

    const marginConfig =
      opts.marginsMode === 'minimum'
        ? { marginType: 'none' as const }
        : opts.marginsMode === 'custom'
          ? {
              marginType: 'custom' as const,
              top: toInches(opts.marginTop, opts.marginUnit),
              bottom: toInches(opts.marginBottom, opts.marginUnit),
              left: toInches(opts.marginLeft, opts.marginUnit),
              right: toInches(opts.marginRight, opts.marginUnit)
            }
          : { marginType: 'default' as const };

    if (opts.printerName === '__PDF__') {
      const res = await dialog.showSaveDialog({
        title: 'Save as PDF',
        defaultPath: `${(managed?.info.title || 'document').replace(/[<>:"/\\|?*]+/g, '_').slice(0, 50)}.pdf`,
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
      });
      if (res.canceled || !res.filePath) return false;
      const pdfBuf = await targetWc.printToPDF({
        landscape: opts.landscape,
        printBackground: opts.backgroundGraphics,
        displayHeaderFooter: opts.headersAndFooters,
        pageSize: opts.paperSize,
        scale: opts.scaleMode === 'custom' ? Math.max(0.1, opts.customScale / 100) : 1,
        margins:
          opts.marginsMode === 'custom'
            ? {
                top: toInches(opts.marginTop, opts.marginUnit),
                bottom: toInches(opts.marginBottom, opts.marginUnit),
                left: toInches(opts.marginLeft, opts.marginUnit),
                right: toInches(opts.marginRight, opts.marginUnit)
              }
            : undefined
      });
      fs.writeFileSync(res.filePath, pdfBuf);
      return true;
    }

    const pageRanges: Array<{ from: number; to: number }> = [];
    if (opts.pagesMode === 'custom' && opts.customPages.trim()) {
      for (const part of opts.customPages.split(',')) {
        const seg = part.trim();
        const m = /^(\d+)\s*-\s*(\d+)$/.exec(seg);
        if (m) {
          pageRanges.push({ from: Number(m[1]), to: Number(m[2]) });
        } else if (/^\d+$/.test(seg)) {
          const n = Number(seg);
          pageRanges.push({ from: n, to: n });
        }
      }
    }

    return new Promise((resolve) => {
      targetWc.print(
        {
          silent: Boolean(opts.printerName),
          deviceName: opts.printerName || undefined,
          copies: Math.max(1, opts.copies),
          landscape: opts.landscape,
          color: opts.colorMode === 'color',
          printBackground: opts.backgroundGraphics,
          pageSize: opts.paperSize,
          duplexMode: opts.duplexMode,
          scaleFactor: opts.scaleMode === 'custom' ? Math.max(1, opts.customScale) : 100,
          pagesPerSheet: opts.pagesPerSheet,
          margins: marginConfig,
          ...(pageRanges.length > 0 ? { pageRanges } : {})
        },
        (success) => resolve(success)
      );
    });
  });

  ipcMain.handle('tabs:print-preview-pdf', async (_e, tabId: string, opts: PrintJobOptions): Promise<string | null> => {
    const managed = tabs.get(tabId);
    const targetWc = managed?.view && !managed.info.isStartPage ? managed.view.webContents : chromeView?.webContents;
    if (!targetWc) return null;

    const toInches = (val: number, unit: PrintJobOptions['marginUnit']): number => {
      if (unit === 'in') return val;
      if (unit === 'cm') return val / 2.54;
      if (unit === 'mm') return val / 25.4;
      return val / 96;
    };

    try {
      const pdfBuf = await targetWc.printToPDF({
        landscape: opts.landscape,
        printBackground: opts.backgroundGraphics,
        displayHeaderFooter: opts.headersAndFooters,
        pageSize: opts.paperSize,
        scale: opts.scaleMode === 'custom' ? Math.max(0.1, opts.customScale / 100) : 1,
        margins:
          opts.marginsMode === 'minimum'
            ? { top: 0, bottom: 0, left: 0, right: 0 }
            : opts.marginsMode === 'custom'
              ? {
                  top: toInches(opts.marginTop, opts.marginUnit),
                  bottom: toInches(opts.marginBottom, opts.marginUnit),
                  left: toInches(opts.marginLeft, opts.marginUnit),
                  right: toInches(opts.marginRight, opts.marginUnit)
                }
              : undefined
      });
      return `data:application/pdf;base64,${pdfBuf.toString('base64')}`;
    } catch {
      return null;
    }
  });

  ipcMain.handle('tabs:capture-preview', async (_e, tabId: string): Promise<string | null> => {
    const managed = tabs.get(tabId);
    if (!managed?.view || managed.info.isStartPage) {
      if (!chromeView) return null;
      const image = await chromeView.webContents.capturePage();
      return image.toDataURL();
    }
    const wasDetached = !attachedViews.has(managed.view);
    if (wasDetached && mainWindow) {
      mainWindow.contentView.addChildView(managed.view);
      const bounds = mainWindow.getContentBounds();
      const y = Math.max(0, Math.round(layoutMetrics.topBarHeight));
      managed.view.setBounds({ x: 0, y, width: bounds.width, height: Math.max(0, bounds.height - y) });
      await new Promise((r) => setTimeout(r, 90));
    }
    const image = await managed.view.webContents.capturePage();
    if (wasDetached) {
      try {
        mainWindow?.contentView.removeChildView(managed.view);
      } catch {
        // Ignore
      }
      syncViewBounds();
    }
    return image.toDataURL();
  });

  ipcMain.handle('tabs:capture-fullpage', async (_e, tabId: string): Promise<FullPageSliceResult | null> => {
    const managed = tabs.get(tabId);
    if (!managed?.view || managed.info.isStartPage) {
      if (!chromeView) return null;
      const img = await chromeView.webContents.capturePage();
      const sz = img.getSize();
      return { slices: [img.toDataURL()], viewportWidth: sz.width, viewportHeight: sz.height, totalHeight: sz.height };
    }
    const wasDetached = !attachedViews.has(managed.view);
    if (wasDetached && mainWindow) {
      mainWindow.contentView.addChildView(managed.view);
      const bounds = mainWindow.getContentBounds();
      const y = Math.max(0, Math.round(layoutMetrics.topBarHeight));
      managed.view.setBounds({ x: 0, y, width: bounds.width, height: Math.max(0, bounds.height - y) });
      await new Promise((r) => setTimeout(r, 90));
    }
    const wc = managed.view.webContents;
    const dims = (await wc.executeJavaScript(`
      (() => {
        window.__retinaOrigScrollY = window.scrollY;
        return {
          totalHeight: Math.min(16000, Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)),
          viewportHeight: window.innerHeight,
          viewportWidth: window.innerWidth
        };
      })()
    `)) as { totalHeight: number; viewportHeight: number; viewportWidth: number };

    const slices: string[] = [];
    for (let y = 0; y < dims.totalHeight; y += dims.viewportHeight) {
      await wc.executeJavaScript(`window.scrollTo(0, ${y})`);
      await new Promise((r) => setTimeout(r, 150));
      const img = await wc.capturePage();
      slices.push(img.toDataURL());
    }
    await wc.executeJavaScript(`window.scrollTo(0, window.__retinaOrigScrollY || 0)`).catch(() => {});
    if (wasDetached) {
      try {
        mainWindow?.contentView.removeChildView(managed.view);
      } catch {
        // Ignore
      }
      syncViewBounds();
    }
    return {
      slices,
      viewportWidth: dims.viewportWidth,
      viewportHeight: dims.viewportHeight,
      totalHeight: dims.totalHeight
    };
  });

  ipcMain.handle('tabs:save-png-dataurl', async (_e, dataUrl: string): Promise<string | null> => {
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    const res = await dialog.showSaveDialog({
      title: 'Save Screenshot',
      defaultPath: `retina-screenshot-${Date.now()}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }]
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, Buffer.from(base64, 'base64'));
    return res.filePath;
  });

  ipcMain.handle(
    'tabs:save-exported-image',
    async (_e, dataUrl: string, format: 'png' | 'jpg' | 'webp' | 'pdf'): Promise<string | null> => {
      const extMap = { png: 'png', jpg: 'jpg', webp: 'webp', pdf: 'pdf' } as const;
      const nameMap = {
        png: 'PNG Image',
        jpg: 'JPEG Image',
        webp: 'WebP Image',
        pdf: 'PDF Document'
      } as const;
      const res = await dialog.showSaveDialog({
        title: `Export Screenshot as ${format.toUpperCase()}`,
        defaultPath: `retina-screenshot-${Date.now()}.${extMap[format]}`,
        filters: [{ name: nameMap[format], extensions: [extMap[format]] }]
      });
      if (res.canceled || !res.filePath) return null;

      if (format === 'pdf') {
        const { BrowserWindow } = require('electron') as typeof import('electron');
        const hiddenWin = new BrowserWindow({
          show: false,
          webPreferences: { offscreen: true }
        });
        const html = `<html><body style="margin:0;background:#fff;"><img src="${dataUrl}" style="width:100%;height:auto;display:block;"/></body></html>`;
        await hiddenWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
        const pdfBuf = await hiddenWin.webContents.printToPDF({ printBackground: true });
        hiddenWin.destroy();
        fs.writeFileSync(res.filePath, pdfBuf);
        return res.filePath;
      }

      const base64 = dataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      fs.writeFileSync(res.filePath, Buffer.from(base64, 'base64'));
      return res.filePath;
    }
  );

  ipcMain.handle('tabs:save-page', async (_e, tabId: string): Promise<boolean> => {
    const managed = tabs.get(tabId);
    if (!managed?.view || managed.info.isStartPage || !mainWindow) return false;
    const safeTitle = (managed.info.title || 'page').replace(/[<>:"/\\|?*]+/g, '_').slice(0, 60);
    const res = await dialog.showSaveDialog({
      title: 'Save Page As',
      defaultPath: `${safeTitle}.html`,
      filters: [
        { name: 'Webpage, Complete', extensions: ['html', 'htm'] }
      ]
    });
    if (res.canceled || !res.filePath) return false;
    await managed.view.webContents.savePage(res.filePath, 'HTMLComplete');
    return true;
  });

  ipcMain.handle('tabs:screenshot', async (_e, tabId: string): Promise<string | null> => {
    const managed = tabs.get(tabId);
    const targetWc = managed?.view && !managed.info.isStartPage ? managed.view.webContents : chromeView?.webContents;
    if (!targetWc) return null;
    const image = await targetWc.capturePage();
    const res = await dialog.showSaveDialog({
      title: 'Save Screenshot',
      defaultPath: `retina-screenshot-${Date.now()}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }]
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, image.toPNG());
    return res.filePath;
  });

  ipcMain.handle('tabs:toggle-mobile', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (!managed?.view || managed.info.isStartPage) return;
    const nextMobile = !managed.info.isMobileView;
    managed.info.isMobileView = nextMobile;
    managed.view.webContents.setUserAgent(nextMobile ? MOBILE_UA : app.userAgentFallback);
    managed.view.webContents.reload();
    broadcastState();
  });

  ipcMain.handle('tabs:set-zoom', (_e, tabId: string, zoomFactor: number) => {
    const managed = tabs.get(tabId);
    if (!managed?.view || managed.info.isStartPage) return;
    const clamped = Math.max(0.5, Math.min(2.5, Number(zoomFactor.toFixed(2))));
    managed.info.zoomFactor = clamped;
    managed.view.webContents.setZoomFactor(clamped);
    broadcastState();
  });

  ipcMain.handle('tabs:open-split', (_e, tabId?: string) => {
    const current = tabs.get(activeTabId);
    if (!current) return;
    let targetId = tabId && tabId !== activeTabId && tabs.has(tabId) ? tabId : '';
    if (!targetId) {
      const sibling = tabOrder.find(
        (id) => id !== activeTabId && tabs.get(id)?.info.groupId === activeGroupId
      );
      if (sibling) {
        targetId = sibling;
      } else {
        const created = createTab({ groupId: activeGroupId, activate: false });
        targetId = created.id;
      }
    }
    splitLeftTabId = activeTabId;
    splitTabId = targetId;
    splitRatio = 0.5;
    syncViewBounds();
    broadcastState();
  });

  ipcMain.handle('tabs:close-split', () => {
    splitTabId = null;
    splitLeftTabId = null;
    syncViewBounds();
    broadcastState();
  });

  ipcMain.on('tabs:set-split-ratio', (_e, ratio: number) => {
    if (typeof ratio !== 'number' || Number.isNaN(ratio)) return;
    splitRatio = Math.min(0.8, Math.max(0.2, ratio));
    syncViewBounds();
    broadcastState();
  });

  ipcMain.handle('tabs:focus-split-pane', (_e, tabId: string) => {
    if (!splitTabId || (tabId !== activeTabId && tabId !== splitTabId)) return;
    if (tabId !== activeTabId) {
      const prev = activeTabId;
      activeTabId = tabId;
      splitTabId = prev;
      broadcastState();
    }
  });

  ipcMain.handle('tabs:search-across', (_e, query: string): TabSearchResult[] => {
    const q = query.trim().toLowerCase();
    const results: TabSearchResult[] = [];
    for (const id of tabOrder) {
      const managed = tabs.get(id);
      if (!managed) continue;
      const { title, url, favicon, groupId } = managed.info;
      const bodyText = tabTextSnippets.get(id) ?? '';
      if (!q) {
        results.push({
          tabId: id,
          title: title || 'New Tab',
          url,
          favicon,
          groupId,
          snippet: bodyText.slice(0, 110),
          score: 1
        });
        continue;
      }
      const tLow = (title || '').toLowerCase();
      const uLow = (url || '').toLowerCase();
      const bLow = bodyText.toLowerCase();
      let score = 0;
      if (tLow.includes(q)) score += 100;
      if (uLow.includes(q)) score += 60;
      const bodyIdx = bLow.indexOf(q);
      if (bodyIdx !== -1) score += 30;
      // Simple fuzzy subsequence check on title if no direct match
      if (score === 0) {
        let qi = 0;
        for (let ti = 0; ti < tLow.length && qi < q.length; ti++) {
          if (tLow[ti] === q[qi]) qi++;
        }
        if (qi === q.length) score += 15;
      }
      if (score > 0) {
        let snippet = '';
        if (bodyIdx !== -1) {
          const start = Math.max(0, bodyIdx - 35);
          snippet = (start > 0 ? '...' : '') + bodyText.slice(start, start + 120) + '...';
        } else if (bodyText) {
          snippet = bodyText.slice(0, 110);
        }
        results.push({
          tabId: id,
          title: title || 'New Tab',
          url,
          favicon,
          groupId,
          snippet,
          score
        });
      }
    }
    return results.sort((a, b) => b.score - a.score).slice(0, 30);
  });

  ipcMain.handle('tabs:hide-distractions', async (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (!managed?.view || managed.info.isStartPage) return;
    const isActive = zapperActiveTabs.has(tabId);
    if (isActive) {
      zapperActiveTabs.delete(tabId);
      await managed.view.webContents
        .executeJavaScript(`window.__retinaZapperStop && window.__retinaZapperStop();`)
        .catch(() => {});
      broadcastState();
      return;
    }

    zapperActiveTabs.add(tabId);
    broadcastState();
    await managed.view.webContents
      .executeJavaScript(`
        (() => {
          if (window.__retinaZapperStop) window.__retinaZapperStop();
          const styleId = '__retina_zapper_style__';
          let st = document.getElementById(styleId);
          if (!st) {
            st = document.createElement('style');
            st.id = styleId;
            st.textContent = '.__retina_zap_hover__ { outline: 2px dashed #007aff !important; outline-offset: 2px !important; background-color: rgba(0, 122, 255, 0.08) !important; cursor: crosshair !important; }';
            document.head.appendChild(st);
          }
          const banner = document.createElement('div');
          banner.id = '__retina_zap_banner__';
          Object.assign(banner.style, {
            position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)',
            zIndex: '2147483647', padding: '6px 10px 6px 14px', borderRadius: '999px',
            background: 'rgba(18, 22, 34, 0.94)', color: '#fff', fontSize: '12px',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            boxShadow: '0 8px 24px rgba(0,0,0,0.38)', display: 'flex', alignItems: 'center', gap: '8px',
            border: '1px solid rgba(255,255,255,0.22)'
          });
          const label = document.createElement('span');
          label.textContent = 'Select items to hide (0)';
          const doneBtn = document.createElement('button');
          doneBtn.type = 'button';
          doneBtn.textContent = '✓ Done';
          Object.assign(doneBtn.style, {
            border: 'none', borderRadius: '999px', padding: '4px 10px', cursor: 'pointer',
            background: '#0a84ff', color: '#fff', fontWeight: '700', fontSize: '11.5px'
          });
          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.textContent = '✕ Cancel';
          Object.assign(cancelBtn.style, {
            border: '1px solid rgba(255,255,255,0.25)', borderRadius: '999px', padding: '4px 10px', cursor: 'pointer',
            background: 'transparent', color: '#ff6961', fontWeight: '600', fontSize: '11.5px'
          });
          banner.appendChild(label);
          banner.appendChild(doneBtn);
          banner.appendChild(cancelBtn);
          document.body.appendChild(banner);

          let hovered = null;
          const pending = [];
          const updateCount = () => {
            label.textContent = 'Select items to hide (' + pending.length + ')';
          };

          const makeSelector = (el) => {
            if (!el || el.nodeType !== 1) return '';
            if (el.id && /^[A-Za-z][\\w-]*$/.test(el.id)) return '#' + CSS.escape(el.id);
            const parts = [];
            let cur = el;
            while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement) {
              let seg = cur.tagName.toLowerCase();
              if (cur.id && /^[A-Za-z][\\w-]*$/.test(cur.id)) {
                parts.unshift('#' + CSS.escape(cur.id));
                break;
              }
              const siblings = cur.parentElement
                ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName)
                : [];
              if (siblings.length > 1) {
                seg += ':nth-of-type(' + (siblings.indexOf(cur) + 1) + ')';
              }
              parts.unshift(seg);
              cur = cur.parentElement;
            }
            return parts.join(' > ');
          };

          const onOver = (e) => {
            const t = e.target;
            if (!t || t === document.body || t === document.documentElement || banner.contains(t)) return;
            if (hovered && hovered !== t) hovered.classList.remove('__retina_zap_hover__');
            hovered = t;
            hovered.classList.add('__retina_zap_hover__');
          };
          const onClick = (e) => {
            const t = e.target;
            if (banner.contains(t)) return;
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (!t || t === document.body || t === document.documentElement) return;
            t.classList.remove('__retina_zap_hover__');
            const sel = makeSelector(t);
            const prevDisplay = t.style.getPropertyValue('display');
            const prevPriority = t.style.getPropertyPriority('display');
            t.style.setProperty('display', 'none', 'important');
            if (sel) {
              pending.push({ el: t, sel, prevDisplay, prevPriority });
              updateCount();
            }
          };
          const cleanup = () => {
            document.removeEventListener('mouseover', onOver, true);
            document.removeEventListener('click', onClick, true);
            document.removeEventListener('keydown', onKey, true);
            if (hovered) hovered.classList.remove('__retina_zap_hover__');
            banner.remove();
            st.remove();
            delete window.__retinaZapperStop;
          };
          const cancelAll = () => {
            for (const item of pending) {
              if (item.prevDisplay) {
                item.el.style.setProperty('display', item.prevDisplay, item.prevPriority);
              } else {
                item.el.style.removeProperty('display');
              }
            }
            pending.length = 0;
            cleanup();
            console.log('__RETINA_ZAP_STOP__');
          };
          const commitAll = () => {
            const selectors = pending.map((p) => p.sel);
            cleanup();
            console.log('__RETINA_ZAP_COMMIT__:' + JSON.stringify(selectors));
          };
          doneBtn.addEventListener('click', (e) => { e.stopPropagation(); commitAll(); });
          cancelBtn.addEventListener('click', (e) => { e.stopPropagation(); cancelAll(); });
          const onKey = (e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              cancelAll();
            } else if (e.key === 'Enter') {
              e.preventDefault();
              commitAll();
            }
          };
          window.__retinaZapperStop = cancelAll;
          document.addEventListener('mouseover', onOver, true);
          document.addEventListener('click', onClick, true);
          document.addEventListener('keydown', onKey, true);
        })();
      `)
      .catch(() => {});
  });

  ipcMain.handle('tabs:restore-hidden', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (!managed || managed.info.isStartPage) return;
    store.clearHiddenSelectors(managed.info.url);
    zapperActiveTabs.delete(tabId);
    managed.view?.webContents.reload();
    broadcastState();
  });

  ipcMain.handle('tabs:dismiss-scam-warning', (_e, tabId: string) => {
    const existing = tabScamRisks.get(tabId);
    if (existing) {
      tabScamRisks.set(tabId, { ...existing, dismissed: true });
      broadcastState();
    }
  });

  ipcMain.handle('incursion:dismiss-popup', (_e, tabId: string) => {
    const existing = tabIncursionStates.get(tabId);
    if (existing) {
      tabIncursionStates.set(tabId, { ...existing, popupDismissed: true });
      broadcastState();
    }
  });

  ipcMain.handle('incursion:dismiss-ad-alert', (_e, tabId: string) => {
    const existing = tabIncursionStates.get(tabId);
    if (existing) {
      tabIncursionStates.set(tabId, { ...existing, adAlertDismissed: true });
      broadcastState();
    }
  });

  ipcMain.handle('incursion:close-website', (_e, tabId: string, blockDomain?: boolean) => {
    const managed = tabs.get(tabId);
    if (!managed) return;
    if (blockDomain && managed.info.url.startsWith('http')) {
      try {
        const host = new URL(managed.info.url).hostname.replace(/^www\./, '');
        if (host) {
          store.blockWebsiteForProfile(store.getData().settings.activeProfileId, host);
        }
      } catch {
        // Ignore invalid URL
      }
    }
    closeTab(tabId);
  });

  ipcMain.handle('incursion:block-request-domain', (_e, tabId: string, hostname: string) => {
    const clean = hostname.trim().toLowerCase().replace(/^www\./, '');
    if (clean) {
      store.blockWebsiteForProfile(store.getData().settings.activeProfileId, clean);
    }
    const existing = tabIncursionStates.get(tabId);
    if (existing) {
      tabIncursionStates.set(tabId, {
        ...existing,
        requests: existing.requests.map((r) =>
          r.hostname.replace(/^www\./, '') === clean ? { ...r, action: 'blocked' as const } : r
        )
      });
    }
    broadcastState();
  });

  ipcMain.handle('incursion:escape-ad-gate', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (!managed || managed.info.isStartPage || !managed.view) return;
    managed.view.webContents.insertCSS(AD_GHOST_CSS).catch(() => {});
    managed.view.webContents
      .executeJavaScript(
        getIncursionAndAdGhostScript({
          adGhostEnabled: true,
          incursionShieldEnabled: true,
          forceGateEscape: true
        })
      )
      .catch(() => {});
  });

  ipcMain.handle('system:get-specs', () => getSystemSpecsProfile(store.getData().settings));
  ipcMain.handle('system:set-edition', (_e, edition: AppEdition) => {
    store.updateSettings(getEditionSettingsPatch(edition));
    suspendInactiveTabs();
    broadcastState();
    return getSystemSpecsProfile(store.getData().settings);
  });

  ipcMain.handle('media-engine:update', (_e, patch: Partial<MediaEngineConfig>) => {
    const current = store.getData().settings.mediaEngine ?? DEFAULT_MEDIA_ENGINE;
    const next: MediaEngineConfig = { ...current, ...patch };
    store.updateSettings({ mediaEngine: next });
    const css = getMediaEngineCSS(next);
    const script = getMediaEngineScript(next);
    for (const tab of tabs.values()) {
      if (tab.view && !tab.info.isStartPage && tab.info.url.startsWith('http')) {
        if (css) tab.view.webContents.insertCSS(css).catch(() => {});
        tab.view.webContents.executeJavaScript(script).catch(() => {});
      }
    }
    broadcastState();
    return next;
  });

  ipcMain.handle('notifications:show', (_e, item: Omit<DynamicNotificationItem, 'id' | 'createdAt'>) => {
    dynamicIsland?.show({
      ...item,
      id: `notif-${Date.now()}`,
      createdAt: Date.now()
    });
  });

  ipcMain.handle('notifications:set-dnd', (_e, enabled: boolean) => {
    store.updateSettings({ notificationsDnd: enabled, notificationsSnoozedUntil: 0 });
    if (enabled) dynamicIsland?.hide();
    broadcastState();
  });

  ipcMain.handle('notifications:snooze', (_e, minutes: number) => {
    store.updateSettings({ notificationsSnoozedUntil: Date.now() + Math.max(1, minutes) * 60_000 });
    dynamicIsland?.hide();
    broadcastState();
  });

  ipcMain.handle('shortcuts:toggle-overlay', () => {
    return shortcutsOverlay?.toggle() ?? false;
  });

  ipcMain.handle('browser:confirm-exit-action', (_e, action: 'close-all' | 'close-tab' | 'cancel') => {
    if (action === 'close-tab') {
      if (activeTabId) closeTab(activeTabId);
      return;
    }
    if (action === 'close-all') {
      const toSave: SavedSessionTab[] = tabOrder
        .map((id) => tabs.get(id)?.info)
        .filter((info): info is TabInfo =>
          Boolean(info && !info.isPinned && !info.isPrivate && !info.isStartPage && info.url.startsWith('http'))
        )
        .map((info) => ({
          url: info.url,
          title: info.title,
          groupId: info.groupId,
          containerId: info.containerId
        }));
      store.setSavedSessionTabs(toSave);
      allowAppClose = true;
      mainWindow?.close();
    }
  });

  ipcMain.handle('browser:restore-session-tabs', (_e, reload: boolean) => {
    const toRestore = [...sessionRestoreTabs];
    sessionRestoreTabs = [];
    store.setSavedSessionTabs([]);
    if (reload && toRestore.length > 0) {
      toRestore.forEach((t, idx) => {
        createTab({
          url: t.url,
          groupId: t.groupId || activeGroupId,
          containerId: t.containerId || activeContainerId,
          activate: idx === toRestore.length - 1
        });
      });
    }
    broadcastState();
  });

  // Family Safety (Parent / Multi-Child, Content Filter, History, Screen Time, Access Requests)
  const verifyParentAuth = async (pin?: string, useBiometric?: boolean): Promise<{ ok: boolean; error?: string }> => {
    const fsView = store.getFamilySafetyView();
    if (useBiometric) {
      if (process.platform === 'darwin') {
        try {
          await systemPreferences.promptTouchID('Verify Parent Identity (.BROWSER Family Safety)');
          return { ok: true };
        } catch {
          return { ok: false, error: 'Fingerprint / Touch ID verification cancelled.' };
        }
      }
      if (process.platform === 'win32') {
        const { execFile } = require('child_process') as typeof import('child_process');
        const helloOk = await new Promise<boolean>((resolve) => {
          const ps =
            'Add-Type -AssemblyName System.Runtime.WindowsRuntime;' +
            '$null = [Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime];' +
            '$op = [Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync("Verify Parent Identity for Family Safety");' +
            'while ($op.Status -eq 0) { Start-Sleep -Milliseconds 100 };' +
            'if ($op.GetResults() -eq "Verified") { exit 0 } else { exit 1 }';
          execFile('powershell', ['-NoProfile', '-Command', ps], { timeout: 30_000 }, (err) => {
            resolve(!err);
          });
        });
        if (helloOk) return { ok: true };
        return { ok: false, error: 'Windows Hello / Fingerprint verification failed or unavailable — enter Parent Password.' };
      }
    }
    if (!fsView.hasParentPin) return { ok: true };
    if (store.verifyFamilyParentPin(pin || '')) return { ok: true };
    return { ok: false, error: 'Incorrect Parent Password.' };
  };

  ipcMain.handle('family:set-enabled', (_e, enabled: boolean) => {
    store.setFamilyEnabled(enabled);
    broadcastState();
  });
  ipcMain.handle('family:set-parent-pin', (_e, pin: string) => {
    store.setFamilyParentPin(pin);
    broadcastState();
  });
  ipcMain.handle('family:set-biometric', (_e, enabled: boolean) => {
    store.setFamilyBiometric(enabled);
    broadcastState();
  });
  ipcMain.handle('family:verify-parent', (_e, pin?: string, useBiometric?: boolean) => {
    return verifyParentAuth(pin, useBiometric);
  });
  ipcMain.handle('family:set-role', (_e, role: FamilyRole, childId?: string | null) => {
    store.setFamilyActiveRole(role, childId);
    familyLanSync?.refreshAdvertisement();
    broadcastState();
  });
  ipcMain.handle('family:add-child', (_e, name: string) => {
    const child = store.addFamilyChild(name);
    familyLanSync?.syncNow();
    broadcastState();
    return child;
  });
  ipcMain.handle('family:update-child', (_e, childId: string, patch: Partial<FamilyChildProfile>) => {
    store.updateFamilyChild(childId, patch);
    familyLanSync?.syncNow();
    broadcastState();
  });
  ipcMain.handle('family:remove-child', (_e, childId: string) => {
    store.removeFamilyChild(childId);
    broadcastState();
  });
  ipcMain.handle('family:resolve-request', (_e, reqId: string, approve: boolean) => {
    store.resolveFamilyAccessRequest(reqId, approve);
    familyLanSync?.syncNow();
    broadcastState();
  });
  ipcMain.handle('family:connect-lan', (_e, ipOrHostPort: string) => {
    if (!familyLanSync) return { ok: false, error: 'Family LAN sync not initialized.' };
    return familyLanSync.connectToPeer(ipOrHostPort);
  });
  ipcMain.handle('family:refresh-lan', () => {
    familyLanSync?.refreshAdvertisement();
    broadcastState();
  });
  ipcMain.handle('family:unlock-screentime', async (_e, pin?: string, useBiometric?: boolean, bonusMinutes = 30) => {
    const check = await verifyParentAuth(pin, useBiometric);
    if (!check.ok) return check;
    const fsView = store.getFamilySafetyView();
    if (fsView.activeChildId) {
      const child = fsView.children.find((c) => c.id === fsView.activeChildId);
      if (child) {
        store.updateFamilyChild(child.id, {
          screenTimeLimitMinutes: child.screenTimeUsedMinutes + bonusMinutes
        });
      }
    }
    broadcastState();
    return { ok: true };
  });

  ipcMain.handle('ai:set-api-key', (_e, apiKey: string) => {
    store.setGeminiApiKey(apiKey);
    broadcastState();
  });

  ipcMain.handle('ai:summarize-tab', async (_e, tabId: string, question?: string): Promise<AISummaryResult> => {
    const apiKey = store.getGeminiApiKey();
    if (!apiKey) {
      return {
        ok: false,
        error: 'Gemini API key not configured. Add it in Settings → Privacy, Search and Services.'
      };
    }
    const article = await extractArticleForTab(tabId);
    if (!article || !article.textContent.trim()) {
      return { ok: false, error: 'Could not extract readable text from this page.' };
    }
    const prompt = question?.trim()
      ? `You are .BROWSER AI Assistant. Based on the following web page ("${article.title}" - ${article.url}), answer the user's question concisely and accurately.\n\nQuestion: ${question.trim()}\n\nPage content:\n${article.textContent.slice(0, 12000)}`
      : `Summarize the following web page ("${article.title}" - ${article.url}). Return ONLY valid JSON with keys "summary" (2-3 crisp sentences) and "bullets" (array of 3-5 concise key bullet points).\n\nPage content:\n${article.textContent.slice(0, 12000)}`;

    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3 }
          })
        }
      );
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return { ok: false, error: `Gemini API error (${resp.status}): ${errText.slice(0, 160)}` };
      }
      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      if (!rawText) {
        return { ok: false, error: 'Gemini returned an empty response.' };
      }
      if (question?.trim()) {
        return { ok: true, title: article.title, answer: rawText };
      }
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      try {
        const parsed = JSON.parse(cleaned) as { summary?: string; bullets?: string[] };
        return {
          ok: true,
          title: article.title,
          summary: parsed.summary || rawText,
          bullets: Array.isArray(parsed.bullets) ? parsed.bullets : []
        };
      } catch {
        const lines = rawText.split('\n').map((l) => l.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
        return {
          ok: true,
          title: article.title,
          summary: lines[0] || rawText,
          bullets: lines.slice(1, 6)
        };
      }
    } catch (err) {
      return { ok: false, error: `Network error calling Gemini API: ${(err as Error).message}` };
    }
  });

  ipcMain.handle('tabs:extract-reader', async (_e, tabId: string): Promise<ReaderArticle | null> => {
    return extractArticleForTab(tabId);
  });

  ipcMain.handle('pdf:read-bytes', async (_e, pdfUrl: string): Promise<number[] | null> => {
    try {
      if (pdfUrl.startsWith('file:///')) {
        const localPath = decodeURIComponent(pdfUrl.replace(/^file:\/\/\//i, ''));
        const buf = fs.readFileSync(localPath);
        return Array.from(new Uint8Array(buf));
      }
      if (/^https?:\/\//i.test(pdfUrl)) {
        const res = await fetch(pdfUrl);
        if (!res.ok) return null;
        const ab = await res.arrayBuffer();
        return Array.from(new Uint8Array(ab));
      }
      return null;
    } catch {
      return null;
    }
  });

  ipcMain.handle('pdf:save-edited', async (_e, bytes: number[], defaultName: string): Promise<string | null> => {
    const res = await dialog.showSaveDialog({
      title: 'Export Modified PDF',
      defaultPath: path.join(app.getPath('downloads'), defaultName || 'annotated.pdf'),
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, Buffer.from(bytes));
    return res.filePath;
  });

  ipcMain.handle('vault:create-folder', (_e, name: string) => {
    store.createResearchFolder(name);
    broadcastState();
  });

  ipcMain.handle('vault:delete-folder', (_e, folderId: string) => {
    store.deleteResearchFolder(folderId);
    broadcastState();
  });

  ipcMain.handle('vault:add-clip', (_e, folderId: string, quote: string, url: string, title: string, aiSummary?: string) => {
    store.addResearchClip(folderId, { quote, url, title, aiSummary });
    broadcastState();
  });

  ipcMain.handle('vault:remove-clip', (_e, folderId: string, clipId: string) => {
    store.removeResearchClip(folderId, clipId);
    broadcastState();
  });

  ipcMain.handle('vault:export-markdown', async (_e, folderId: string): Promise<string | null> => {
    const folder = store.getResearchFolders().find((f) => f.id === folderId);
    if (!folder) return null;
    const safeName = folder.name.replace(/[^\w.-]+/g, '_');
    const res = await dialog.showSaveDialog({
      title: 'Export Research Folder as Markdown',
      defaultPath: path.join(app.getPath('downloads'), `${safeName}.md`),
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });
    if (res.canceled || !res.filePath) return null;
    const lines: string[] = [`# ${folder.name}`, '', `Exported: ${new Date().toLocaleString()}`, ''];
    for (const clip of folder.clips) {
      lines.push(`## ${clip.title || clip.url}`);
      lines.push(`- **Source**: [${clip.url}](${clip.url})`);
      lines.push(`- **Saved**: ${new Date(clip.createdAt).toLocaleString()}`);
      lines.push('');
      lines.push(`> ${clip.quote.replace(/\n/g, '\n> ')}`);
      if (clip.aiSummary) {
        lines.push('');
        lines.push(`**AI Summary:** ${clip.aiSummary}`);
      }
      lines.push('');
      lines.push('---');
      lines.push('');
    }
    fs.writeFileSync(res.filePath, lines.join('\n'), 'utf-8');
    return res.filePath;
  });

  ipcMain.handle('offline:save-tab', async (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    if (!managed?.view || managed.info.isStartPage) {
      return { ok: false, message: 'Open a web page first to save offline.' };
    }
    try {
      const offlineDir = path.join(app.getPath('userData'), 'offline-library');
      fs.mkdirSync(offlineDir, { recursive: true });
      const safeTitle = (managed.info.title || 'page').replace(/[^\w.-]+/g, '_').slice(0, 48);
      const filePath = path.join(offlineDir, `${safeTitle}-${Date.now()}.mhtml`);
      await managed.view.webContents.savePage(filePath, 'MHTML');
      const stat = fs.statSync(filePath);
      store.addOfflinePage({
        id: makeId('offline'),
        title: managed.info.title || managed.info.url,
        url: managed.info.url,
        filePath,
        savedAt: Date.now(),
        sizeBytes: stat.size
      });
      broadcastState();
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    }
  });

  ipcMain.handle('offline:remove', (_e, id: string) => {
    const removed = store.removeOfflinePage(id);
    if (removed?.filePath) {
      try {
        if (fs.existsSync(removed.filePath)) fs.unlinkSync(removed.filePath);
      } catch {
        // Ignore
      }
    }
    broadcastState();
  });

  ipcMain.handle('tabs:find', (_e, tabId: string, text: string, forward: boolean) => {
    const managed = tabs.get(tabId);
    if (!managed?.view || !text) return;
    managed.view.webContents.findInPage(text, { forward });
  });

  ipcMain.handle('tabs:stop-find', (_e, tabId: string) => {
    const managed = tabs.get(tabId);
    managed?.view?.webContents.stopFindInPage('clearSelection');
  });

  ipcMain.handle('groups:create', (_e, name: string, color: TabGroupColor, isPrivate: boolean) => {
    const id = makeId(isPrivate ? 'priv' : 'grp');
    const newGroup: TabGroup = { id, name: name.trim() || (isPrivate ? 'Private' : 'Group'), color, isPrivate };
    groups.push(newGroup);
    store.setGroups(groups);
    activeGroupId = id;
    createTab({ groupId: id, activate: true });
  });

  ipcMain.handle('groups:activate', (_e, groupId: string) => {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return;
    activeGroupId = groupId;
    const groupTabs = tabOrder.filter((id) => tabs.get(id)?.info.groupId === groupId);
    if (groupTabs.length > 0) {
      activeTabId = groupTabs[0];
    } else {
      createTab({ groupId, activate: true });
      return;
    }
    isReaderModeActive = false;
    syncViewBounds();
    broadcastState();
  });

  ipcMain.handle('groups:rename', (_e, groupId: string, name: string) => {
    groups = groups.map((g) => (g.id === groupId ? { ...g, name: name.trim() || g.name } : g));
    store.setGroups(groups);
    broadcastState();
  });

  ipcMain.handle('groups:delete', (_e, groupId: string) => {
    if (groups.length <= 1) return;
    const toClose = tabOrder.filter((id) => tabs.get(id)?.info.groupId === groupId);
    groups = groups.filter((g) => g.id !== groupId);
    store.setGroups(groups);

    for (const tid of toClose) {
      const m = tabs.get(tid);
      if (m?.view && !m.view.webContents.isDestroyed()) {
        detachView(m.view);
        m.view.webContents.close();
      }
      tabs.delete(tid);
      const idx = tabOrder.indexOf(tid);
      if (idx !== -1) tabOrder.splice(idx, 1);
    }

    if (activeGroupId === groupId) {
      activeGroupId = groups[0].id;
      const firstTab = tabOrder.find((id) => tabs.get(id)?.info.groupId === activeGroupId);
      if (firstTab) {
        activeTabId = firstTab;
      } else {
        createTab({ groupId: activeGroupId, activate: true });
        return;
      }
    }
    syncViewBounds();
    broadcastState();
  });

  ipcMain.handle('containers:create', (_e, name: string, color: TabGroupColor, autoShutMinutes: number | null) => {
    const id = makeId('ctr');
    containers.push({
      id,
      name: name.trim() || 'Container',
      color,
      autoShutMinutes,
      lastActivityAt: Date.now()
    });
    activeContainerId = id;
    createTab({ groupId: activeGroupId, containerId: id, activate: true });
  });

  ipcMain.handle('containers:activate', (_e, containerId: string) => {
    const c = containers.find((x) => x.id === containerId);
    if (!c) return;
    c.lastActivityAt = Date.now();
    activeContainerId = containerId;
    const existingTab = tabOrder.find((id) => tabs.get(id)?.info.containerId === containerId);
    if (existingTab) {
      activateTab(existingTab);
    } else {
      createTab({ groupId: activeGroupId, containerId, activate: true });
    }
  });

  ipcMain.handle('containers:set-timer', (_e, containerId: string, autoShutMinutes: number | null) => {
    const c = containers.find((x) => x.id === containerId);
    if (!c) return;
    c.autoShutMinutes = autoShutMinutes;
    c.lastActivityAt = Date.now();
    broadcastState();
  });

  ipcMain.handle('containers:shut-now', (_e, containerId: string) => {
    shutContainerTabs(containerId);
  });

  ipcMain.handle('containers:delete', (_e, containerId: string) => {
    if (containerId === 'container-main') return;
    containers = containers.filter((c) => c.id !== containerId);
    shutContainerTabs(containerId);
  });

  ipcMain.handle('bookmarks:add', (_e, item: Omit<BookmarkItem, 'id' | 'createdAt'>) => {
    store.addBookmark({ ...item, id: makeId('bm'), createdAt: Date.now() });
    broadcastState();
  });

  ipcMain.handle('bookmarks:update', (_e, id: string, title: string, url: string) => {
    store.updateBookmark(id, title, url);
    broadcastState();
  });

  ipcMain.handle('bookmarks:remove', (_e, id: string) => {
    store.removeBookmark(id);
    broadcastState();
  });

  ipcMain.handle('reading:add', (_e, title: string, url: string, excerpt?: string) => {
    store.addReadingListItem({ id: makeId('rl'), title, url, excerpt, isRead: false, addedAt: Date.now() });
    broadcastState();
  });

  ipcMain.handle('reading:toggle', (_e, id: string) => {
    store.toggleReadingListRead(id);
    broadcastState();
  });

  ipcMain.handle('reading:remove', (_e, id: string) => {
    store.removeReadingListItem(id);
    broadcastState();
  });

  ipcMain.handle('history:clear', () => {
    store.clearHistory();
    broadcastState();
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<BrowserSettings>) => {
    const updated = store.updateSettings(patch);
    if (patch.disableWebsiteAnimations !== undefined || patch.highVisibilityFocusOutline !== undefined || patch.enhanceVideos !== undefined) {
      for (const managed of tabs.values()) {
        if (managed.view && !managed.info.isStartPage) {
          if (patch.disableWebsiteAnimations === true) {
            managed.view.webContents.insertCSS(DISABLE_ANIMATIONS_CSS).catch(() => {});
          } else if (patch.highVisibilityFocusOutline === true) {
            managed.view.webContents.insertCSS(HIGH_VISIBILITY_FOCUS_CSS).catch(() => {});
          } else if (patch.enhanceVideos === true) {
            managed.view.webContents.insertCSS(ENHANCE_VIDEOS_CSS).catch(() => {});
          } else {
            managed.view.webContents.reload();
          }
        }
      }
    }
    if (patch.defaultPageZoom !== undefined) {
      for (const managed of tabs.values()) {
        if (managed.view && !managed.info.isStartPage) {
          managed.info.zoomFactor = updated.defaultPageZoom;
          managed.view.webContents.setZoomFactor(updated.defaultPageZoom);
        }
      }
    }
    broadcastState();
  });

  ipcMain.handle('settings:pick-wallpaper', async (): Promise<boolean> => {
    const res = await dialog.showOpenDialog({
      title: 'Choose Background Wallpaper',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
    });
    if (res.canceled || res.filePaths.length === 0) return false;
    const filePath = res.filePaths[0];
    const ext = path.extname(filePath).toLowerCase().replace('.', '') || 'png';
    const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
    const base64 = fs.readFileSync(filePath).toString('base64');
    store.updateSettings({
      wallpaperId: 'custom',
      customWallpaperDataUrl: `data:${mime};base64,${base64}`
    });
    broadcastState();
    return true;
  });

  ipcMain.handle('profiles:create', (_e, name: string, color: TabGroupColor) => {
    const id = makeId('profile');
    store.addProfile({ id, name: name.trim() || 'Profile', color });
    store.updateSettings({ activeProfileId: id });
    broadcastState();
  });

  ipcMain.handle('profiles:delete', (_e, profileId: string, pin?: string) => {
    const target = store.getData().profiles.find((p) => p.id === profileId);
    if (!target) return { ok: false, error: 'Profile not found.' };
    if (target.lockEnabled) {
      const verify = store.verifyProfileLock(profileId, pin ?? '');
      if (!verify.ok) {
        return { ok: false, error: verify.message || 'Incorrect password/PIN for this profile.' };
      }
    }
    const res = store.deleteProfile(profileId);
    if (res.ok) {
      broadcastState();
    }
    return res;
  });

  ipcMain.handle('profiles:switch', (_e, profileId: string) => {
    const block = store.isProfileBlocked(profileId);
    if (block.blocked) {
      return {
        ok: false,
        message:
          block.durationMinutes === 30
            ? 'This profile is blocked for 30 minutes due to consecutive failed attempts.'
            : 'This profile is locked for 10 minutes due to multiple wrong PIN attempts.'
      };
    }
    if (profileId === 'profile-guest' && !store.getData().profiles.some((p) => p.id === 'profile-guest')) {
      store.addProfile({ id: 'profile-guest', name: 'Guest', color: 'gray' });
    }
    store.updateSettings({ activeProfileId: profileId });
    broadcastState();
    return { ok: true };
  });

  ipcMain.handle('profiles:sign-in', (_e, profileId: string, displayName: string, email: string) => {
    if (store.isProfileBlocked(profileId).blocked) return;
    store.setProfileAccount(profileId, {
      displayName: displayName.trim() || 'User',
      email: email.trim(),
      signedInAt: Date.now()
    });
    broadcastState();
  });

  ipcMain.handle('profiles:sign-out', (_e, profileId: string) => {
    if (store.isProfileBlocked(profileId).blocked) return;
    store.setProfileAccount(profileId, null);
    broadcastState();
  });

  ipcMain.handle('profiles:set-lock', (_e, profileId: string, enabled: boolean, pin?: string) => {
    const block = store.isProfileBlocked(profileId);
    if (block.blocked) {
      return { ok: false, message: 'Profile is currently blocked. Cannot modify lock settings.' };
    }
    const target = store.getData().profiles.find((p) => p.id === profileId);
    if (!enabled && target?.lockEnabled) {
      const check = store.verifyProfileLock(profileId, pin || '');
      if (!check.ok) {
        broadcastState();
        return { ok: false, message: check.message || 'Current PIN is required to turn off Browser Lock.' };
      }
    }
    store.setProfileLock(profileId, enabled, pin);
    broadcastState();
    return { ok: true };
  });

  ipcMain.handle('profiles:verify-lock', async (_e, profileId: string, pin?: string, useBiometric?: boolean) => {
    if (useBiometric) {
      if (process.platform === 'darwin') {
        try {
          const { systemPreferences } = require('electron') as typeof import('electron');
          await systemPreferences.promptTouchID('Unlock .BROWSER Profile');
          store.clearProfileLockout(profileId);
          broadcastState();
          return { ok: true };
        } catch {
          return { ok: false, message: 'Biometric verification cancelled or failed.' };
        }
      }
      return { ok: false, message: 'Biometric verification is unavailable on this device — enter your PIN.' };
    }
    const result = store.verifyProfileLock(profileId, pin || '');
    broadcastState();
    return result;
  });

  ipcMain.handle('profiles:set-security-question', (_e, profileId: string, question: string, answer: string) => {
    if (store.isProfileBlocked(profileId).blocked) return;
    store.setProfileSecurityQuestion(profileId, question, answer);
    broadcastState();
  });

  ipcMain.handle('profiles:update-pin', (_e, profileId: string, oldPin: string, newPin: string) => {
    if (store.isProfileBlocked(profileId).blocked) {
      return { ok: false, lockedOut: true, message: 'Profile is currently blocked.' };
    }
    const result = store.updateProfilePin(profileId, oldPin, newPin);
    broadcastState();
    return result;
  });

  ipcMain.handle('profiles:reset-pin-security', (_e, profileId: string, answer: string, newPin: string) => {
    if (store.isProfileBlocked(profileId).blocked) {
      return { ok: false, lockedOut: true, message: 'Profile is currently blocked. Try again after the block expires.' };
    }
    const result = store.resetProfilePinWithSecurityAnswer(profileId, answer, newPin);
    broadcastState();
    return result;
  });

  ipcMain.handle('profiles:block-website', (_e, profileId: string, urlOrHost: string) => {
    if (store.isProfileBlocked(profileId).blocked) return;
    const host = store.blockWebsiteForProfile(profileId, urlOrHost);
    if (host && store.getData().settings.activeProfileId === profileId) {
      for (const managed of tabs.values()) {
        if (!managed.info.isStartPage && !managed.info.isPrivate && store.isWebsiteBlockedForActiveProfile(managed.info.url)) {
          managed.info.title = 'Website Blocked';
          managed.info.isLoading = false;
          managed.view?.webContents.loadURL(getBlockedWebsiteDataUrl(managed.info.url)).catch(() => {});
        }
      }
    }
    broadcastState();
  });

  ipcMain.handle('profiles:unblock-website', (_e, profileId: string, host: string) => {
    if (store.isProfileBlocked(profileId).blocked) return;
    store.unblockWebsiteForProfile(profileId, host);
    broadcastState();
  });

  ipcMain.handle('profiles:import-data', async (_e, source: 'chrome' | 'edge' | 'html') => {
    let importedCount = 0;

    if (source === 'html') {
      const res = await dialog.showOpenDialog({
        title: 'Import Bookmarks HTML File',
        properties: ['openFile'],
        filters: [{ name: 'HTML Bookmarks', extensions: ['html', 'htm'] }]
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { importedCount: 0, message: 'Import cancelled.' };
      }
      const html = fs.readFileSync(res.filePaths[0], 'utf-8');
      const regex = /<A\s+[^>]*HREF="(https?:\/\/[^"]+)"[^>]*>([^<]+)<\/A>/gi;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(html)) !== null && importedCount < 200) {
        const beforeCount = store.getData().bookmarks.length;
        store.addBookmark({
          id: makeId('bm'),
          title: match[2].trim() || match[1],
          url: match[1],
          folder: 'Imported',
          createdAt: Date.now()
        });
        if (store.getData().bookmarks.length > beforeCount) importedCount += 1;
      }
      broadcastState();
      return { importedCount, message: `Imported ${importedCount} bookmark(s) from HTML file.` };
    }

    const localAppData = process.env.LOCALAPPDATA || '';
    const bookmarkPath =
      source === 'chrome'
        ? path.join(localAppData, 'Google', 'Chrome', 'User Data', 'Default', 'Bookmarks')
        : path.join(localAppData, 'Microsoft', 'Edge', 'User Data', 'Default', 'Bookmarks');

    if (!fs.existsSync(bookmarkPath)) {
      return {
        importedCount: 0,
        message: `No local ${source === 'chrome' ? 'Google Chrome' : 'Microsoft Edge'} bookmarks found. Try importing an HTML bookmarks file.`
      };
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(bookmarkPath, 'utf-8')) as {
        roots?: Record<string, unknown>;
      };
      const walk = (node: unknown): void => {
        if (!node || typeof node !== 'object' || importedCount >= 200) return;
        const n = node as { type?: string; name?: string; url?: string; children?: unknown[] };
        if (n.type === 'url' && n.url && /^https?:\/\//i.test(n.url)) {
          const beforeCount = store.getData().bookmarks.length;
          store.addBookmark({
            id: makeId('bm'),
            title: n.name || n.url,
            url: n.url,
            folder: 'Imported',
            createdAt: Date.now()
          });
          if (store.getData().bookmarks.length > beforeCount) importedCount += 1;
        }
        if (Array.isArray(n.children)) {
          for (const child of n.children) walk(child);
        }
      };
      if (parsed.roots) {
        for (const root of Object.values(parsed.roots)) walk(root);
      }
      broadcastState();
      return {
        importedCount,
        message: `Imported ${importedCount} bookmark(s) from ${source === 'chrome' ? 'Google Chrome' : 'Microsoft Edge'}.`
      };
    } catch {
      return { importedCount: 0, message: 'Failed to parse browser bookmarks file.' };
    }
  });

  ipcMain.handle('permissions:set', (_e, origin: string, patch: Partial<SitePermissionEntry>) => {
    store.setSitePermission(origin, patch);
    broadcastState();
  });

  ipcMain.handle('permissions:remove', (_e, origin: string) => {
    store.removeSitePermission(origin);
    broadcastState();
  });

  ipcMain.handle('languages:download', (_e, langCode: string) => {
    const current = store.getData().settings.downloadedLanguages ?? [];
    if (!current.includes(langCode)) {
      const packDir = path.join(app.getPath('userData'), 'language-packs');
      if (!fs.existsSync(packDir)) fs.mkdirSync(packDir, { recursive: true });
      fs.writeFileSync(
        path.join(packDir, `${langCode}.json`),
        JSON.stringify({ code: langCode, installedAt: Date.now(), version: '1.0' }),
        'utf-8'
      );
      store.updateSettings({ downloadedLanguages: [...current, langCode] });
      broadcastState();
    }
  });

  ipcMain.handle('languages:remove', (_e, langCode: string) => {
    const current = store.getData().settings.downloadedLanguages ?? [];
    const packPath = path.join(app.getPath('userData'), 'language-packs', `${langCode}.json`);
    if (fs.existsSync(packPath)) {
      try {
        fs.unlinkSync(packPath);
      } catch {
        // Ignore
      }
    }
    store.updateSettings({ downloadedLanguages: current.filter((c) => c !== langCode) });
    broadcastState();
  });

  ipcMain.handle('downloads:pick-folder', async (): Promise<string | null> => {
    const res = await dialog.showOpenDialog({
      title: 'Choose Default Download Location',
      properties: ['openDirectory']
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const chosen = res.filePaths[0];
    store.updateSettings({ defaultDownloadPath: chosen });
    broadcastState();
    return chosen;
  });

  ipcMain.on('downloads:show-in-folder', (_e, savePath: string) => {
    if (savePath) shell.showItemInFolder(savePath);
  });

  ipcMain.on('system:open-proxy', () => {
    if (process.platform === 'win32') {
      shell.openExternal('ms-settings:network-proxy').catch(() => {});
    } else if (process.platform === 'darwin') {
      shell.openExternal('x-apple.systempreferences:com.apple.Network-Settings.extension').catch(() => {});
    }
  });

  ipcMain.on('system:open-mail', (_e, mailtoUrl: string) => {
    if (typeof mailtoUrl === 'string' && mailtoUrl.startsWith('mailto:')) {
      shell.openExternal(mailtoUrl).catch(() => {});
    }
  });

  ipcMain.handle('system:about-info', () => ({
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron,
    chromiumVersion: process.versions.chrome,
    nodeVersion: process.versions.node,
    v8Version: process.versions.v8,
    platform: process.platform,
    arch: process.arch
  }));

  ipcMain.handle('system:check-updates', async () => {
    if (!app.isPackaged) {
      const checkedAt = Date.now();
      currentUpdateStatus = {
        phase: 'up-to-date',
        currentVersion: app.getVersion(),
        latestVersion: app.getVersion(),
        checkedAt
      };
      broadcastState();
      return {
        upToDate: true,
        latestVersion: app.getVersion(),
        checkedAt
      };
    }
    try {
      currentUpdateStatus = {
        phase: 'checking',
        currentVersion: app.getVersion(),
        checkedAt: Date.now()
      };
      broadcastState();
      const result = await autoUpdater.checkForUpdates();
      const latest = result?.updateInfo?.version || app.getVersion();
      const checkedAt = Date.now();
      if (latest === app.getVersion() && currentUpdateStatus.phase === 'checking') {
        currentUpdateStatus = {
          phase: 'up-to-date',
          currentVersion: app.getVersion(),
          latestVersion: latest,
          checkedAt
        };
        broadcastState();
      }
      return {
        upToDate: latest === app.getVersion(),
        latestVersion: latest,
        checkedAt
      };
    } catch (err: any) {
      currentUpdateStatus = {
        phase: 'error',
        currentVersion: app.getVersion(),
        error: err?.message || 'Unable to check for updates',
        checkedAt: Date.now()
      };
      broadcastState();
      return {
        upToDate: true,
        latestVersion: app.getVersion(),
        checkedAt: Date.now()
      };
    }
  });

  ipcMain.handle('system:download-update', async () => {
    if (!app.isPackaged) return;
    try {
      await autoUpdater.downloadUpdate();
    } catch (err: any) {
      currentUpdateStatus = {
        ...currentUpdateStatus,
        phase: 'error',
        error: err?.message || 'Failed to download update'
      };
      broadcastState();
    }
  });

  ipcMain.handle('system:check-chromium', async () => {
    const currentChromium = process.versions.chrome;
    const currentElectron = process.versions.electron;
    try {
      const [npmRes, chromeRes] = await Promise.all([
        fetch('https://registry.npmjs.org/electron/latest'),
        fetch('https://versionhistory.googleapis.com/v1/chrome/platforms/win64/channels/stable/versions?pageSize=1')
      ]);
      let latestElectron = currentElectron;
      if (npmRes.ok) {
        const pkg = (await npmRes.json()) as { version?: string };
        if (pkg.version) latestElectron = pkg.version;
      }
      let latestChromium = currentChromium;
      if (chromeRes.ok) {
        const ch = (await chromeRes.json()) as { versions?: Array<{ version?: string }> };
        if (ch.versions?.[0]?.version) latestChromium = ch.versions[0].version;
      }
      const upToDate =
        latestChromium === currentChromium &&
        latestElectron === currentElectron;
      return {
        currentChromium,
        currentElectron,
        latestChromium,
        latestElectron,
        upToDate,
        checkedAt: Date.now()
      };
    } catch (err: any) {
      return {
        currentChromium,
        currentElectron,
        latestChromium: currentChromium,
        latestElectron: currentElectron,
        upToDate: true,
        checkedAt: Date.now(),
        error: err?.message || 'Unable to check Chromium version'
      };
    }
  });

  ipcMain.handle('system:install-update', () => {
    if (!app.isPackaged) return;
    if (currentUpdateStatus.phase === 'downloaded') {
      allowAppClose = true;
      store.flushSave();
      autoUpdater.quitAndInstall(true, true);
    }
  });

  ipcMain.handle('search:suggestions', async (_e, query: string): Promise<string[]> => {
    return fetchSearchSuggestions(query);
  });

  ipcMain.handle('privacy:clear-data', async (_e, req: ClearDataRequest) => {
    store.clearData(req);
    if (req.downloadHistory) {
      downloads = [];
    }
    const profileId = store.getData().settings.activeProfileId || 'profile-personal';
    const activeSessions = [
      session.defaultSession,
      session.fromPartition(`persist:${profileId}-container-main`)
    ];
    for (const s of activeSessions) {
      if (req.cookiesAndCache) {
        await s.clearCache().catch(() => {});
        await s.clearStorageData({ storages: ['cookies', 'localstorage'] }).catch(() => {});
      }
      if (req.mediaFoundationData) {
        await s.clearAuthCache().catch(() => {});
        await s
          .clearStorageData({ storages: ['serviceworkers', 'shadercache', 'indexdb'] })
          .catch(() => {});
      }
    }
    broadcastState();
  });

  ipcMain.handle('passwords:save', (_e, origin: string, username: string, password: string) => {
    store.savePassword(makeId('pwd'), origin, username, password);
    broadcastState();
  });

  ipcMain.handle('passwords:delete', (_e, id: string) => {
    store.deletePassword(id);
    broadcastState();
  });

  ipcMain.handle('passwords:reveal', (_e, id: string) => {
    return store.revealPassword(id);
  });

  ipcMain.handle('passwords:scan', () => {
    return store.scanPasswordLeaks();
  });

  ipcMain.handle('payments:add', (_e, label: string, holderName: string, cardNumber: string, expiry: string) => {
    const digits = cardNumber.replace(/\D/g, '');
    const last4 = digits.slice(-4) || '0000';
    store.addPaymentMethod({
      id: makeId('pay'),
      label: label.trim() || 'Card',
      holderName: holderName.trim(),
      last4,
      expiry: expiry.trim()
    });
    broadcastState();
  });

  ipcMain.handle('payments:delete', (_e, id: string) => {
    store.deletePaymentMethod(id);
    broadcastState();
  });

  ipcMain.handle('addresses:add', (_e, fullName: string, street: string, city: string, postalCode: string, phone: string) => {
    store.addAddress({
      id: makeId('addr'),
      fullName: fullName.trim(),
      street: street.trim(),
      city: city.trim(),
      postalCode: postalCode.trim(),
      phone: phone.trim()
    });
    broadcastState();
  });

  ipcMain.handle('addresses:delete', (_e, id: string) => {
    store.deleteAddress(id);
    broadcastState();
  });

  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow?.close());

  ipcMain.on('window:panic-close', async () => {
    await wipeGhostEverything();
    mainWindow?.destroy();
    app.quit();
  });

  ipcMain.handle('privacy:set-ghost-pin', (_e, pin: string) => {
    store.setGhostPin(pin);
    broadcastState();
  });

  ipcMain.handle('privacy:verify-ghost-auth', async (_e, pin?: string, useBiometric?: boolean) => {
    if (useBiometric && process.platform === 'darwin') {
      try {
        const { systemPreferences } = require('electron') as typeof import('electron');
        await systemPreferences.promptTouchID('Unlock Retina Ghost Mode');
        return true;
      } catch {
        return false;
      }
    }
    if (pin !== undefined) {
      return store.verifyGhostPin(pin);
    }
    return false;
  });

  ipcMain.handle('privacy:toggle-ghost', async () => {
    const next = !store.getData().settings.ghostMode;
    store.updateSettings({ ghostMode: next });
    if (!next) {
      await wipeGhostEverything();
    }
    broadcastState();
  });

  ipcMain.handle('chat:get-identity', () => chatStub.getIdentity());
  ipcMain.handle('chat:test-encrypt', (_e, message: string) => chatStub.runEncryptionRoundTrip(message));
  ipcMain.handle('chat:room-state', () => chatStub.getRoomState());
  ipcMain.handle('chat:host', () => chatStub.hostRoom(0));
  ipcMain.handle('chat:join', (_e, roomUrl: string) => chatStub.joinRoom(roomUrl));
  ipcMain.handle('chat:send', (_e, text: string) => chatStub.sendMessage(text));
  ipcMain.handle('chat:leave', () => {
    chatStub.leaveRoom();
  });

  // KATTABOMMAN Security Engine (.rtxvault) IPCs — strict isolation, no keys/fs exposed
  ipcMain.handle('retinax-vault:status', (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.getStatus();
  });
  ipcMain.handle('retinax-vault:unlock', (e, pin?: Uint8Array | string) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.unlock(pin);
  });
  ipcMain.handle('retinax-vault:set-pin', (e, newPin: Uint8Array | string, currentPin?: Uint8Array | string) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.setPin(newPin, currentPin);
  });
  ipcMain.handle('retinax-vault:set-autolock', (e, minutes: number) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.setAutoLockMinutes(minutes);
  });
  ipcMain.handle('retinax-vault:set-knight-layer', async (e, enabled: boolean) => {
    assertTrustedSender(e, chromeView?.webContents);
    await securityEngine.setKnightLayer(enabled);
    chatStub?.setKnightLayerEnabled(enabled);
  });
  ipcMain.handle('retinax-vault:lock', (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    securityEngine.lock();
  });
  ipcMain.handle('retinax-vault:save', (e, bucketName: string, data: unknown) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.save(bucketName, data);
  });
  ipcMain.handle('retinax-vault:load', async (e, bucketName: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    try {
      return await securityEngine.load(bucketName);
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'FINGERPRINT MISMATCH' && chromeView && !chromeView.webContents.isDestroyed()) {
        chromeView.webContents.send('kattabomman:alert', msg);
      }
      throw err;
    }
  });

  ipcMain.handle('kattabomman:status', (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.getStatus();
  });
  ipcMain.handle('kattabomman:unlock', (e, pin?: Uint8Array | string) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.unlock(pin);
  });
  ipcMain.handle('kattabomman:set-pin', (e, newPin: Uint8Array | string, currentPin?: Uint8Array | string) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.setPin(newPin, currentPin);
  });
  ipcMain.handle('kattabomman:set-autolock', (e, minutes: number) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.setAutoLockMinutes(minutes);
  });
  ipcMain.handle('kattabomman:set-knight-layer', async (e, enabled: boolean) => {
    assertTrustedSender(e, chromeView?.webContents);
    await securityEngine.setKnightLayer(enabled);
    chatStub?.setKnightLayerEnabled(enabled);
  });
  ipcMain.handle('kattabomman:lock', (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    securityEngine.lock();
  });
  ipcMain.handle('kattabomman:save', (e, bucketName: string, data: unknown) => {
    assertTrustedSender(e, chromeView?.webContents);
    return securityEngine.save(bucketName, data);
  });
  ipcMain.handle('kattabomman:load', async (e, bucketName: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    try {
      return await securityEngine.load(bucketName);
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'FINGERPRINT MISMATCH' && chromeView && !chromeView.webContents.isDestroyed()) {
        chromeView.webContents.send('kattabomman:alert', msg);
      }
      throw err;
    }
  });
  ipcMain.handle('kattabomman:open-external', async (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    const res = await dialog.showOpenDialog({
      title: 'Open .rtxvault Container',
      properties: ['openFile'],
      filters: [{ name: 'Kattabomman Vault', extensions: ['rtxvault'] }]
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false };
    try {
      const data = await securityEngine.load(res.filePaths[0], true);
      return { ok: true, data };
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === 'FINGERPRINT MISMATCH' && chromeView && !chromeView.webContents.isDestroyed()) {
        chromeView.webContents.send('kattabomman:alert', msg);
      }
      return { ok: false, error: msg };
    }
  });

  // Identity & LAN/Wi-Fi B2B Discovery + Signaling IPCs
  ipcMain.handle('identity:getProfile', (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    return peerIdentity.getProfile();
  });
  ipcMain.handle('identity:setDisplayName', (e, name: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    return peerIdentity.setDisplayName(name);
  });
  ipcMain.handle('identity:signPayload', (e, payload: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    return peerIdentity.signPayload(payload);
  });
  ipcMain.handle('identity:verifyPayload', (e, payload: string, sig: string, pk: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    return peerIdentity.verifyPayload(payload, sig, pk);
  });
  ipcMain.handle('network:start-discovery', async (e, mode?: SignalingMode, poolId?: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    try {
      const profile = await peerIdentity.getProfile();
      await discoveryManager.start(profile, mode || 'lan', poolId || 'General-LAN');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  });
  ipcMain.handle('network:stop-discovery', async (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    await discoveryManager.stop();
  });
  ipcMain.handle('network:set-pool', async (e, poolId: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    await discoveryManager.setPoolId(poolId);
  });
  ipcMain.handle('network:set-wan-config', (e, config: WanSignalingConfig) => {
    assertTrustedSender(e, chromeView?.webContents);
    discoveryManager.setWanConfig(config);
  });
  ipcMain.handle('network:status', (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    return discoveryManager.getStatus();
  });
  ipcMain.handle('network:send-signal', (e, targetPeerId: string, envelope: SignalingEnvelope) => {
    assertTrustedSender(e, chromeView?.webContents);
    return discoveryManager.sendSignal(targetPeerId, envelope);
  });
  ipcMain.handle('network:aead-encrypt', async (e, keyB64: string, seq: number, plainB64: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    const _sodium = require('libsodium-wrappers-sumo') as typeof import('libsodium-wrappers-sumo');
    await _sodium.ready;
    const key = Buffer.from(keyB64, 'base64');
    const plain = Buffer.from(plainB64, 'base64');
    const nonce = _sodium.randombytes_buf(24);
    const aad = Buffer.from(`RTX-FRAME-${seq}`, 'utf-8');
    try {
      const cipher = _sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(plain, aad, null, nonce, key);
      return {
        nonce: Buffer.from(nonce).toString('base64'),
        ciphertext: Buffer.from(cipher).toString('base64')
      };
    } finally {
      _sodium.memzero(key);
      _sodium.memzero(plain);
    }
  });
  ipcMain.handle('network:aead-decrypt', async (e, keyB64: string, seq: number, nonceB64: string, cipherB64: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    const _sodium = require('libsodium-wrappers-sumo') as typeof import('libsodium-wrappers-sumo');
    await _sodium.ready;
    const key = Buffer.from(keyB64, 'base64');
    const nonce = Buffer.from(nonceB64, 'base64');
    const cipher = Buffer.from(cipherB64, 'base64');
    const aad = Buffer.from(`RTX-FRAME-${seq}`, 'utf-8');
    try {
      const plain = _sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, cipher, aad, nonce, key);
      return Buffer.from(plain).toString('base64');
    } finally {
      _sodium.memzero(key);
    }
  });
  ipcMain.handle('network:pq-keygen', async (e) => {
    assertTrustedSender(e, chromeView?.webContents);
    const _sodium = require('libsodium-wrappers-sumo') as typeof import('libsodium-wrappers-sumo');
    await _sodium.ready;
    const { ml_kem768 } = require('@noble/post-quantum/ml-kem.js') as {
      ml_kem768: { keygen: () => { publicKey: Uint8Array; secretKey: Uint8Array } };
    };
    const xSk = _sodium.randombytes_buf(32);
    const xPk = _sodium.crypto_scalarmult_base(xSk);
    const kem = ml_kem768.keygen();
    const res = {
      xSk: Buffer.from(xSk).toString('base64'),
      xPk: Buffer.from(xPk).toString('base64'),
      kemSk: Buffer.from(kem.secretKey).toString('base64'),
      kemPk: Buffer.from(kem.publicKey).toString('base64')
    };
    _sodium.memzero(xSk);
    return res;
  });
  ipcMain.handle('network:pq-encapsulate', async (e, myXSkB64: string, peerXPkB64: string, peerKemPkB64: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    const _sodium = require('libsodium-wrappers-sumo') as typeof import('libsodium-wrappers-sumo');
    await _sodium.ready;
    const { ml_kem768 } = require('@noble/post-quantum/ml-kem.js') as {
      ml_kem768: { encapsulate: (pk: Uint8Array) => { cipherText: Uint8Array; sharedSecret: Uint8Array } };
    };
    const xSk = Buffer.from(myXSkB64, 'base64');
    const xPk = Buffer.from(peerXPkB64, 'base64');
    const kemPk = new Uint8Array(Buffer.from(peerKemPkB64, 'base64'));
    const xShared = _sodium.crypto_scalarmult(xSk, xPk);
    const { cipherText, sharedSecret } = ml_kem768.encapsulate(kemPk);
    const combined = Buffer.concat([Buffer.from(xShared), Buffer.from(sharedSecret)]);
    const sessionKey = _sodium.crypto_generichash(32, combined, null);
    _sodium.memzero(xSk);
    _sodium.memzero(xShared);
    _sodium.memzero(sharedSecret);
    _sodium.memzero(combined);
    return {
      kemCiphertext: Buffer.from(cipherText).toString('base64'),
      sessionKey: Buffer.from(sessionKey).toString('base64')
    };
  });
  ipcMain.handle('network:pq-decapsulate', async (e, myXSkB64: string, peerXPkB64: string, myKemSkB64: string, kemCtB64: string) => {
    assertTrustedSender(e, chromeView?.webContents);
    const _sodium = require('libsodium-wrappers-sumo') as typeof import('libsodium-wrappers-sumo');
    await _sodium.ready;
    const { ml_kem768 } = require('@noble/post-quantum/ml-kem.js') as {
      ml_kem768: { decapsulate: (ct: Uint8Array, sk: Uint8Array) => Uint8Array };
    };
    const xSk = Buffer.from(myXSkB64, 'base64');
    const xPk = Buffer.from(peerXPkB64, 'base64');
    const kemSk = new Uint8Array(Buffer.from(myKemSkB64, 'base64'));
    const kemCt = new Uint8Array(Buffer.from(kemCtB64, 'base64'));
    const xShared = _sodium.crypto_scalarmult(xSk, xPk);
    const kemShared = ml_kem768.decapsulate(kemCt, kemSk);
    const combined = Buffer.concat([Buffer.from(xShared), Buffer.from(kemShared)]);
    const sessionKey = _sodium.crypto_generichash(32, combined, null);
    _sodium.memzero(xSk);
    _sodium.memzero(xShared);
    _sodium.memzero(kemShared);
    _sodium.memzero(combined);
    return Buffer.from(sessionKey).toString('base64');
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 600,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#1c1c1e',
    icon: path.join(__dirname, process.platform === 'win32' ? '../../build/icon.ico' : '../../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  chromeView = mainWindow;

  chromeView.webContents.on('render-process-gone', (_e, details) => {
    appendCrashLog('chromeView-render-process-gone', `${details.reason} (exitCode=${details.exitCode})`);
    if (details.reason !== 'clean-exit' && mainWindow && !mainWindow.isDestroyed()) {
      setTimeout(() => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        const isDevReload = !app.isPackaged && process.argv.includes('--dev');
        if (isDevReload) {
          mainWindow.loadURL('http://localhost:5173').catch(() => {});
        } else {
          mainWindow.loadFile(path.join(__dirname, '../../dist/index.html')).catch(() => {});
        }
      }, 250);
    }
  });

  const isDev = !app.isPackaged && process.argv.includes('--dev');
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('resize', () => syncViewBounds());
  mainWindow.on('maximize', () => syncViewBounds());
  mainWindow.on('unmaximize', () => syncViewBounds());
  mainWindow.on('close', (event) => {
    if (allowAppClose) return;
    const settings = store.getData().settings;
    if (settings.closeBehavior === 'sleep') {
      event.preventDefault();
      suspendInactiveTabs();
      mainWindow?.hide();
      return;
    }
    const openCount = tabOrder.length;
    const hasWebTab = tabOrder.some((id) => {
      const t = tabs.get(id)?.info;
      return Boolean(t && !t.isStartPage && t.url.startsWith('http'));
    });
    if (openCount > 1 || hasWebTab) {
      event.preventDefault();
      chromeView?.webContents.send('browser:confirm-exit', openCount);
    } else {
      store.setSavedSessionTabs([]);
    }
  });
  mainWindow.on('closed', () => {
    if (!allowAppClose) {
      appendCrashLog('mainWindow-closed-unexpected', 'mainWindow closed without allowAppClose');
    }
    mainWindow = null;
    chromeView = null;
  });

  const savedPinned = store.getPinnedTabs();
  for (const p of savedPinned) {
    createTab({
      url: p.url,
      groupId: p.groupId || activeGroupId,
      containerId: p.containerId || activeContainerId,
      pinned: true,
      activate: false
    });
  }
  const prevSaved = store.getSavedSessionTabs();
  const filteredPrev = prevSaved.filter(
    (s) => !savedPinned.some((p) => p.url === s.url)
  );
  const restoreMode = store.getData().settings.sessionRestoreMode ?? 'ask';
  if (restoreMode === 'off') {
    sessionRestoreTabs = [];
    store.setSavedSessionTabs([]);
    createTab({ url: 'safari://start', groupId: activeGroupId, activate: true });
  } else if (restoreMode === 'auto' && filteredPrev.length > 0) {
    sessionRestoreTabs = [];
    store.setSavedSessionTabs([]);
    filteredPrev.forEach((t, idx) => {
      createTab({
        url: t.url,
        groupId: t.groupId || activeGroupId,
        containerId: t.containerId || activeContainerId,
        activate: idx === filteredPrev.length - 1
      });
    });
  } else {
    sessionRestoreTabs = filteredPrev;
    createTab({ url: 'safari://start', groupId: activeGroupId, activate: true });
  }

  const cliUrl = process.env.RETINA_OPEN_URL || process.argv.find((a) => /^https?:\/\//i.test(a));
  if (cliUrl) {
    createTab({ url: cliUrl, groupId: activeGroupId, containerId: activeContainerId, activate: true });
  }
}

function appendCrashLog(tag: string, detail: unknown): void {
  const msg = detail instanceof Error ? `${detail.message}\n${detail.stack ?? ''}` : String(detail);
  console.error(`[${tag}]`, msg);
  try {
    const logPath = path.join(app.getPath('userData'), 'retinax-crash.log');
    const line = `[${new Date().toISOString()}] [${tag}] ${msg}\n`;
    fs.appendFileSync(logPath, line, 'utf-8');
  } catch {
    // Ignore log write failure
  }
}

try {
  crashReporter.start({ uploadToServer: false, compress: false });
} catch {
  // Ignore crashReporter init errors
}

process.on('uncaughtException', (err) => {
  appendCrashLog('Main uncaughtException', err);
});

process.on('unhandledRejection', (reason) => {
  appendCrashLog('Main unhandledRejection', reason);
});

process.on('exit', (code) => {
  if (code !== 0 || !allowAppClose) {
    appendCrashLog('process-exit', `code=${code} allowAppClose=${allowAppClose}`);
  }
});

app.on('render-process-gone', (_e, wc, details) => {
  appendCrashLog('app-render-process-gone', `${details.reason} (exitCode=${details.exitCode}) url=${wc?.getURL?.() ?? ''}`);
});

app.on('child-process-gone', (_e, details) => {
  appendCrashLog('child-process-gone', `${details.type}: ${details.reason} (exitCode=${details.exitCode})`);
  if (details.type === 'GPU') {
    try {
      fs.writeFileSync(path.join(app.getPath('userData'), 'gpu-fallback.flag'), String(Date.now()), 'utf-8');
    } catch {
      // Ignore
    }
    setTimeout(() => syncViewBounds(), 300);
  }
});

// Apply Graphics Acceleration setting before app.whenReady()
try {
  const gpuFlagPath = path.join(app.getPath('userData'), 'gpu-fallback.flag');
  if (fs.existsSync(gpuFlagPath)) {
    app.disableHardwareAcceleration();
  }
  const preDataPath = path.join(app.getPath('userData'), 'veloce-browser-data.json');
  const isLowRam = os.totalmem() <= 4.5 * 1024 ** 3;
  let editionPref: string | undefined;
  let preventAutoplay = true;
  if (fs.existsSync(preDataPath)) {
    const preParsed = JSON.parse(fs.readFileSync(preDataPath, 'utf-8')) as {
      settings?: { graphicsAcceleration?: boolean; appEdition?: string; preventMediaAutoplayOnRestore?: boolean };
    };
    editionPref = preParsed.settings?.appEdition;
    if (preParsed.settings?.preventMediaAutoplayOnRestore === false) {
      preventAutoplay = false;
    }
    if (preParsed.settings?.graphicsAcceleration === false) {
      app.disableHardwareAcceleration();
    }
  }
  if (preventAutoplay) {
    app.commandLine.appendSwitch('autoplay-policy', 'document-user-activation-required');
  }
  if (isLowRam) {
    app.commandLine.appendSwitch('js-flags', '--max-old-space-size=1024');
    app.commandLine.appendSwitch('renderer-process-limit', '4');
  } else if (editionPref === 'minimal') {
    app.commandLine.appendSwitch('renderer-process-limit', '4');
  }
} catch {
  // Ignore pre-init read errors
}

app.whenReady().then(async () => {
  installRuntimeSecurityGuard();
  if (process.defaultApp) {
    if (process.argv.length >= 2) {
      app.setAsDefaultProtocolClient('retinax', process.execPath, [path.resolve(process.argv[1])]);
    }
  } else {
    app.setAsDefaultProtocolClient('retinax');
  }
  store = new BrowserStore();
  dynamicIsland = new DynamicIslandManager({
    getMainWindow: () => mainWindow,
    isDndOrSnoozed: () => {
      const s = store.getData().settings;
      if (s.notificationsDnd) return true;
      if (s.notificationsSnoozedUntil && s.notificationsSnoozedUntil > Date.now()) return true;
      return false;
    },
    onViewNotification: (item) => {
      if (fullscreenTabId) {
        fullscreenTabId = null;
        if (mainWindow && mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      }
      if (item.tabId && tabs.has(item.tabId)) {
        activateTab(item.tabId);
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
      syncViewBounds();
      broadcastState();
    },
    onSnooze: (minutes) => {
      store.updateSettings({ notificationsSnoozedUntil: Date.now() + minutes * 60_000 });
      broadcastState();
    },
    onDontDisturb: () => {
      store.updateSettings({ notificationsDnd: true });
      broadcastState();
    }
  });
  shortcutsOverlay = new ShortcutsOverlayManager({
    getMainWindow: () => mainWindow,
    getTopBarHeight: () => layoutMetrics.topBarHeight || 85,
    onRunBuiltin: (id) => {
      chromeView?.webContents.send('shortcuts:run-action', id);
    }
  });
  spotlightOverlay = new SpotlightOverlayManager({
    getMainWindow: () => mainWindow,
    isEnabled: () => store.getData().settings.spotlightEnabled !== false,
    isSuggestionsEnabled: () => store.getData().settings.spotlightSuggestionsEnabled !== false,
    getSuggestions: (q) => fetchSearchSuggestions(q),
    onOpenNewTab: (queryOrUrl) => {
      const targetUrl = resolveUserInputToUrl(queryOrUrl, store.getData().settings);
      createTab({ url: targetUrl, groupId: activeGroupId, containerId: activeContainerId, activate: true });
    }
  });
  app.on('web-contents-created', (_ev, contents) => {
    contents.on('before-input-event', (event, input) => {
      if (contents === spotlightOverlay?.getWebContents()) return;
      if (input.type === 'keyDown' && input.alt && !input.control && !input.meta && input.key.toLowerCase() === 's') {
        event.preventDefault();
        spotlightOverlay?.toggle();
      }
    });
  });
  const installerEdition = readInstallerEditionFlag();
  if (installerEdition && !store.getData().settings.editionChosen) {
    store.updateSettings(getEditionSettingsPatch(installerEdition));
  }
  securityEngine = new KattabommanEngine(path.join(app.getPath('userData'), 'retinax-vault'), {
    sealAsync: async (raw) => {
      if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text') {
        throw new Error('Unsafe Linux basic_text safeStorage fallback rejected.');
      }
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.encryptString(raw.toString('hex')).toString('base64');
      }
      return raw.toString('base64');
    },
    unsealAsync: async (encoded) => {
      if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text') {
        throw new Error('Unsafe Linux basic_text safeStorage fallback rejected.');
      }
      if (safeStorage.isEncryptionAvailable()) {
        const hex = safeStorage.decryptString(Buffer.from(encoded, 'base64'));
        return Buffer.from(hex, 'hex');
      }
      return Buffer.from(encoded, 'base64');
    }
  });
  await securityEngine.init();
  const initStatus = await securityEngine.getStatus();
  if (!initStatus.hasPin) {
    await securityEngine.unlock();
  }
  peerIdentity = new PeerIdentityManager(securityEngine);
  discoveryManager = new DiscoveryManager(
    (peers) => {
      if (chromeView && !chromeView.webContents.isDestroyed()) {
        chromeView.webContents.send('network:peers-updated', peers);
      }
    },
    (env) => {
      if (chromeView && !chromeView.webContents.isDestroyed()) {
        chromeView.webContents.send('network:signal', env);
      }
    }
  );
  securityEngine.startIdleMonitor(() => {
    if (chromeView && !chromeView.webContents.isDestroyed()) {
      chromeView.webContents.send('retinax-vault:locked');
    }
  });
  powerMonitor.on('suspend', () => securityEngine?.lock());
  powerMonitor.on('lock-screen', () => securityEngine?.lock());
  ghostManager = new GhostWindowManager(
    () => store.getData().settings,
    getSecurityHooks
  );
  chatStub = new EncryptedChatStub((roomState) => {
    if (chromeView && !chromeView.webContents.isDestroyed()) {
      chromeView.webContents.send('chat:room-updated', roomState);
    }
  });
  chatStub.setKnightLayerEnabled(initStatus.knightLayerEnabled);
  familyLanSync = new FamilyLanSyncManager({
    getRole: () => store.getFamilySafetyView().activeRole,
    getActiveChild: () => {
      const fsView = store.getFamilySafetyView();
      return fsView.children.find((c) => c.id === fsView.activeChildId) ?? fsView.children[0] ?? null;
    },
    onReceiveChildRules: (rules) => {
      const fsView = store.getFamilySafetyView();
      const targetId = fsView.activeChildId || fsView.children[0]?.id;
      if (targetId) {
        store.updateFamilyChild(targetId, rules);
        broadcastState();
      }
    },
    onReceiveChildTelemetry: (payload) => {
      const fsView = store.getFamilySafetyView();
      const target =
        fsView.children.find((c) => c.name.toLowerCase() === payload.childName.toLowerCase()) ??
        fsView.children[0];
      if (target && payload.history.length > 0) {
        store.updateFamilyChild(target.id, { history: payload.history.slice(0, 200) });
        broadcastState();
      }
    },
    onPeersUpdated: () => broadcastState()
  });
  familyLanSync.start();
  groups = [...store.getData().groups];
  activeGroupId = groups[0]?.id ?? 'default';

  configureDownloadHandling(session.defaultSession);

  registerIpcHandlers();
  createWindow();
  registerShortcuts();

  if (app.isPackaged) {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => {
      currentUpdateStatus = {
        phase: 'checking',
        currentVersion: app.getVersion(),
        checkedAt: Date.now()
      };
      broadcastState();
    });
    autoUpdater.on('update-available', (info) => {
      lastUpdateProgressAt = 0;
      lastUpdateProgressPct = 0;
      currentUpdateStatus = {
        phase: 'downloading',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        progressPercent: 0,
        checkedAt: Date.now()
      };
      broadcastState();
      dynamicIsland?.show({
        id: `upd-avail-${Date.now()}`,
        title: `Update Available (v${info.version})`,
        body: 'Downloading update in the background...',
        source: '.BROWSER Updater',
        kind: 'info',
        createdAt: Date.now()
      });
    });
    autoUpdater.on('download-progress', (progress) => {
      const pct = Math.max(0, Math.min(100, Math.round(progress.percent || 0)));
      const now = Date.now();
      if (pct !== 100 && pct === lastUpdateProgressPct && now - lastUpdateProgressAt < 500) {
        return;
      }
      if (pct !== 100 && now - lastUpdateProgressAt < 350 && Math.abs(pct - lastUpdateProgressPct) < 2) {
        return;
      }
      lastUpdateProgressAt = now;
      lastUpdateProgressPct = pct;
      currentUpdateStatus = {
        ...currentUpdateStatus,
        phase: 'downloading',
        currentVersion: app.getVersion(),
        progressPercent: pct,
        bytesPerSecond: progress.bytesPerSecond,
        transferredBytes: progress.transferred,
        totalBytes: progress.total
      };
      broadcastState();
    });
    autoUpdater.on('update-downloaded', (info) => {
      currentUpdateStatus = {
        phase: 'downloaded',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        progressPercent: 100,
        checkedAt: Date.now()
      };
      broadcastState();
      dynamicIsland?.show({
        id: `upd-ready-${Date.now()}`,
        title: `Update Ready (v${info.version})`,
        body: 'Restart .BROWSER to install the new version.',
        source: '.BROWSER Updater',
        kind: 'info',
        createdAt: Date.now()
      });
    });
    autoUpdater.on('update-not-available', (info) => {
      currentUpdateStatus = {
        phase: 'up-to-date',
        currentVersion: app.getVersion(),
        latestVersion: info?.version || app.getVersion(),
        checkedAt: Date.now()
      };
      broadcastState();
    });
    autoUpdater.on('error', (err) => {
      currentUpdateStatus = {
        phase: 'error',
        currentVersion: app.getVersion(),
        error: err?.message || 'Update check failed',
        checkedAt: Date.now()
      };
      broadcastState();
    });
    if (store.getData().settings.autoCheckUpdates !== false) {
      setTimeout(() => {
        autoUpdater.checkForUpdatesAndNotify().catch(() => {});
      }, 5000).unref();
    }
  }

  let sleepTick = 0;
  const startBackgroundTimers = () => {
    sleepTimer = setInterval(() => {
      sleepTick += 1;
      suspendInactiveTabs();
      if (sleepTick % 2 === 0 && store.tickChildScreenTime()) {
        broadcastState();
      }
      if (
        app.isPackaged &&
        store.getData().settings.updateWhenIdle &&
        currentUpdateStatus.phase === 'downloaded' &&
        powerMonitor.getSystemIdleTime() >= 120
      ) {
        allowAppClose = true;
        store.flushSave();
        autoUpdater.quitAndInstall(true, true);
      }
    }, 30_000);
    sleepTimer.unref();
    containerTimer = setInterval(checkContainerAutoShut, 15_000);
    containerTimer.unref();
  };

  if (store.getData().settings.startupBoost) {
    setTimeout(startBackgroundTimers, 2500).unref();
  } else {
    startBackgroundTimers();
  }
});

app.on('window-all-closed', async () => {
  syncPinnedTabsToStore();
  if (sleepTimer) {
    clearInterval(sleepTimer);
    sleepTimer = null;
  }
  if (containerTimer) {
    clearInterval(containerTimer);
    containerTimer = null;
  }
  await ghostManager?.wipeAll();
  if (store?.getData().settings.ghostMode) {
    store.updateSettings({ ghostMode: false });
    await wipeGhostEverything();
  }
  if (store?.getData().settings.clearOnCloseGhost) {
    store.clearData({
      timeRange: 'all',
      browsingHistory: true,
      downloadHistory: true,
      cookiesAndCache: true,
      autofillData: false,
      sitePermissions: false,
      mediaFoundationData: false
    });
    await session.defaultSession.clearCache().catch(() => {});
    await session.defaultSession.clearStorageData().catch(() => {});
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    return;
  }
  const closeBehavior = store?.getData().settings.closeBehavior ?? 'quit';
  if (closeBehavior === 'quit' || (!store?.getData().settings.continueBackgroundRunning && process.platform !== 'darwin')) {
    app.quit();
    setTimeout(() => app.exit(0), 1500).unref();
  }
});

app.on('before-quit', () => {
  allowAppClose = true;
});

app.on('will-quit', () => {
  const coc = store?.getData().settings.clearOnCloseOptions;
  if (store && coc) {
    if (coc.browsingHistory || coc.downloadHistory || coc.sitePermissions) {
      store.clearData({
        timeRange: 'all',
        browsingHistory: Boolean(coc.browsingHistory),
        downloadHistory: Boolean(coc.downloadHistory),
        cookiesAndCache: false,
        autofillData: false,
        sitePermissions: Boolean(coc.sitePermissions),
        mediaFoundationData: false
      });
    }
    if (coc.cookiesAndSiteData) {
      session.defaultSession.clearStorageData({ storages: ['cookies', 'localstorage'] }).catch(() => {});
    }
    if (coc.cachedImagesAndFiles) {
      session.defaultSession.clearCache().catch(() => {});
    }
  }
  store?.flushSave();
  familyLanSync?.stop();
  spotlightOverlay?.destroy();
  shortcutsOverlay?.destroy();
  dynamicIsland?.destroy();
  discoveryManager?.stop().catch(() => {});
  securityEngine?.stopIdleMonitor();
  securityEngine?.lock();
});
