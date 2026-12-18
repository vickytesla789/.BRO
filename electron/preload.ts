import { contextBridge, ipcRenderer } from 'electron';
import {
  AISummaryResult,
  BookmarkItem,
  BrowserAboutInfo,
  BrowserSettings,
  BrowserStateSnapshot,
  ChatEncryptedDemoResult,
  ChatIdentityStub,
  ChatRoomState,
  ClearDataRequest,
  FullPageSliceResult,
  GhostStateSnapshot,
  LayoutMetrics,
  LockVerifyResult,
  PasswordScanIssue,
  PrinterOption,
  PrintJobOptions,
  ReaderArticle,
  SitePermissionEntry,
  TabGroupColor,
  TabSearchResult
} from '../shared/types';

export interface SafariAPI {
  getInitialState: () => Promise<BrowserStateSnapshot>;
  onStateChange: (callback: (snapshot: BrowserStateSnapshot) => void) => () => void;
  onFindResult: (callback: (result: { activeMatchOrdinal: number; matches: number }) => void) => () => void;
  onShortcut: (callback: (action: string) => void) => () => void;

  // Layout sync so native WebContentsView never overlaps overlays/start-page
  setLayoutMetrics: (metrics: LayoutMetrics) => void;
  setReaderModeActive: (active: boolean) => void;

  // Tabs
  createTab: (opts?: { url?: string; groupId?: string; containerId?: string; pinned?: boolean; activate?: boolean }) => Promise<void>;
  closeTab: (tabId: string) => Promise<void>;
  reopenClosedTab: () => Promise<void>;
  activateTab: (tabId: string) => Promise<void>;
  navigateTab: (tabId: string, input: string) => Promise<void>;
  goBack: (tabId: string) => Promise<void>;
  goForward: (tabId: string) => Promise<void>;
  reloadTab: (tabId: string) => Promise<void>;
  stopTab: (tabId: string) => Promise<void>;
  togglePinTab: (tabId: string) => Promise<void>;
  toggleMuteTab: (tabId: string) => Promise<void>;
  moveTabToGroup: (tabId: string, groupId: string) => Promise<void>;
  moveTabToContainer: (tabId: string, containerId: string) => Promise<void>;
  openTabInGhost: (tabId: string) => Promise<void>;
  openTabInNewWindow: (tabId: string) => Promise<void>;
  openSplitView: (tabId?: string) => Promise<void>;
  closeSplitView: () => Promise<void>;
  setSplitRatio: (ratio: number) => void;
  focusSplitPane: (tabId: string) => Promise<void>;
  searchAcrossTabs: (query: string) => Promise<TabSearchResult[]>;
  restoreHiddenElements: (tabId: string) => Promise<void>;
  dismissScamWarning: (tabId: string) => Promise<void>;
  dismissIncursionPopup: (tabId: string) => Promise<void>;
  dismissAdAlert: (tabId: string) => Promise<void>;
  closeIncursionWebsite: (tabId: string, blockDomain?: boolean) => Promise<void>;
  blockIncursionDomain: (tabId: string, hostname: string) => Promise<void>;
  escapeAdGate: (tabId: string) => Promise<void>;
  cloudSignInOAuth: (provider: 'google' | 'apple') => Promise<{ ok: boolean; error?: string }>;
  cloudSignInEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  cloudSignUpEmail: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ ok: boolean; error?: string; needsConfirmation?: boolean }>;
  cloudSignOut: () => Promise<void>;
  cloudSetPassphrase: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  cloudSyncNow: () => Promise<{ ok: boolean; error?: string }>;
  getSystemSpecs: () => Promise<import('../shared/types').SystemSpecsProfile>;
  setAppEdition: (edition: import('../shared/types').AppEdition) => Promise<import('../shared/types').SystemSpecsProfile>;
  updateMediaEngine: (patch: Partial<import('../shared/types').MediaEngineConfig>) => Promise<import('../shared/types').MediaEngineConfig>;
  showDynamicNotification: (item: Omit<import('../shared/types').DynamicNotificationItem, 'id' | 'createdAt'>) => Promise<void>;
  setNotificationsDnd: (enabled: boolean) => Promise<void>;
  snoozeNotifications: (minutes: number) => Promise<void>;
  toggleShortcutsOverlay: () => Promise<boolean>;
  onShortcutsRunAction: (cb: (actionId: string) => void) => () => void;
  onConfirmExit: (cb: (openTabCount: number) => void) => () => void;
  confirmExitAction: (action: 'close-all' | 'close-tab' | 'cancel') => Promise<void>;
  restoreSessionTabs: (reload: boolean) => Promise<void>;
  familySetEnabled: (enabled: boolean) => Promise<void>;
  familySetParentPin: (pin: string) => Promise<void>;
  familySetBiometric: (enabled: boolean) => Promise<void>;
  familyVerifyParent: (pin?: string, useBiometric?: boolean) => Promise<{ ok: boolean; error?: string }>;
  familySetRole: (role: import('../shared/types').FamilyRole, childId?: string | null) => Promise<void>;
  familyAddChild: (name: string) => Promise<import('../shared/types').FamilyChildProfile>;
  familyUpdateChild: (childId: string, patch: Partial<import('../shared/types').FamilyChildProfile>) => Promise<void>;
  familyRemoveChild: (childId: string) => Promise<void>;
  familyResolveRequest: (reqId: string, approve: boolean) => Promise<void>;
  familyUnlockScreenTime: (pin?: string, useBiometric?: boolean, bonusMinutes?: number) => Promise<{ ok: boolean; error?: string }>;
  familyConnectLan: (ipOrHostPort: string) => Promise<{ ok: boolean; error?: string }>;
  familyRefreshLan: () => Promise<void>;
  setGeminiApiKey: (apiKey: string) => Promise<void>;
  summarizeTab: (tabId: string, question?: string) => Promise<AISummaryResult>;
  readPdfBytes: (pdfUrl: string) => Promise<number[] | null>;
  saveEditedPdf: (bytes: number[], defaultName: string) => Promise<string | null>;
  createResearchFolder: (name: string) => Promise<void>;
  deleteResearchFolder: (folderId: string) => Promise<void>;
  addResearchClip: (folderId: string, quote: string, url: string, title: string, aiSummary?: string) => Promise<void>;
  removeResearchClip: (folderId: string, clipId: string) => Promise<void>;
  exportResearchMarkdown: (folderId: string) => Promise<string | null>;
  savePageOffline: (tabId: string) => Promise<{ ok: boolean; filePath?: string; message?: string }>;
  removeOfflinePage: (id: string) => Promise<void>;
  printPage: (tabId: string) => Promise<void>;
  printWithOptions: (tabId: string, options: PrintJobOptions) => Promise<boolean>;
  generatePrintPreviewPdf: (tabId: string, options: PrintJobOptions) => Promise<string | null>;
  printSystemDialog: (tabId: string) => Promise<void>;
  getPrinters: (tabId: string) => Promise<PrinterOption[]>;
  savePageAs: (tabId: string) => Promise<boolean>;
  captureScreenshot: (tabId: string) => Promise<string | null>;
  capturePreviewPng: (tabId: string) => Promise<string | null>;
  captureFullPageSlices: (tabId: string) => Promise<FullPageSliceResult | null>;
  savePngDataUrl: (dataUrl: string) => Promise<string | null>;
  saveExportedImage: (dataUrl: string, format: 'png' | 'jpg' | 'webp' | 'pdf') => Promise<string | null>;
  toggleMobileView: (tabId: string) => Promise<void>;
  setPageZoom: (tabId: string, zoomFactor: number) => Promise<void>;
  hideDistractingItems: (tabId: string) => Promise<void>;
  extractReaderArticle: (tabId: string) => Promise<ReaderArticle | null>;
  findInPage: (tabId: string, text: string, forward?: boolean) => Promise<void>;
  stopFindInPage: (tabId: string) => Promise<void>;

  // Tab Groups
  createGroup: (name: string, color: TabGroupColor, isPrivate: boolean) => Promise<void>;
  activateGroup: (groupId: string) => Promise<void>;
  renameGroup: (groupId: string, name: string) => Promise<void>;
  deleteGroup: (groupId: string) => Promise<void>;

  // Containers (Separate Isolated Sessions & Auto-Shut)
  createContainer: (name: string, color: TabGroupColor, autoShutMinutes: number | null) => Promise<void>;
  activateContainer: (containerId: string) => Promise<void>;
  setContainerAutoShut: (containerId: string, autoShutMinutes: number | null) => Promise<void>;
  shutContainerNow: (containerId: string) => Promise<void>;
  deleteContainer: (containerId: string) => Promise<void>;

  // Bookmarks & Reading List & History
  addBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => Promise<void>;
  updateBookmark: (id: string, title: string, url: string) => Promise<void>;
  removeBookmark: (id: string) => Promise<void>;
  addReadingList: (title: string, url: string, excerpt?: string) => Promise<void>;
  toggleReadingListRead: (id: string) => Promise<void>;
  removeReadingList: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;

  // Settings
  updateSettings: (patch: Partial<BrowserSettings>) => Promise<void>;
  pickWallpaperImage: () => Promise<boolean>;

  // Profiles, Site Permissions & Password Vault
  createProfile: (name: string, color: TabGroupColor) => Promise<void>;
  deleteProfile: (profileId: string, pin?: string) => Promise<{ ok: boolean; error?: string }>;
  switchProfile: (profileId: string) => Promise<{ ok: boolean; message?: string }>;
  signInProfile: (profileId: string, displayName: string, email: string) => Promise<void>;
  signOutProfile: (profileId: string) => Promise<void>;
  setProfileLock: (profileId: string, enabled: boolean, pin?: string) => Promise<{ ok: boolean; message?: string }>;
  verifyProfileLock: (profileId: string, pin?: string, useBiometric?: boolean) => Promise<LockVerifyResult>;
  setProfileSecurityQuestion: (profileId: string, question: string, answer: string) => Promise<void>;
  updateProfilePin: (profileId: string, oldPin: string, newPin: string) => Promise<LockVerifyResult>;
  resetProfilePinWithSecurityAnswer: (profileId: string, answer: string, newPin: string) => Promise<LockVerifyResult>;
  blockWebsiteForProfile: (profileId: string, urlOrHost: string) => Promise<void>;
  unblockWebsiteForProfile: (profileId: string, host: string) => Promise<void>;
  importBrowserData: (source: 'chrome' | 'edge' | 'html') => Promise<{ importedCount: number; message: string }>;
  setSitePermission: (origin: string, patch: Partial<SitePermissionEntry>) => Promise<void>;
  removeSitePermission: (origin: string) => Promise<void>;
  clearBrowsingData: (req: ClearDataRequest) => Promise<void>;
  downloadLanguagePack: (langCode: string) => Promise<void>;
  removeLanguagePack: (langCode: string) => Promise<void>;
  pickDownloadFolder: () => Promise<string | null>;
  showDownloadInFolder: (savePath: string) => void;
  openSystemProxySettings: () => void;
  getAboutInfo: () => Promise<BrowserAboutInfo>;
  checkForUpdates: () => Promise<{ upToDate: boolean; latestVersion: string; checkedAt: number }>;
  getSearchSuggestions: (query: string) => Promise<string[]>;
  savePassword: (origin: string, username: string, password: string) => Promise<void>;
  deletePassword: (id: string) => Promise<void>;
  revealPassword: (id: string) => Promise<string | null>;
  scanPasswordLeaks: () => Promise<PasswordScanIssue[]>;
  addPaymentMethod: (label: string, holderName: string, cardNumber: string, expiry: string) => Promise<void>;
  deletePaymentMethod: (id: string) => Promise<void>;
  addAddress: (fullName: string, street: string, city: string, postalCode: string, phone: string) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;

  // Window controls
  minimizeWindow: () => void;
  maximizeWindow: () => void;
  closeWindow: () => void;
  panicCloseWindow: () => void;
  toggleGhostMode: () => Promise<void>;
  setGhostPin: (pin: string) => Promise<void>;
  verifyGhostAuth: (pin?: string, useBiometric?: boolean) => Promise<boolean>;
  setDecoyViewActive: (active: boolean) => void;

  // Separate Oil-in-Water Ghost Window
  openGhostWindow: (sessionPassword: string) => Promise<void>;
  getGhostState: () => Promise<GhostStateSnapshot>;
  onGhostStateChange: (callback: (snapshot: GhostStateSnapshot) => void) => () => void;
  verifyGhostSessionPassword: (password: string, useBiometric?: boolean) => Promise<boolean>;
  setGhostDecoyActive: (active: boolean) => Promise<void>;
  setGhostLayoutMetrics: (metrics: LayoutMetrics) => void;
  ghostCreateTab: (url?: string) => Promise<void>;
  ghostCloseTab: (tabId: string) => Promise<void>;
  ghostActivateTab: (tabId: string) => Promise<void>;
  ghostNavigateTab: (tabId: string, input: string) => Promise<void>;
  ghostGoBack: (tabId: string) => Promise<void>;
  ghostGoForward: (tabId: string) => Promise<void>;
  ghostReloadTab: (tabId: string) => Promise<void>;
  ghostMinimizeWindow: () => void;
  ghostMaximizeWindow: () => void;
  ghostCloseAndWipe: () => Promise<void>;

  // Encrypted Chat
  getChatIdentity: () => Promise<ChatIdentityStub>;
  testChatEncryption: (message: string) => Promise<ChatEncryptedDemoResult>;
  getChatRoomState: () => Promise<ChatRoomState>;
  onChatRoomUpdate: (callback: (state: ChatRoomState) => void) => () => void;
  hostChatRoom: () => Promise<ChatRoomState>;
  joinChatRoom: (roomUrl: string) => Promise<ChatRoomState>;
  sendChatMessage: (text: string) => Promise<boolean>;
  leaveChatRoom: () => Promise<void>;
}

const api: SafariAPI = {
  getInitialState: () => ipcRenderer.invoke('browser:get-state'),
  onStateChange: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: BrowserStateSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on('browser:state-updated', listener);
    return () => ipcRenderer.removeListener('browser:state-updated', listener);
  },
  onFindResult: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      result: { activeMatchOrdinal: number; matches: number }
    ) => {
      callback(result);
    };
    ipcRenderer.on('browser:find-result', listener);
    return () => ipcRenderer.removeListener('browser:find-result', listener);
  },
  onShortcut: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string) => {
      callback(action);
    };
    ipcRenderer.on('browser:shortcut', listener);
    return () => ipcRenderer.removeListener('browser:shortcut', listener);
  },

  setLayoutMetrics: (metrics) => ipcRenderer.send('ui:layout-metrics', metrics),
  setReaderModeActive: (active) => ipcRenderer.send('ui:reader-mode', active),

  createTab: (opts) => ipcRenderer.invoke('tabs:create', opts),
  closeTab: (tabId) => ipcRenderer.invoke('tabs:close', tabId),
  reopenClosedTab: () => ipcRenderer.invoke('tabs:reopen'),
  activateTab: (tabId) => ipcRenderer.invoke('tabs:activate', tabId),
  navigateTab: (tabId, input) => ipcRenderer.invoke('tabs:navigate', tabId, input),
  goBack: (tabId) => ipcRenderer.invoke('tabs:back', tabId),
  goForward: (tabId) => ipcRenderer.invoke('tabs:forward', tabId),
  reloadTab: (tabId) => ipcRenderer.invoke('tabs:reload', tabId),
  stopTab: (tabId) => ipcRenderer.invoke('tabs:stop', tabId),
  togglePinTab: (tabId) => ipcRenderer.invoke('tabs:pin', tabId),
  toggleMuteTab: (tabId) => ipcRenderer.invoke('tabs:mute', tabId),
  moveTabToGroup: (tabId, groupId) => ipcRenderer.invoke('tabs:move-group', tabId, groupId),
  moveTabToContainer: (tabId, containerId) => ipcRenderer.invoke('tabs:move-container', tabId, containerId),
  openTabInGhost: (tabId) => ipcRenderer.invoke('tabs:open-in-ghost', tabId),
  openTabInNewWindow: (tabId) => ipcRenderer.invoke('tabs:open-in-new-window', tabId),
  openSplitView: (tabId) => ipcRenderer.invoke('tabs:open-split', tabId),
  closeSplitView: () => ipcRenderer.invoke('tabs:close-split'),
  setSplitRatio: (ratio) => ipcRenderer.send('tabs:set-split-ratio', ratio),
  focusSplitPane: (tabId) => ipcRenderer.invoke('tabs:focus-split-pane', tabId),
  searchAcrossTabs: (query) => ipcRenderer.invoke('tabs:search-across', query),
  restoreHiddenElements: (tabId) => ipcRenderer.invoke('tabs:restore-hidden', tabId),
  dismissScamWarning: (tabId) => ipcRenderer.invoke('tabs:dismiss-scam-warning', tabId),
  dismissIncursionPopup: (tabId) => ipcRenderer.invoke('incursion:dismiss-popup', tabId),
  dismissAdAlert: (tabId) => ipcRenderer.invoke('incursion:dismiss-ad-alert', tabId),
  closeIncursionWebsite: (tabId, blockDomain) => ipcRenderer.invoke('incursion:close-website', tabId, blockDomain),
  blockIncursionDomain: (tabId, hostname) => ipcRenderer.invoke('incursion:block-request-domain', tabId, hostname),
  escapeAdGate: (tabId) => ipcRenderer.invoke('incursion:escape-ad-gate', tabId),
  cloudSignInOAuth: (provider) => ipcRenderer.invoke('cloud:sign-in-oauth', provider),
  cloudSignInEmail: (email, password) => ipcRenderer.invoke('cloud:sign-in-email', email, password),
  cloudSignUpEmail: (email, password, displayName) =>
    ipcRenderer.invoke('cloud:sign-up-email', email, password, displayName),
  cloudSignOut: () => ipcRenderer.invoke('cloud:sign-out'),
  cloudSetPassphrase: (passphrase) => ipcRenderer.invoke('cloud:set-passphrase', passphrase),
  cloudSyncNow: () => ipcRenderer.invoke('cloud:sync-now'),
  getSystemSpecs: () => ipcRenderer.invoke('system:get-specs'),
  setAppEdition: (edition) => ipcRenderer.invoke('system:set-edition', edition),
  updateMediaEngine: (patch) => ipcRenderer.invoke('media-engine:update', patch),
  showDynamicNotification: (item) => ipcRenderer.invoke('notifications:show', item),
  setNotificationsDnd: (enabled) => ipcRenderer.invoke('notifications:set-dnd', enabled),
  snoozeNotifications: (minutes) => ipcRenderer.invoke('notifications:snooze', minutes),
  toggleShortcutsOverlay: () => ipcRenderer.invoke('shortcuts:toggle-overlay'),
  onShortcutsRunAction: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, id: string) => cb(id);
    ipcRenderer.on('shortcuts:run-action', listener);
    return () => ipcRenderer.removeListener('shortcuts:run-action', listener);
  },
  onConfirmExit: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, count: number) => cb(count);
    ipcRenderer.on('browser:confirm-exit', listener);
    return () => ipcRenderer.removeListener('browser:confirm-exit', listener);
  },
  confirmExitAction: (action) => ipcRenderer.invoke('browser:confirm-exit-action', action),
  restoreSessionTabs: (reload) => ipcRenderer.invoke('browser:restore-session-tabs', reload),
  familySetEnabled: (enabled) => ipcRenderer.invoke('family:set-enabled', enabled),
  familySetParentPin: (pin) => ipcRenderer.invoke('family:set-parent-pin', pin),
  familySetBiometric: (enabled) => ipcRenderer.invoke('family:set-biometric', enabled),
  familyVerifyParent: (pin, useBiometric) => ipcRenderer.invoke('family:verify-parent', pin, useBiometric),
  familySetRole: (role, childId) => ipcRenderer.invoke('family:set-role', role, childId),
  familyAddChild: (name) => ipcRenderer.invoke('family:add-child', name),
  familyUpdateChild: (childId, patch) => ipcRenderer.invoke('family:update-child', childId, patch),
  familyRemoveChild: (childId) => ipcRenderer.invoke('family:remove-child', childId),
  familyResolveRequest: (reqId, approve) => ipcRenderer.invoke('family:resolve-request', reqId, approve),
  familyUnlockScreenTime: (pin, useBiometric, bonusMinutes) =>
    ipcRenderer.invoke('family:unlock-screentime', pin, useBiometric, bonusMinutes),
  familyConnectLan: (ipOrHostPort) => ipcRenderer.invoke('family:connect-lan', ipOrHostPort),
  familyRefreshLan: () => ipcRenderer.invoke('family:refresh-lan'),
  setGeminiApiKey: (apiKey) => ipcRenderer.invoke('ai:set-api-key', apiKey),
  summarizeTab: (tabId, question) => ipcRenderer.invoke('ai:summarize-tab', tabId, question),
  readPdfBytes: (pdfUrl) => ipcRenderer.invoke('pdf:read-bytes', pdfUrl),
  saveEditedPdf: (bytes, defaultName) => ipcRenderer.invoke('pdf:save-edited', bytes, defaultName),
  createResearchFolder: (name) => ipcRenderer.invoke('vault:create-folder', name),
  deleteResearchFolder: (folderId) => ipcRenderer.invoke('vault:delete-folder', folderId),
  addResearchClip: (folderId, quote, url, title, aiSummary) =>
    ipcRenderer.invoke('vault:add-clip', folderId, quote, url, title, aiSummary),
  removeResearchClip: (folderId, clipId) => ipcRenderer.invoke('vault:remove-clip', folderId, clipId),
  exportResearchMarkdown: (folderId) => ipcRenderer.invoke('vault:export-markdown', folderId),
  savePageOffline: (tabId) => ipcRenderer.invoke('offline:save-tab', tabId),
  removeOfflinePage: (id) => ipcRenderer.invoke('offline:remove', id),
  printPage: (tabId) => ipcRenderer.invoke('tabs:print', tabId),
  printWithOptions: (tabId, options) => ipcRenderer.invoke('tabs:print-custom', tabId, options),
  generatePrintPreviewPdf: (tabId, options) => ipcRenderer.invoke('tabs:print-preview-pdf', tabId, options),
  printSystemDialog: (tabId) => ipcRenderer.invoke('tabs:print-system', tabId),
  getPrinters: (tabId) => ipcRenderer.invoke('tabs:get-printers', tabId),
  savePageAs: (tabId) => ipcRenderer.invoke('tabs:save-page', tabId),
  captureScreenshot: (tabId) => ipcRenderer.invoke('tabs:screenshot', tabId),
  capturePreviewPng: (tabId) => ipcRenderer.invoke('tabs:capture-preview', tabId),
  captureFullPageSlices: (tabId) => ipcRenderer.invoke('tabs:capture-fullpage', tabId),
  savePngDataUrl: (dataUrl) => ipcRenderer.invoke('tabs:save-png-dataurl', dataUrl),
  saveExportedImage: (dataUrl, format) => ipcRenderer.invoke('tabs:save-exported-image', dataUrl, format),
  toggleMobileView: (tabId) => ipcRenderer.invoke('tabs:toggle-mobile', tabId),
  setPageZoom: (tabId, zoomFactor) => ipcRenderer.invoke('tabs:set-zoom', tabId, zoomFactor),
  hideDistractingItems: (tabId) => ipcRenderer.invoke('tabs:hide-distractions', tabId),
  extractReaderArticle: (tabId) => ipcRenderer.invoke('tabs:extract-reader', tabId),
  findInPage: (tabId, text, forward = true) => ipcRenderer.invoke('tabs:find', tabId, text, forward),
  stopFindInPage: (tabId) => ipcRenderer.invoke('tabs:stop-find', tabId),

  createGroup: (name, color, isPrivate) => ipcRenderer.invoke('groups:create', name, color, isPrivate),
  activateGroup: (groupId) => ipcRenderer.invoke('groups:activate', groupId),
  renameGroup: (groupId, name) => ipcRenderer.invoke('groups:rename', groupId, name),
  deleteGroup: (groupId) => ipcRenderer.invoke('groups:delete', groupId),

  createContainer: (name, color, autoShutMinutes) => ipcRenderer.invoke('containers:create', name, color, autoShutMinutes),
  activateContainer: (containerId) => ipcRenderer.invoke('containers:activate', containerId),
  setContainerAutoShut: (containerId, autoShutMinutes) => ipcRenderer.invoke('containers:set-timer', containerId, autoShutMinutes),
  shutContainerNow: (containerId) => ipcRenderer.invoke('containers:shut-now', containerId),
  deleteContainer: (containerId) => ipcRenderer.invoke('containers:delete', containerId),

  addBookmark: (item) => ipcRenderer.invoke('bookmarks:add', item),
  updateBookmark: (id, title, url) => ipcRenderer.invoke('bookmarks:update', id, title, url),
  removeBookmark: (id) => ipcRenderer.invoke('bookmarks:remove', id),
  addReadingList: (title, url, excerpt) => ipcRenderer.invoke('reading:add', title, url, excerpt),
  toggleReadingListRead: (id) => ipcRenderer.invoke('reading:toggle', id),
  removeReadingList: (id) => ipcRenderer.invoke('reading:remove', id),
  clearHistory: () => ipcRenderer.invoke('history:clear'),

  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  pickWallpaperImage: () => ipcRenderer.invoke('settings:pick-wallpaper'),

  createProfile: (name, color) => ipcRenderer.invoke('profiles:create', name, color),
  deleteProfile: (profileId, pin) => ipcRenderer.invoke('profiles:delete', profileId, pin),
  switchProfile: (profileId) => ipcRenderer.invoke('profiles:switch', profileId),
  signInProfile: (profileId, displayName, email) => ipcRenderer.invoke('profiles:sign-in', profileId, displayName, email),
  signOutProfile: (profileId) => ipcRenderer.invoke('profiles:sign-out', profileId),
  setProfileLock: (profileId, enabled, pin) => ipcRenderer.invoke('profiles:set-lock', profileId, enabled, pin),
  verifyProfileLock: (profileId, pin, useBiometric) =>
    ipcRenderer.invoke('profiles:verify-lock', profileId, pin, useBiometric),
  setProfileSecurityQuestion: (profileId, question, answer) =>
    ipcRenderer.invoke('profiles:set-security-question', profileId, question, answer),
  updateProfilePin: (profileId, oldPin, newPin) =>
    ipcRenderer.invoke('profiles:update-pin', profileId, oldPin, newPin),
  resetProfilePinWithSecurityAnswer: (profileId, answer, newPin) =>
    ipcRenderer.invoke('profiles:reset-pin-security', profileId, answer, newPin),
  blockWebsiteForProfile: (profileId, urlOrHost) =>
    ipcRenderer.invoke('profiles:block-website', profileId, urlOrHost),
  unblockWebsiteForProfile: (profileId, host) =>
    ipcRenderer.invoke('profiles:unblock-website', profileId, host),
  importBrowserData: (source) => ipcRenderer.invoke('profiles:import-data', source),
  setSitePermission: (origin, patch) => ipcRenderer.invoke('permissions:set', origin, patch),
  removeSitePermission: (origin) => ipcRenderer.invoke('permissions:remove', origin),
  clearBrowsingData: (req) => ipcRenderer.invoke('privacy:clear-data', req),
  downloadLanguagePack: (langCode) => ipcRenderer.invoke('languages:download', langCode),
  removeLanguagePack: (langCode) => ipcRenderer.invoke('languages:remove', langCode),
  pickDownloadFolder: () => ipcRenderer.invoke('downloads:pick-folder'),
  showDownloadInFolder: (savePath) => ipcRenderer.send('downloads:show-in-folder', savePath),
  openSystemProxySettings: () => ipcRenderer.send('system:open-proxy'),
  getAboutInfo: () => ipcRenderer.invoke('system:about-info'),
  checkForUpdates: () => ipcRenderer.invoke('system:check-updates'),
  getSearchSuggestions: (query) => ipcRenderer.invoke('search:suggestions', query),
  savePassword: (origin, username, password) => ipcRenderer.invoke('passwords:save', origin, username, password),
  deletePassword: (id) => ipcRenderer.invoke('passwords:delete', id),
  revealPassword: (id) => ipcRenderer.invoke('passwords:reveal', id),
  scanPasswordLeaks: () => ipcRenderer.invoke('passwords:scan'),
  addPaymentMethod: (label, holderName, cardNumber, expiry) =>
    ipcRenderer.invoke('payments:add', label, holderName, cardNumber, expiry),
  deletePaymentMethod: (id) => ipcRenderer.invoke('payments:delete', id),
  addAddress: (fullName, street, city, postalCode, phone) =>
    ipcRenderer.invoke('addresses:add', fullName, street, city, postalCode, phone),
  deleteAddress: (id) => ipcRenderer.invoke('addresses:delete', id),

  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  maximizeWindow: () => ipcRenderer.send('window:maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  panicCloseWindow: () => ipcRenderer.send('window:panic-close'),
  toggleGhostMode: () => ipcRenderer.invoke('privacy:toggle-ghost'),
  setGhostPin: (pin) => ipcRenderer.invoke('privacy:set-ghost-pin', pin),
  verifyGhostAuth: (pin, useBiometric) => ipcRenderer.invoke('privacy:verify-ghost-auth', pin, useBiometric),
  setDecoyViewActive: (active) => ipcRenderer.send('ui:decoy-view', active),

  openGhostWindow: (sessionPassword) => ipcRenderer.invoke('ghost:open', sessionPassword),
  getGhostState: () => ipcRenderer.invoke('ghost:get-state'),
  onGhostStateChange: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: GhostStateSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on('ghost:state-updated', listener);
    return () => ipcRenderer.removeListener('ghost:state-updated', listener);
  },
  verifyGhostSessionPassword: (password, useBiometric) =>
    ipcRenderer.invoke('ghost:verify-password', password, useBiometric),
  setGhostDecoyActive: (active) => ipcRenderer.invoke('ghost:set-decoy', active),
  setGhostLayoutMetrics: (metrics) => ipcRenderer.send('ghost:layout-metrics', metrics),
  ghostCreateTab: (url) => ipcRenderer.invoke('ghost:create-tab', url),
  ghostCloseTab: (tabId) => ipcRenderer.invoke('ghost:close-tab', tabId),
  ghostActivateTab: (tabId) => ipcRenderer.invoke('ghost:activate-tab', tabId),
  ghostNavigateTab: (tabId, input) => ipcRenderer.invoke('ghost:navigate', tabId, input),
  ghostGoBack: (tabId) => ipcRenderer.invoke('ghost:back', tabId),
  ghostGoForward: (tabId) => ipcRenderer.invoke('ghost:forward', tabId),
  ghostReloadTab: (tabId) => ipcRenderer.invoke('ghost:reload', tabId),
  ghostMinimizeWindow: () => ipcRenderer.send('ghost:minimize'),
  ghostMaximizeWindow: () => ipcRenderer.send('ghost:maximize'),
  ghostCloseAndWipe: () => ipcRenderer.invoke('ghost:close-wipe'),

  getChatIdentity: () => ipcRenderer.invoke('chat:get-identity'),
  testChatEncryption: (message) => ipcRenderer.invoke('chat:test-encrypt', message),
  getChatRoomState: () => ipcRenderer.invoke('chat:room-state'),
  onChatRoomUpdate: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: ChatRoomState) => {
      callback(state);
    };
    ipcRenderer.on('chat:room-updated', listener);
    return () => ipcRenderer.removeListener('chat:room-updated', listener);
  },
  hostChatRoom: () => ipcRenderer.invoke('chat:host'),
  joinChatRoom: (roomUrl) => ipcRenderer.invoke('chat:join', roomUrl),
  sendChatMessage: (text) => ipcRenderer.invoke('chat:send', text),
  leaveChatRoom: () => ipcRenderer.invoke('chat:leave')
};

contextBridge.exposeInMainWorld('safariAPI', api);

export interface RetinaXVaultAPI {
  getStatus: () => Promise<{ version: string; initialized: boolean; locked: boolean; hasPin: boolean; autoLockMinutes: number; knightLayerEnabled: boolean }>;
  unlock: (pin?: Uint8Array | string) => Promise<{ ok: boolean; error?: string }>;
  setPin: (newPin: Uint8Array | string, currentPin?: Uint8Array | string) => Promise<{ ok: boolean; error?: string }>;
  setAutoLockMinutes: (minutes: number) => Promise<void>;
  setKnightLayer: (enabled: boolean) => Promise<void>;
  lock: () => Promise<void>;
  save: <T>(bucketName: string, data: T) => Promise<void>;
  load: <T>(bucketName: string) => Promise<T | null>;
  onLocked: (callback: () => void) => () => void;
}

const vaultApi: RetinaXVaultAPI = {
  getStatus: () => ipcRenderer.invoke('retinax-vault:status'),
  unlock: (pin) => ipcRenderer.invoke('retinax-vault:unlock', pin),
  setPin: (newPin, currentPin) => ipcRenderer.invoke('retinax-vault:set-pin', newPin, currentPin),
  setAutoLockMinutes: (minutes) => ipcRenderer.invoke('retinax-vault:set-autolock', minutes),
  setKnightLayer: (enabled) => ipcRenderer.invoke('retinax-vault:set-knight-layer', enabled),
  lock: () => ipcRenderer.invoke('retinax-vault:lock'),
  save: (bucketName, data) => ipcRenderer.invoke('retinax-vault:save', bucketName, data),
  load: (bucketName) => ipcRenderer.invoke('retinax-vault:load', bucketName),
  onLocked: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('retinax-vault:locked', listener);
    return () => ipcRenderer.removeListener('retinax-vault:locked', listener);
  }
};

contextBridge.exposeInMainWorld('retinaxVault', Object.freeze(vaultApi));

export interface KattabommanAPI {
  getStatus: () => Promise<{
    version: string;
    format: 'KTBM';
    initialized: boolean;
    locked: boolean;
    hasPin: boolean;
    autoLockMinutes: number;
    knightLayerEnabled: boolean;
  }>;
  unlock: (pin?: Uint8Array | string) => Promise<{ ok: boolean; error?: string }>;
  setPin: (newPin: Uint8Array | string, currentPin?: Uint8Array | string) => Promise<{ ok: boolean; error?: string }>;
  setAutoLockMinutes: (minutes: number) => Promise<void>;
  setKnightLayer: (enabled: boolean) => Promise<void>;
  lock: () => Promise<void>;
  save: <T>(bucketName: string, data: T) => Promise<void>;
  load: <T>(bucketName: string) => Promise<T | null>;
  openExternalFile: () => Promise<{ ok: boolean; data?: unknown; error?: string }>;
  onLocked: (callback: () => void) => () => void;
  onAlert: (callback: (error: string) => void) => () => void;
}

const kattabommanApi: KattabommanAPI = {
  getStatus: () => ipcRenderer.invoke('kattabomman:status'),
  unlock: (pin) => ipcRenderer.invoke('kattabomman:unlock', pin),
  setPin: (newPin, currentPin) => ipcRenderer.invoke('kattabomman:set-pin', newPin, currentPin),
  setAutoLockMinutes: (minutes) => ipcRenderer.invoke('kattabomman:set-autolock', minutes),
  setKnightLayer: (enabled) => ipcRenderer.invoke('kattabomman:set-knight-layer', enabled),
  lock: () => ipcRenderer.invoke('kattabomman:lock'),
  save: (bucketName, data) => ipcRenderer.invoke('kattabomman:save', bucketName, data),
  load: (bucketName) => ipcRenderer.invoke('kattabomman:load', bucketName),
  openExternalFile: () => ipcRenderer.invoke('kattabomman:open-external'),
  onLocked: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('retinax-vault:locked', listener);
    return () => ipcRenderer.removeListener('retinax-vault:locked', listener);
  },
  onAlert: (callback) => {
    const listener = (_e: Electron.IpcRendererEvent, err: string) => callback(err);
    ipcRenderer.on('kattabomman:alert', listener);
    return () => ipcRenderer.removeListener('kattabomman:alert', listener);
  }
};

contextBridge.exposeInMainWorld('kattabomman', Object.freeze(kattabommanApi));

export interface NetworkPeerInfo {
  peerId: string;
  displayName: string;
  identityPkBase64: string;
  poolId: string;
  host: string;
  wsPort: number;
  lastSeenAt: number;
}

export interface NetworkSignalEnvelope {
  fromPeerId: string;
  targetPeerId: string;
  kind: 'offer' | 'answer' | 'ice' | 'pool-join';
  payload: unknown;
  signature?: string;
}

export interface RetinaXNetworkAPI {
  getProfile: () => Promise<{ peerId: string; displayName: string; identityPkBase64: string }>;
  setDisplayName: (name: string) => Promise<{ peerId: string; displayName: string; identityPkBase64: string }>;
  signPayload: (payload: string) => Promise<string>;
  verifyPayload: (payload: string, signatureBase64: string, identityPkBase64: string) => Promise<boolean>;
  startDiscovery: (mode?: 'lan' | 'wan', poolId?: string) => Promise<{ ok: boolean; error?: string }>;
  stopDiscovery: () => Promise<void>;
  setPoolId: (poolId: string) => Promise<void>;
  setWanConfig: (config: { signalingServerUrl: string; iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> }) => Promise<void>;
  getDiscoveryStatus: () => Promise<{
    mode: 'lan' | 'wan';
    active: boolean;
    poolId: string;
    peers: NetworkPeerInfo[];
    wanConfig: { signalingServerUrl: string; iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> };
  }>;
  sendSignal: (targetPeerId: string, envelope: NetworkSignalEnvelope) => Promise<boolean>;
  pqKeygen: () => Promise<{ xSk: string; xPk: string; kemSk: string; kemPk: string }>;
  pqEncapsulate: (myXSk: string, peerXPk: string, peerKemPk: string) => Promise<{ kemCiphertext: string; sessionKey: string }>;
  pqDecapsulate: (myXSk: string, peerXPk: string, myKemSk: string, kemCt: string) => Promise<string>;
  aeadEncrypt: (keyB64: string, seq: number, plainB64: string) => Promise<{ nonce: string; ciphertext: string }>;
  aeadDecrypt: (keyB64: string, seq: number, nonceB64: string, cipherB64: string) => Promise<string>;
  onPeersChanged: (callback: (peers: NetworkPeerInfo[]) => void) => () => void;
  onSignal: (callback: (envelope: NetworkSignalEnvelope) => void) => () => void;
}

const networkApi: RetinaXNetworkAPI = {
  getProfile: () => ipcRenderer.invoke('identity:getProfile'),
  setDisplayName: (name) => ipcRenderer.invoke('identity:setDisplayName', name),
  signPayload: (payload) => ipcRenderer.invoke('identity:signPayload', payload),
  verifyPayload: (payload, sig, pk) => ipcRenderer.invoke('identity:verifyPayload', payload, sig, pk),
  startDiscovery: (mode, poolId) => ipcRenderer.invoke('network:start-discovery', mode, poolId),
  stopDiscovery: () => ipcRenderer.invoke('network:stop-discovery'),
  setPoolId: (poolId) => ipcRenderer.invoke('network:set-pool', poolId),
  setWanConfig: (config) => ipcRenderer.invoke('network:set-wan-config', config),
  getDiscoveryStatus: () => ipcRenderer.invoke('network:status'),
  sendSignal: (targetPeerId, envelope) => ipcRenderer.invoke('network:send-signal', targetPeerId, envelope),
  pqKeygen: () => ipcRenderer.invoke('network:pq-keygen'),
  pqEncapsulate: (myXSk, peerXPk, peerKemPk) => ipcRenderer.invoke('network:pq-encapsulate', myXSk, peerXPk, peerKemPk),
  pqDecapsulate: (myXSk, peerXPk, myKemSk, kemCt) => ipcRenderer.invoke('network:pq-decapsulate', myXSk, peerXPk, myKemSk, kemCt),
  aeadEncrypt: (keyB64, seq, plainB64) => ipcRenderer.invoke('network:aead-encrypt', keyB64, seq, plainB64),
  aeadDecrypt: (keyB64, seq, nonceB64, cipherB64) => ipcRenderer.invoke('network:aead-decrypt', keyB64, seq, nonceB64, cipherB64),
  onPeersChanged: (callback) => {
    const listener = (_e: Electron.IpcRendererEvent, peers: NetworkPeerInfo[]) => callback(peers);
    ipcRenderer.on('network:peers-updated', listener);
    return () => ipcRenderer.removeListener('network:peers-updated', listener);
  },
  onSignal: (callback) => {
    const listener = (_e: Electron.IpcRendererEvent, env: NetworkSignalEnvelope) => callback(env);
    ipcRenderer.on('network:signal', listener);
    return () => ipcRenderer.removeListener('network:signal', listener);
  }
};

contextBridge.exposeInMainWorld('retinaxNetwork', Object.freeze(networkApi));
