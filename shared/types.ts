export type TabBarStyle = 'separate' | 'compact';
export type ThemeMode = 'system' | 'light' | 'dark';
export type SearchEngineId = 'duckduckgo' | 'google' | 'bing' | 'ecosia';
export type PerformanceMode = 'balanced' | 'performance' | 'eco';
export type AppEdition = 'full' | 'minimal';
export type HardwareTier = 'low' | 'mid' | 'high';
export type MediaEnginePreset = 'off' | 'cinema' | 'music' | 'voice' | 'night';
export type SessionRestoreMode = 'ask' | 'auto' | 'off';
export type CloseBehavior = 'quit' | 'sleep';
export type FamilyRole = 'parent' | 'child';

export interface FamilyChildHistoryEntry {
  url: string;
  title: string;
  visitedAt: number;
}

export interface FamilyChildProfile {
  id: string;
  name: string;
  restrictAdultContent: boolean;
  blockedDomains: string[];
  allowedDomains: string[];
  screenTimeLimitMinutes: number;
  screenTimeUsedMinutes: number;
  lastResetDate: string;
  customLockMessage: string;
  history: FamilyChildHistoryEntry[];
}

export interface FamilyAccessRequest {
  id: string;
  childId: string;
  childName: string;
  url: string;
  hostname: string;
  reason: string;
  requestedAt: number;
  status: 'pending' | 'approved' | 'denied';
}

export interface FamilyLanPeerView {
  id: string;
  name: string;
  ip: string;
  port: number;
  role: FamilyRole;
}

export interface FamilySafetyView {
  enabled: boolean;
  activeRole: FamilyRole;
  activeChildId: string | null;
  hasParentPin: boolean;
  parentBiometricEnabled: boolean;
  children: FamilyChildProfile[];
  accessRequests: FamilyAccessRequest[];
  lanEndpoint?: { ip: string; port: number };
  lanPeers?: FamilyLanPeerView[];
  lanConnectedTarget?: string;
}
export type BuiltinShortcutId =
  | 'readAloud'
  | 'reader'
  | 'print'
  | 'save'
  | 'screenshot'
  | 'translate'
  | 'history'
  | 'performance'
  | 'voice'
  | 'aiSummary'
  | 'searchTabs'
  | 'splitView'
  | 'zapper'
  | 'ghost'
  | 'networkHub'
  | 'chat';

export interface MediaEngineConfig {
  enabled: boolean;
  preset: MediaEnginePreset;
  videoEnhance: boolean;
  audioEnhance: boolean;
  bassBoost: number; // 0..12 dB
  volumeBoost: number; // 1.0..1.6x
}

export interface DynamicNotificationItem {
  id: string;
  title: string;
  body: string;
  source?: string;
  tabId?: string;
  kind?: 'info' | 'security' | 'media' | 'download';
  createdAt: number;
}

export interface CustomShortcutItem {
  id: string;
  label: string;
  url: string;
}

export interface SavedSessionTab {
  url: string;
  title: string;
  groupId: string;
  containerId: string;
}

export interface SystemResourceLimits {
  maxActiveTabsInRam: number;
  tabSleepMs: number;
  disableMeshBackground: boolean;
  disableGlassBlur: boolean;
  disableWallpapers: boolean;
  disableSplitView: boolean;
  maxHistoryEntries: number;
  maxOfflinePages: number;
}

export interface SystemSpecsProfile {
  totalRamGb: number;
  freeRamGb: number;
  cpuCores: number;
  cpuModel: string;
  freeDiskGb: number;
  totalDiskGb: number;
  tier: HardwareTier;
  recommendedEdition: AppEdition;
  activeEdition: AppEdition;
  editionChosen: boolean;
  limits: SystemResourceLimits;
}
export type TrackingPreventionLevel = 'basic' | 'balanced' | 'strict';
export type FamilySafetyMode = 'off' | 'moderate' | 'strict';
export type ClearTimeRange = 'hour' | 'day' | 'week' | 'month' | 'all';
export type DecoyTemplate = 'spreadsheet' | 'notes' | 'terminal';

export interface ClearDataRequest {
  timeRange: ClearTimeRange;
  browsingHistory: boolean;
  downloadHistory: boolean;
  cookiesAndCache: boolean;
  autofillData: boolean;
  sitePermissions: boolean;
  mediaFoundationData: boolean;
}
export type ToolbarShortcutId =
  | 'readAloud'
  | 'reader'
  | 'print'
  | 'save'
  | 'screenshot'
  | 'translate'
  | 'history'
  | 'performance';
export type TabGroupColor = 'blue' | 'purple' | 'pink' | 'red' | 'orange' | 'green' | 'teal' | 'gray';

export interface TabGroup {
  id: string;
  name: string;
  color: TabGroupColor;
  isPrivate: boolean;
  collapsed?: boolean;
}

export interface TabContainer {
  id: string;
  name: string;
  color: TabGroupColor;
  autoShutMinutes: number | null;
  lastActivityAt: number;
}

export interface TabInfo {
  id: string;
  groupId: string;
  containerId: string;
  title: string;
  url: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isPinned: boolean;
  pinnedUrl?: string;
  isPrivate: boolean;
  isMuted: boolean;
  isAudible: boolean;
  isStartPage: boolean;
  zapperActive?: boolean;
  hiddenElementsCount?: number;
  scamRisk?: ScamRiskAlert | null;
  incursionState?: TabIncursionState | null;
  isHttps: boolean;
  isSleeping?: boolean;
  isMobileView?: boolean;
  zoomFactor?: number;
  trackersBlocked: number;
  readerAvailable: boolean;
  lastActiveAt: number;
}

export interface ScamRiskAlert {
  tabId: string;
  url: string;
  hostname: string;
  level: 'high' | 'medium';
  reasons: string[];
  dismissed?: boolean;
}

export type IncursionCategory =
  | 'data-leak'
  | 'hacker'
  | 'spammer'
  | 'ad-burst'
  | 'ad-gate';

export interface IncursionRequestRecord {
  id: string;
  timestamp: number;
  url: string;
  hostname: string;
  method: string;
  resourceType: string;
  category: IncursionCategory;
  reason: string;
  action: 'blocked' | 'flagged' | 'ghosted';
}

export interface TabIncursionState {
  tabId: string;
  hostname: string;
  level: 'critical' | 'warning' | 'info';
  category: IncursionCategory;
  title: string;
  summary: string;
  requests: IncursionRequestRecord[];
  adsGhosted: number;
  popupsBlocked: number;
  adGatesEscaped: number;
  popupDismissed?: boolean;
  adAlertDismissed?: boolean;
  updatedAt: number;
}

export interface AISummaryResult {
  ok: boolean;
  title?: string;
  summary?: string;
  bullets?: string[];
  answer?: string;
  error?: string;
}

export interface ResearchClip {
  id: string;
  quote: string;
  url: string;
  title: string;
  aiSummary?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface ResearchFolder {
  id: string;
  name: string;
  clips: ResearchClip[];
  createdAt: number;
  updatedAt?: number;
}

export interface OfflinePageEntry {
  id: string;
  title: string;
  url: string;
  filePath: string;
  savedAt: number;
  updatedAt?: number;
  sizeBytes?: number;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  folder: string;
  createdAt: number;
  updatedAt?: number;
}

export interface ReadingListItem {
  id: string;
  title: string;
  url: string;
  excerpt?: string;
  isRead: boolean;
  addedAt: number;
}

export interface HistoryItem {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
}

export interface DownloadItem {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  receivedBytes: number;
  totalBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
  startedAt: number;
}

export interface PrivacyStats {
  totalTrackersBlocked: number;
  httpsUpgrades: number;
  blockedDomains: Record<string, number>;
}

export interface ProfileAccount {
  displayName: string;
  email: string;
  signedInAt: number;
}

export interface BrowserProfile {
  id: string;
  name: string;
  color: TabGroupColor;
  account?: ProfileAccount | null;
  lockEnabled?: boolean;
  securityQuestion?: string;
  lockoutUntil?: number;
  lockoutDurationMinutes?: 10 | 30;
  failedLockAttempts?: number;
  blockedWebsites?: string[];
}

export interface LockVerifyResult {
  ok: boolean;
  lockedOut?: boolean;
  lockoutUntil?: number;
  lockoutDurationMinutes?: 10 | 30;
  remainingAttempts?: number;
  message?: string;
}

export type ExternalLinkBehavior = 'new-tab' | 'new-window' | 'current-tab';

export type SitePermissionKey = 'media' | 'geolocation' | 'notifications';

export interface SitePermissionEntry {
  media?: boolean;
  geolocation?: boolean;
  notifications?: boolean;
  disableTrackerBlocking?: boolean;
}

export interface SavedPasswordEntry {
  id: string;
  origin: string;
  username: string;
  passwordCipherBase64: string;
  updatedAt: number;
}

export interface SavedPasswordView {
  id: string;
  origin: string;
  username: string;
  password?: string;
  updatedAt: number;
}

export interface PaymentMethodEntry {
  id: string;
  label: string;
  holderName: string;
  last4: string;
  expiry: string;
}

export interface AddressEntry {
  id: string;
  fullName: string;
  street: string;
  city: string;
  postalCode: string;
  phone: string;
}

export interface PasswordScanIssue {
  id: string;
  origin: string;
  username: string;
  issue: 'weak' | 'reused' | 'common';
  detail: string;
}

export interface BrowserSettings {
  tabBarStyle: TabBarStyle;
  theme: ThemeMode;
  searchEngine: SearchEngineId;
  httpsOnly: boolean;
  trackerBlocking: boolean;
  scamDetectorEnabled?: boolean;
  incursionShieldEnabled?: boolean;
  adGhostEnabled?: boolean;
  youtubeAdBlockEnabled?: boolean;
  showFavoritesBar: boolean;
  showFavoritesOnStart: boolean;
  showPrivacyReportOnStart: boolean;
  showReadingListOnStart: boolean;
  wallpaperId: string;
  customWallpaperDataUrl?: string;
  glassIntensity: number;
  activeProfileId: string;
  textColor?: string;
  performanceMode: PerformanceMode;
  showToolbarShortcuts: boolean;
  toolbarShortcutOrder: ToolbarShortcutId[];
  disableWebsiteAnimations: boolean;
  siteSignInPrompt: boolean;
  autoFillCredentials: boolean;
  externalLinkBehavior: ExternalLinkBehavior;
  askToSavePasswords: boolean;
  autoUpgradePasswords: boolean;
  savePaymentMethods: boolean;
  saveAddresses: boolean;
  autoFillPasswords: boolean;
  suggestPasskeys: boolean;
  promptDeviceAuthBeforeFill: boolean;
  showRevealPasswordButton: boolean;
  suggestStrongPasswords: boolean;
  trackingPreventionLevel: TrackingPreventionLevel;
  typoProtection: boolean;
  clearOnCloseGhost: boolean;
  enablePrivateIp: boolean;
  sendDoNotTrack: boolean;
  familySafetyMode: FamilySafetyMode;
  ghostMode: boolean;
  decoyTemplate: DecoyTemplate;
  decoyUrl: string;
  pageColorMode: 'system' | 'custom';
  customPageBg?: string;
  fontFamily: string;
  fontSize: number;
  preferredLanguage: string;
  offlineTranslationEnabled: boolean;
  downloadedLanguages: string[];
  defaultDownloadPath?: string;
  askDownloadLocation: boolean;
  openOfficeFilesInBrowser?: boolean;
  showDownloadsMenuOnStart?: boolean;
  clearOnCloseOptions?: {
    browsingHistory: boolean;
    downloadHistory: boolean;
    cookiesAndSiteData: boolean;
    cachedImagesAndFiles: boolean;
    sitePermissions: boolean;
  };
  highVisibilityFocusOutline: boolean;
  defaultPageZoom: number;
  showMiniSelectionMenu: boolean;
  startupBoost: boolean;
  continueBackgroundRunning: boolean;
  graphicsAcceleration: boolean;
  enhanceVideos: boolean;
  autoCheckUpdates: boolean;
  downloadUpdatesOnMetered?: boolean;
  updateWhenIdle?: boolean;
  searchSuggestionsEnabled: boolean;
  appEdition?: AppEdition;
  editionChosen?: boolean;
  mediaEngine?: MediaEngineConfig;
  notificationsDnd?: boolean;
  notificationsSnoozedUntil?: number;
  customShortcuts?: CustomShortcutItem[];
  pinnedMainShortcuts?: BuiltinShortcutId[];
  spotlightEnabled?: boolean;
  spotlightSuggestionsEnabled?: boolean;
  sessionRestoreMode?: SessionRestoreMode;
  preventMediaAutoplayOnRestore?: boolean;
  closeBehavior?: CloseBehavior;
}

export interface PrinterOption {
  name: string;
  displayName: string;
  isDefault: boolean;
  supportsColor: boolean;
}

export interface PrintJobOptions {
  printerName: string;
  copies: number;
  landscape: boolean;
  colorMode: 'color' | 'monochrome';
  pagesMode: 'all' | 'odd' | 'even' | 'custom';
  customPages: string;
  duplexMode: 'simplex' | 'longEdge' | 'shortEdge';
  paperSize: 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal' | 'Tabloid';
  scaleMode: 'fit' | 'actual' | 'custom';
  customScale: number;
  pagesPerSheet: number;
  marginsMode: 'default' | 'minimum' | 'custom';
  marginUnit: 'mm' | 'cm' | 'in' | 'px';
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  headersAndFooters: boolean;
  backgroundGraphics: boolean;
}

export interface FullPageSliceResult {
  slices: string[];
  viewportWidth: number;
  viewportHeight: number;
  totalHeight: number;
}

export interface BrowserAboutInfo {
  appVersion: string;
  electronVersion: string;
  chromiumVersion: string;
  nodeVersion: string;
  v8Version: string;
  platform: string;
  arch: string;
}

export interface ReaderArticle {
  title: string;
  byline?: string;
  siteName?: string;
  contentHtml: string;
  textContent: string;
  url: string;
}

export interface ChatIdentityStub {
  deviceId: string;
  fingerprint: string;
  publicKeyBase64: string;
  algorithm: 'X25519 + AES-256-GCM' | 'X25519 + ML-KEM-768 (HKDF-SHA256 Ratchet)';
}

export interface ChatEncryptedDemoResult {
  ciphertextBase64: string;
  ivBase64: string;
  authTagBase64: string;
  decryptedPreview: string;
}

export interface ChatRoomMessage {
  id: string;
  senderId: string;
  senderFingerprint: string;
  text: string;
  timestamp: number;
  isSelf: boolean;
  ciphertextPreview: string;
}

export interface ChatRoomState {
  status: 'disconnected' | 'hosting' | 'connected';
  roomUrl: string;
  peerCount: number;
  peerFingerprints: string[];
  messages: ChatRoomMessage[];
  error?: string;
}

export type SyncStatus = 'signed-out' | 'idle' | 'syncing' | 'offline' | 'error';
export interface SyncTombstone {
  entityType: 'bookmark' | 'researchFolder' | 'researchClip' | 'offlinePage';
  id: string;
  deletedAt: number;
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error';

export interface UpdateStatusState {
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion?: string;
  progressPercent?: number;
  bytesPerSecond?: number;
  transferredBytes?: number;
  totalBytes?: number;
  checkedAt?: number;
  error?: string;
}

export interface PendingTabRedirectRequest {
  id: string;
  sourceTabId: string;
  sourceHost: string;
  targetUrl: string;
  targetHost: string;
  createdAt: number;
}

export interface BrowserStateSnapshot {
  tabs: TabInfo[];
  groups: TabGroup[];
  containers: TabContainer[];
  profiles: BrowserProfile[];
  activeTabId: string;
  splitTabId?: string | null;
  splitLeftTabId?: string | null;
  splitRatio?: number;
  activeGroupId: string;
  activeContainerId: string;
  bookmarks: BookmarkItem[];
  readingList: ReadingListItem[];
  history: HistoryItem[];
  downloads: DownloadItem[];
  privacyStats: PrivacyStats;
  sitePermissions: Record<string, SitePermissionEntry>;
  passwords: SavedPasswordView[];
  paymentMethods: PaymentMethodEntry[];
  addresses: AddressEntry[];
  frequentSearches: Array<{ query: string; count: number; lastUsedAt: number }>;
  hasGhostPin: boolean;
  hasGeminiApiKey?: boolean;
  researchFolders?: ResearchFolder[];
  offlinePages?: OfflinePageEntry[];
  systemSpecs?: SystemSpecsProfile;
  isCinematicFullscreen?: boolean;
  restoreTabsPrompt?: SavedSessionTab[];
  familySafety?: FamilySafetyView;
  screenTimeLocked?: { childId: string; childName: string; message: string } | null;
  pendingTabRedirect?: PendingTabRedirectRequest | null;
  updateStatus?: UpdateStatusState;
  settings: BrowserSettings;
}

export interface GhostTabInfo {
  id: string;
  title: string;
  url: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isStartPage: boolean;
}

export interface GhostStateSnapshot {
  tabs: GhostTabInfo[];
  activeTabId: string;
  decoyActive: boolean;
  decoyUrl: string;
}

export interface TabSearchResult {
  tabId: string;
  title: string;
  url: string;
  favicon?: string;
  groupId: string;
  snippet?: string;
  score: number;
}

export interface LayoutMetrics {
  topBarHeight: number;
  sidebarWidth: number;
  chatDrawerWidth: number;
  aiDrawerWidth?: number;
  hasOverlay: boolean;
  splitRatio?: number;
}
