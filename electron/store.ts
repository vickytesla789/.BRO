import { app, safeStorage } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import {
  AddressEntry,
  BookmarkItem,
  BrowserProfile,
  BrowserSettings,
  ClearDataRequest,
  FamilyAccessRequest,
  FamilyChildProfile,
  FamilyRole,
  FamilySafetyView,
  HistoryItem,
  LockVerifyResult,
  OfflinePageEntry,
  PasswordScanIssue,
  PaymentMethodEntry,
  PrivacyStats,
  ReadingListItem,
  ResearchClip,
  ResearchFolder,
  SavedPasswordEntry,
  SavedPasswordView,
  SavedSessionTab,
  SitePermissionEntry,
  SyncTombstone,
  TabGroup
} from '../shared/types';

export interface ProfileLockSecurityState {
  failedAttempts: number;
  lockoutUntil: number;
  consecutiveLockouts: number;
  lockoutDurationMinutes?: 10 | 30;
}

export interface PersistedData {
  settings: BrowserSettings;
  bookmarks: BookmarkItem[];
  readingList: ReadingListItem[];
  history: HistoryItem[];
  groups: TabGroup[];
  profiles: BrowserProfile[];
  profileLockHashes: Record<string, string>;
  profileSecurityAnswerHashes: Record<string, string>;
  profileLockSecurity: Record<string, ProfileLockSecurityState>;
  hiddenSelectors: Record<string, string[]>;
  privacyStats: PrivacyStats;
  sitePermissions: Record<string, SitePermissionEntry>;
  passwords: SavedPasswordEntry[];
  paymentMethods: PaymentMethodEntry[];
  addresses: AddressEntry[];
  frequentSearches: Array<{ query: string; count: number; lastUsedAt: number }>;
  offlinePages: OfflinePageEntry[];
  pinnedTabs?: Array<{ url: string; title: string; groupId: string; containerId: string }>;
  savedSessionTabs?: SavedSessionTab[];
  deletedRecords?: SyncTombstone[];
  settingsUpdatedAt?: number;
  ghostPinHash?: string;
  geminiApiKeyEncrypted?: string;
  familySafety?: {
    enabled: boolean;
    activeRole: FamilyRole;
    activeChildId: string | null;
    parentPinHash?: string;
    parentBiometricEnabled: boolean;
    children: FamilyChildProfile[];
    accessRequests: FamilyAccessRequest[];
  };
}

const DEFAULT_SETTINGS: BrowserSettings = {
  tabBarStyle: 'separate',
  theme: 'system',
  searchEngine: 'duckduckgo',
  httpsOnly: true,
  trackerBlocking: true,
  showFavoritesBar: true,
  showFavoritesOnStart: true,
  showPrivacyReportOnStart: true,
  showReadingListOnStart: true,
  wallpaperId: 'aurora',
  glassIntensity: 70,
  activeProfileId: 'profile-personal',
  textColor: 'auto',
  performanceMode: 'balanced',
  showToolbarShortcuts: true,
  toolbarShortcutOrder: [
    'readAloud',
    'reader',
    'print',
    'save',
    'screenshot',
    'translate',
    'history',
    'performance'
  ],
  disableWebsiteAnimations: false,
  siteSignInPrompt: true,
  autoFillCredentials: true,
  externalLinkBehavior: 'new-tab',
  askToSavePasswords: true,
  autoUpgradePasswords: false,
  savePaymentMethods: true,
  saveAddresses: true,
  autoFillPasswords: true,
  suggestPasskeys: true,
  promptDeviceAuthBeforeFill: true,
  showRevealPasswordButton: true,
  suggestStrongPasswords: true,
  trackingPreventionLevel: 'balanced',
  typoProtection: true,
  scamDetectorEnabled: true,
  incursionShieldEnabled: true,
  adGhostEnabled: true,
  youtubeAdBlockEnabled: false,
  clearOnCloseGhost: false,
  enablePrivateIp: false,
  sendDoNotTrack: true,
  familySafetyMode: 'off',
  ghostMode: false,
  decoyTemplate: 'spreadsheet',
  decoyUrl: 'https://en.wikipedia.org/wiki/Main_Page',
  pageColorMode: 'system',
  customPageBg: '#121826',
  fontFamily: 'Roboto',
  fontSize: 13,
  preferredLanguage: 'en',
  offlineTranslationEnabled: false,
  downloadedLanguages: [],
  defaultDownloadPath: '',
  askDownloadLocation: false,
  openOfficeFilesInBrowser: true,
  showDownloadsMenuOnStart: true,
  clearOnCloseOptions: {
    browsingHistory: false,
    downloadHistory: false,
    cookiesAndSiteData: false,
    cachedImagesAndFiles: false,
    sitePermissions: false
  },
  highVisibilityFocusOutline: false,
  defaultPageZoom: 1,
  showMiniSelectionMenu: true,
  startupBoost: true,
  continueBackgroundRunning: false,
  graphicsAcceleration: true,
  enhanceVideos: false,
  autoCheckUpdates: true,
  downloadUpdatesOnMetered: false,
  updateWhenIdle: false,
  searchSuggestionsEnabled: true,
  mediaEngine: {
    enabled: false,
    preset: 'cinema',
    videoEnhance: true,
    audioEnhance: true,
    bassBoost: 4,
    volumeBoost: 1.15
  },
  notificationsDnd: false,
  notificationsSnoozedUntil: 0,
  pinnedMainShortcuts: ['ghost', 'screenshot', 'performance', 'translate'],
  spotlightEnabled: true,
  spotlightSuggestionsEnabled: true,
  sessionRestoreMode: 'ask',
  preventMediaAutoplayOnRestore: true,
  closeBehavior: 'quit'
};

const DEFAULT_PROFILES: BrowserProfile[] = [
  { id: 'profile-personal', name: 'Personal', color: 'blue' },
  { id: 'profile-work', name: 'Work', color: 'orange' }
];

const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  { id: 'bm-apple', title: 'Apple', url: 'https://www.apple.com', folder: 'Favorites', createdAt: Date.now() },
  { id: 'bm-wiki', title: 'Wikipedia', url: 'https://www.wikipedia.org', folder: 'Favorites', createdAt: Date.now() },
  { id: 'bm-github', title: 'GitHub', url: 'https://github.com', folder: 'Favorites', createdAt: Date.now() },
  { id: 'bm-mdn', title: 'MDN Web Docs', url: 'https://developer.mozilla.org', folder: 'Favorites', createdAt: Date.now() },
  { id: 'bm-ddg', title: 'DuckDuckGo', url: 'https://duckduckgo.com', folder: 'Favorites', createdAt: Date.now() }
];

const DEFAULT_GROUPS: TabGroup[] = [
  { id: 'default', name: 'Personal', color: 'blue', isPrivate: false }
];

const DEFAULT_DATA: PersistedData = {
  settings: DEFAULT_SETTINGS,
  bookmarks: DEFAULT_BOOKMARKS,
  readingList: [],
  history: [],
  groups: DEFAULT_GROUPS,
  profiles: DEFAULT_PROFILES,
  profileLockHashes: {},
  profileSecurityAnswerHashes: {},
  profileLockSecurity: {},
  hiddenSelectors: {},
  privacyStats: { totalTrackersBlocked: 0, httpsUpgrades: 0, blockedDomains: {} },
  sitePermissions: {},
  passwords: [],
  paymentMethods: [],
  addresses: [],
  frequentSearches: [],
  offlinePages: []
};

export class BrowserStore {
  private filePath: string;
  private vaultFilePath: string;
  private data: PersistedData;
  private researchFolders: ResearchFolder[];
  private onLocalMutation?: () => void;

  private saveTimer: NodeJS.Timeout | null = null;
  private pendingSave = false;

  setOnLocalMutation(cb: () => void): void {
    this.onLocalMutation = cb;
  }

  private addTombstone(entityType: SyncTombstone['entityType'], id: string): void {
    const existing = this.data.deletedRecords ?? [];
    const filtered = existing.filter((t) => !(t.entityType === entityType && t.id === id));
    filtered.push({ entityType, id, deletedAt: Date.now() });
    this.data.deletedRecords = filtered.slice(-500);
  }

  constructor() {
    const userData = app.getPath('userData');
    this.filePath = path.join(userData, 'veloce-browser-data.json');
    this.vaultFilePath = path.join(userData, 'research-vault.json');
    this.data = this.load();
    this.researchFolders = this.loadVault();
  }

  private load(): PersistedData {
    try {
      if (!fs.existsSync(this.filePath)) return structuredClone(DEFAULT_DATA);
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      return {
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : structuredClone(DEFAULT_BOOKMARKS),
        readingList: Array.isArray(parsed.readingList) ? parsed.readingList : [],
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 500) : [],
        groups:
          Array.isArray(parsed.groups) && parsed.groups.length > 0
            ? parsed.groups.filter((g) => !g.isPrivate)
            : structuredClone(DEFAULT_GROUPS),
        profiles:
          Array.isArray(parsed.profiles) && parsed.profiles.length > 0
            ? parsed.profiles
            : structuredClone(DEFAULT_PROFILES),
        profileLockHashes: parsed.profileLockHashes ?? {},
        profileSecurityAnswerHashes: parsed.profileSecurityAnswerHashes ?? {},
        profileLockSecurity: parsed.profileLockSecurity ?? {},
        hiddenSelectors: parsed.hiddenSelectors ?? {},
        privacyStats: {
          totalTrackersBlocked: parsed.privacyStats?.totalTrackersBlocked ?? 0,
          httpsUpgrades: parsed.privacyStats?.httpsUpgrades ?? 0,
          blockedDomains: parsed.privacyStats?.blockedDomains ?? {}
        },
        sitePermissions: parsed.sitePermissions ?? {},
        passwords: Array.isArray(parsed.passwords) ? parsed.passwords : [],
        paymentMethods: Array.isArray(parsed.paymentMethods) ? parsed.paymentMethods : [],
        addresses: Array.isArray(parsed.addresses) ? parsed.addresses : [],
        frequentSearches: Array.isArray(parsed.frequentSearches) ? parsed.frequentSearches : [],
        offlinePages: Array.isArray(parsed.offlinePages) ? parsed.offlinePages : [],
        pinnedTabs: Array.isArray(parsed.pinnedTabs) ? parsed.pinnedTabs : [],
        savedSessionTabs: Array.isArray(parsed.savedSessionTabs) ? parsed.savedSessionTabs : [],
        deletedRecords: Array.isArray(parsed.deletedRecords) ? parsed.deletedRecords : [],
        settingsUpdatedAt: typeof parsed.settingsUpdatedAt === 'number' ? parsed.settingsUpdatedAt : 0,
        ghostPinHash: parsed.ghostPinHash,
        geminiApiKeyEncrypted: parsed.geminiApiKeyEncrypted,
        familySafety: parsed.familySafety ?? {
          enabled: false,
          activeRole: 'parent',
          activeChildId: null,
          parentBiometricEnabled: false,
          children: [],
          accessRequests: []
        }
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  private save(): void {
    this.pendingSave = false;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const toSave: PersistedData = {
        ...this.data,
        groups: this.data.groups.filter((g) => !g.isPrivate),
        history: this.data.history.slice(0, 500)
      };
      fs.writeFileSync(this.filePath, JSON.stringify(toSave), 'utf-8');
    } catch {
      // Ignore write errors on shutdown race
    }
  }

  private writingAsync = false;

  private saveAsync(): void {
    if (this.writingAsync) {
      this.pendingSave = true;
      return;
    }
    this.pendingSave = false;
    this.writingAsync = true;
    const toSave: PersistedData = {
      ...this.data,
      groups: this.data.groups.filter((g) => !g.isPrivate),
      history: this.data.history.slice(0, 500)
    };
    const payload = JSON.stringify(toSave);
    const dir = path.dirname(this.filePath);
    fs.promises
      .mkdir(dir, { recursive: true })
      .then(() => fs.promises.writeFile(this.filePath, payload, 'utf-8'))
      .catch(() => {})
      .finally(() => {
        this.writingAsync = false;
        if (this.pendingSave) {
          this.scheduleSave(250);
        }
      });
  }

  private scheduleSave(delayMs = 600): void {
    this.pendingSave = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (this.pendingSave) this.saveAsync();
    }, delayMs);
    this.saveTimer.unref?.();
  }

  flushSave(): void {
    if (this.pendingSave) {
      this.save();
    }
  }

  getData(): PersistedData {
    return this.data;
  }

  updateSettings(patch: Partial<BrowserSettings>): BrowserSettings {
    this.data.settings = { ...this.data.settings, ...patch };
    this.data.settingsUpdatedAt = Date.now();
    this.save();
    this.onLocalMutation?.();
    return this.data.settings;
  }

  addProfile(profile: BrowserProfile): BrowserProfile[] {
    this.data.profiles.push(profile);
    this.save();
    return this.data.profiles;
  }

  deleteProfile(profileId: string): { ok: boolean; error?: string } {
    if (this.data.profiles.length <= 1) {
      return { ok: false, error: 'Cannot delete the last remaining profile.' };
    }
    const exists = this.data.profiles.some((p) => p.id === profileId);
    if (!exists) {
      return { ok: false, error: 'Profile not found.' };
    }
    this.data.profiles = this.data.profiles.filter((p) => p.id !== profileId);
    delete this.data.profileLockHashes[profileId];
    delete this.data.profileSecurityAnswerHashes[profileId];
    delete this.data.profileLockSecurity[profileId];
    if (this.data.settings.activeProfileId === profileId) {
      this.data.settings.activeProfileId = this.data.profiles[0].id;
      this.data.settingsUpdatedAt = Date.now();
    }
    this.save();
    return { ok: true };
  }

  setProfileAccount(
    profileId: string,
    account: { displayName: string; email: string; signedInAt: number } | null
  ): void {
    this.data.profiles = this.data.profiles.map((p) =>
      p.id === profileId ? { ...p, account } : p
    );
    this.save();
  }

  private hashSecret(value: string): string {
    const cryptoMod = require('crypto') as typeof import('crypto');
    return cryptoMod.createHash('sha256').update(value).digest('hex');
  }

  private getLockSecurity(profileId: string): ProfileLockSecurityState {
    return (
      this.data.profileLockSecurity[profileId] ?? {
        failedAttempts: 0,
        lockoutUntil: 0,
        consecutiveLockouts: 0
      }
    );
  }

  private syncProfileLockMeta(profileId: string): void {
    const sec = this.getLockSecurity(profileId);
    const activeLockout = sec.lockoutUntil > Date.now();
    this.data.profiles = this.data.profiles.map((p) =>
      p.id === profileId
        ? {
            ...p,
            failedLockAttempts: sec.failedAttempts,
            lockoutUntil: activeLockout ? sec.lockoutUntil : undefined,
            lockoutDurationMinutes: activeLockout ? sec.lockoutDurationMinutes : undefined
          }
        : p
    );
  }

  isProfileBlocked(profileId: string): {
    blocked: boolean;
    lockoutUntil?: number;
    durationMinutes?: 10 | 30;
  } {
    const sec = this.getLockSecurity(profileId);
    if (sec.lockoutUntil > Date.now()) {
      return {
        blocked: true,
        lockoutUntil: sec.lockoutUntil,
        durationMinutes: sec.lockoutDurationMinutes ?? 10
      };
    }
    return { blocked: false };
  }

  clearProfileLockout(profileId: string): void {
    this.data.profileLockSecurity[profileId] = {
      failedAttempts: 0,
      lockoutUntil: 0,
      consecutiveLockouts: 0
    };
    this.syncProfileLockMeta(profileId);
    this.save();
  }

  setProfileLock(profileId: string, enabled: boolean, pin?: string): void {
    if (enabled && pin && pin.trim()) {
      this.data.profileLockHashes[profileId] = this.hashSecret(pin.trim());
    }
    this.data.profiles = this.data.profiles.map((p) =>
      p.id === profileId ? { ...p, lockEnabled: enabled } : p
    );
    if (!enabled) {
      delete this.data.profileLockHashes[profileId];
    }
    this.clearProfileLockout(profileId);
  }

  setProfileSecurityQuestion(profileId: string, question: string, answer: string): void {
    const cleanQ = question.trim();
    const cleanA = answer.trim().toLowerCase();
    if (!cleanQ || !cleanA) return;
    this.data.profileSecurityAnswerHashes[profileId] = this.hashSecret(cleanA);
    this.data.profiles = this.data.profiles.map((p) =>
      p.id === profileId ? { ...p, securityQuestion: cleanQ } : p
    );
    this.save();
  }

  verifyProfileLock(profileId: string, pin: string): LockVerifyResult {
    const now = Date.now();
    const sec = this.getLockSecurity(profileId);
    if (sec.lockoutUntil > now) {
      this.syncProfileLockMeta(profileId);
      const mins = sec.lockoutDurationMinutes ?? 10;
      return {
        ok: false,
        lockedOut: true,
        lockoutUntil: sec.lockoutUntil,
        lockoutDurationMinutes: mins,
        message:
          mins === 30
            ? 'Account blocked for 30 minutes due to consecutive failed attempts.'
            : 'Account locked for 10 minutes due to multiple wrong PIN attempts.'
      };
    }

    const expected = this.data.profileLockHashes[profileId];
    if (!expected) {
      this.clearProfileLockout(profileId);
      return { ok: true };
    }

    const candidate = this.hashSecret(pin.trim());
    if (candidate === expected) {
      this.clearProfileLockout(profileId);
      return { ok: true };
    }

    const MAX_ATTEMPTS = 3;
    const nextFailed = sec.failedAttempts + 1;
    if (nextFailed >= MAX_ATTEMPTS) {
      const nextConsecutive = sec.consecutiveLockouts + 1;
      const durationMinutes: 10 | 30 = nextConsecutive >= 2 ? 30 : 10;
      const lockoutUntil = now + durationMinutes * 60 * 1000;
      this.data.profileLockSecurity[profileId] = {
        failedAttempts: 0,
        lockoutUntil,
        consecutiveLockouts: nextConsecutive,
        lockoutDurationMinutes: durationMinutes
      };
      this.syncProfileLockMeta(profileId);
      this.save();
      return {
        ok: false,
        lockedOut: true,
        lockoutUntil,
        lockoutDurationMinutes: durationMinutes,
        message:
          durationMinutes === 30
            ? 'Consecutive failures detected. Account blocked for 30 minutes.'
            : 'Multiple wrong PIN attempts. Account locked for 10 minutes.'
      };
    }

    this.data.profileLockSecurity[profileId] = {
      ...sec,
      failedAttempts: nextFailed,
      lockoutUntil: 0
    };
    this.syncProfileLockMeta(profileId);
    this.save();
    const remaining = MAX_ATTEMPTS - nextFailed;
    return {
      ok: false,
      remainingAttempts: remaining,
      message: `Incorrect PIN. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining before 10-minute lock.`
    };
  }

  updateProfilePin(profileId: string, oldPin: string, newPin: string): LockVerifyResult {
    const cleanNew = newPin.trim();
    if (!cleanNew) {
      return { ok: false, message: 'Please enter a new PIN.' };
    }
    const check = this.verifyProfileLock(profileId, oldPin);
    if (!check.ok) return check;
    this.data.profileLockHashes[profileId] = this.hashSecret(cleanNew);
    this.clearProfileLockout(profileId);
    return { ok: true, message: 'PIN updated successfully.' };
  }

  resetProfilePinWithSecurityAnswer(
    profileId: string,
    answer: string,
    newPin: string
  ): LockVerifyResult {
    const expectedAnswer = this.data.profileSecurityAnswerHashes[profileId];
    if (!expectedAnswer) {
      return { ok: false, message: 'No security question is set for this profile.' };
    }
    const cleanNew = newPin.trim();
    if (!cleanNew) {
      return { ok: false, message: 'Please enter a new PIN.' };
    }
    const candidate = this.hashSecret(answer.trim().toLowerCase());
    if (candidate !== expectedAnswer) {
      return { ok: false, message: 'Incorrect security question answer.' };
    }
    this.data.profileLockHashes[profileId] = this.hashSecret(cleanNew);
    this.data.profiles = this.data.profiles.map((p) =>
      p.id === profileId ? { ...p, lockEnabled: true } : p
    );
    this.clearProfileLockout(profileId);
    return { ok: true, message: 'Security answer verified. PIN reset successfully.' };
  }

  private normalizeWebsiteHost(urlOrHost: string): string {
    const trimmed = urlOrHost.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      return parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return trimmed.toLowerCase().replace(/^www\./, '');
    }
  }

  blockWebsiteForProfile(profileId: string, urlOrHost: string): string {
    const host = this.normalizeWebsiteHost(urlOrHost);
    if (!host) return '';
    this.data.profiles = this.data.profiles.map((p) => {
      if (p.id !== profileId) return p;
      const existing = p.blockedWebsites ?? [];
      if (existing.includes(host)) return p;
      return { ...p, blockedWebsites: [...existing, host] };
    });
    this.save();
    return host;
  }

  unblockWebsiteForProfile(profileId: string, host: string): void {
    const target = this.normalizeWebsiteHost(host);
    this.data.profiles = this.data.profiles.map((p) => {
      if (p.id !== profileId) return p;
      return {
        ...p,
        blockedWebsites: (p.blockedWebsites ?? []).filter((h) => h !== target)
      };
    });
    this.save();
  }

  isWebsiteBlockedForActiveProfile(url: string): boolean {
    const active = this.data.profiles.find((p) => p.id === this.data.settings.activeProfileId);
    const blocked = active?.blockedWebsites ?? [];
    if (blocked.length === 0) return false;
    const host = this.normalizeWebsiteHost(url);
    if (!host) return false;
    return blocked.some((b) => host === b || host.endsWith(`.${b}`));
  }

  getHiddenSelectors(urlOrHost: string): string[] {
    const host = this.normalizeWebsiteHost(urlOrHost);
    if (!host) return [];
    return this.data.hiddenSelectors[host] ?? [];
  }

  addHiddenSelector(urlOrHost: string, selector: string): string[] {
    const host = this.normalizeWebsiteHost(urlOrHost);
    const cleanSel = selector.trim();
    if (!host || !cleanSel) return [];
    const existing = this.data.hiddenSelectors[host] ?? [];
    if (!existing.includes(cleanSel)) {
      this.data.hiddenSelectors[host] = [...existing, cleanSel];
      this.save();
    }
    return this.data.hiddenSelectors[host];
  }

  clearHiddenSelectors(urlOrHost: string): void {
    const host = this.normalizeWebsiteHost(urlOrHost);
    if (!host || !this.data.hiddenSelectors[host]) return;
    delete this.data.hiddenSelectors[host];
    this.save();
  }

  setGeminiApiKey(apiKey: string): void {
    const clean = apiKey.trim();
    if (!clean) {
      delete this.data.geminiApiKeyEncrypted;
      this.save();
      return;
    }
    try {
      if (safeStorage.isEncryptionAvailable()) {
        this.data.geminiApiKeyEncrypted = safeStorage.encryptString(clean).toString('base64');
      } else {
        this.data.geminiApiKeyEncrypted = Buffer.from(clean, 'utf-8').toString('base64');
      }
    } catch {
      this.data.geminiApiKeyEncrypted = Buffer.from(clean, 'utf-8').toString('base64');
    }
    this.save();
  }

  getGeminiApiKey(): string {
    const enc = this.data.geminiApiKeyEncrypted;
    if (!enc) return '';
    try {
      const buf = Buffer.from(enc, 'base64');
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(buf);
      }
      return buf.toString('utf-8');
    } catch {
      try {
        return Buffer.from(enc, 'base64').toString('utf-8');
      } catch {
        return '';
      }
    }
  }

  hasGeminiApiKey(): boolean {
    return Boolean(this.data.geminiApiKeyEncrypted);
  }

  private loadVault(): ResearchFolder[] {
    try {
      if (!fs.existsSync(this.vaultFilePath)) {
        return [
          {
            id: 'vault-general',
            name: 'General Research',
            clips: [],
            createdAt: Date.now()
          }
        ];
      }
      const raw = fs.readFileSync(this.vaultFilePath, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0
        ? parsed
        : [{ id: 'vault-general', name: 'General Research', clips: [], createdAt: Date.now() }];
    } catch {
      return [{ id: 'vault-general', name: 'General Research', clips: [], createdAt: Date.now() }];
    }
  }

  private saveVault(): void {
    try {
      fs.mkdirSync(path.dirname(this.vaultFilePath), { recursive: true });
      fs.writeFileSync(this.vaultFilePath, JSON.stringify(this.researchFolders, null, 2), 'utf-8');
    } catch {
      // Ignore write errors
    }
  }

  getResearchFolders(): ResearchFolder[] {
    return this.researchFolders;
  }

  createResearchFolder(name: string): ResearchFolder {
    const now = Date.now();
    const folder: ResearchFolder = {
      id: `vault-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || 'Untitled Research',
      clips: [],
      createdAt: now,
      updatedAt: now
    };
    this.researchFolders = [folder, ...this.researchFolders];
    this.saveVault();
    this.onLocalMutation?.();
    return folder;
  }

  deleteResearchFolder(folderId: string): void {
    if (this.researchFolders.length <= 1) return;
    this.researchFolders = this.researchFolders.filter((f) => f.id !== folderId);
    this.addTombstone('researchFolder', folderId);
    this.saveVault();
    this.save();
    this.onLocalMutation?.();
  }

  addResearchClip(folderId: string, clip: Omit<ResearchClip, 'id' | 'createdAt'>): void {
    const targetId = this.researchFolders.some((f) => f.id === folderId)
      ? folderId
      : this.researchFolders[0]?.id;
    if (!targetId) return;
    const now = Date.now();
    const entry: ResearchClip = {
      ...clip,
      id: `clip-${now}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now
    };
    this.researchFolders = this.researchFolders.map((f) =>
      f.id === targetId ? { ...f, clips: [entry, ...f.clips], updatedAt: now } : f
    );
    this.saveVault();
    this.onLocalMutation?.();
  }

  removeResearchClip(folderId: string, clipId: string): void {
    const now = Date.now();
    this.researchFolders = this.researchFolders.map((f) =>
      f.id === folderId
        ? { ...f, clips: f.clips.filter((c) => c.id !== clipId), updatedAt: now }
        : f
    );
    this.addTombstone('researchClip', clipId);
    this.saveVault();
    this.save();
    this.onLocalMutation?.();
  }

  addOfflinePage(entry: OfflinePageEntry): void {
    const stamped = { ...entry, updatedAt: entry.updatedAt ?? Date.now() };
    this.data.offlinePages = [stamped, ...this.data.offlinePages.filter((p) => p.url !== entry.url)].slice(0, 100);
    this.save();
    this.onLocalMutation?.();
  }

  removeOfflinePage(id: string): OfflinePageEntry | undefined {
    const target = this.data.offlinePages.find((p) => p.id === id);
    this.data.offlinePages = this.data.offlinePages.filter((p) => p.id !== id);
    this.addTombstone('offlinePage', id);
    this.save();
    this.onLocalMutation?.();
    return target;
  }

  getPinnedTabs(): Array<{ url: string; title: string; groupId: string; containerId: string }> {
    return this.data.pinnedTabs ?? [];
  }

  setPinnedTabs(items: Array<{ url: string; title: string; groupId: string; containerId: string }>): void {
    this.data.pinnedTabs = items;
    this.save();
  }

  getSavedSessionTabs(): SavedSessionTab[] {
    return this.data.savedSessionTabs ?? [];
  }

  setSavedSessionTabs(items: SavedSessionTab[]): void {
    this.data.savedSessionTabs = items;
    this.save();
  }

  setSitePermission(origin: string, patch: Partial<SitePermissionEntry>): void {
    const existing = this.data.sitePermissions[origin] ?? {};
    this.data.sitePermissions[origin] = { ...existing, ...patch };
    this.save();
  }

  savePassword(id: string, origin: string, username: string, plainPassword: string): void {
    const cipherBuf = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(plainPassword)
      : Buffer.from(plainPassword, 'utf-8');
    const entry: SavedPasswordEntry = {
      id,
      origin: origin.trim(),
      username: username.trim(),
      passwordCipherBase64: cipherBuf.toString('base64'),
      updatedAt: Date.now()
    };
    this.data.passwords.unshift(entry);
    this.save();
  }

  deletePassword(id: string): void {
    this.data.passwords = this.data.passwords.filter((p) => p.id !== id);
    this.save();
  }

  getPasswordViews(includeSecrets = false): SavedPasswordView[] {
    return this.data.passwords.map((p) => {
      let password: string | undefined;
      if (includeSecrets) {
        try {
          const buf = Buffer.from(p.passwordCipherBase64, 'base64');
          password = safeStorage.isEncryptionAvailable()
            ? safeStorage.decryptString(buf)
            : buf.toString('utf-8');
        } catch {
          password = undefined;
        }
      }
      return {
        id: p.id,
        origin: p.origin,
        username: p.username,
        password,
        updatedAt: p.updatedAt
      };
    });
  }

  revealPassword(id: string): string | null {
    const found = this.data.passwords.find((p) => p.id === id);
    if (!found) return null;
    try {
      const buf = Buffer.from(found.passwordCipherBase64, 'base64');
      return safeStorage.isEncryptionAvailable()
        ? safeStorage.decryptString(buf)
        : buf.toString('utf-8');
    } catch {
      return null;
    }
  }

  scanPasswordLeaks(): PasswordScanIssue[] {
    const commonPasswords = new Set([
      '123456',
      '12345678',
      '123456789',
      'password',
      'qwerty',
      'abc123',
      'admin',
      'letmein',
      'welcome',
      'iloveyou'
    ]);
    const views = this.getPasswordViews(true);
    const freq = new Map<string, number>();
    for (const v of views) {
      if (v.password) freq.set(v.password, (freq.get(v.password) ?? 0) + 1);
    }

    const issues: PasswordScanIssue[] = [];
    for (const v of views) {
      const pw = v.password ?? '';
      if (commonPasswords.has(pw.toLowerCase())) {
        issues.push({
          id: v.id,
          origin: v.origin,
          username: v.username,
          issue: 'common',
          detail: 'Found in common leaked password lists — change immediately.'
        });
      } else if (pw.length < 10) {
        issues.push({
          id: v.id,
          origin: v.origin,
          username: v.username,
          issue: 'weak',
          detail: `Short password (${pw.length} chars) — recommend 12+ characters.`
        });
      } else if ((freq.get(pw) ?? 0) > 1) {
        issues.push({
          id: v.id,
          origin: v.origin,
          username: v.username,
          issue: 'reused',
          detail: 'Password is reused across multiple websites.'
        });
      }
    }
    return issues;
  }

  addPaymentMethod(item: PaymentMethodEntry): void {
    this.data.paymentMethods.unshift(item);
    this.save();
  }

  deletePaymentMethod(id: string): void {
    this.data.paymentMethods = this.data.paymentMethods.filter((p) => p.id !== id);
    this.save();
  }

  addAddress(item: AddressEntry): void {
    this.data.addresses.unshift(item);
    this.save();
  }

  deleteAddress(id: string): void {
    this.data.addresses = this.data.addresses.filter((a) => a.id !== id);
    this.save();
  }

  clearData(req: ClearDataRequest): void {
    const now = Date.now();
    const cutoffMap: Record<ClearDataRequest['timeRange'], number> = {
      hour: now - 3600_000,
      day: now - 86400_000,
      week: now - 7 * 86400_000,
      month: now - 30 * 86400_000,
      all: 0
    };
    const cutoff = cutoffMap[req.timeRange];

    if (req.browsingHistory) {
      this.data.history =
        cutoff === 0 ? [] : this.data.history.filter((h) => h.visitedAt < cutoff);
    }
    if (req.autofillData) {
      this.data.addresses = [];
      this.data.paymentMethods = [];
    }
    if (req.sitePermissions) {
      this.data.sitePermissions = {};
    }
    this.save();
  }

  removeSitePermission(origin: string): void {
    delete this.data.sitePermissions[origin];
    this.save();
  }

  hasGhostPin(): boolean {
    return Boolean(this.data.ghostPinHash);
  }

  setGhostPin(pin: string): void {
    const clean = pin.trim();
    if (!clean) {
      this.data.ghostPinHash = undefined;
    } else {
      const cryptoMod = require('crypto') as typeof import('crypto');
      this.data.ghostPinHash = cryptoMod.createHash('sha256').update(clean).digest('hex');
    }
    this.save();
  }

  verifyGhostPin(pin: string): boolean {
    if (!this.data.ghostPinHash) return pin.trim() === '1234';
    const cryptoMod = require('crypto') as typeof import('crypto');
    const candidate = cryptoMod.createHash('sha256').update(pin.trim()).digest('hex');
    return candidate === this.data.ghostPinHash;
  }

  recordSearchQuery(query: string): void {
    const clean = query.trim();
    if (!clean || clean.length < 2) return;
    const existing = this.data.frequentSearches.find(
      (s) => s.query.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      existing.count += 1;
      existing.lastUsedAt = Date.now();
    } else {
      this.data.frequentSearches.unshift({ query: clean, count: 1, lastUsedAt: Date.now() });
    }
    this.data.frequentSearches.sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt);
    if (this.data.frequentSearches.length > 30) {
      this.data.frequentSearches = this.data.frequentSearches.slice(0, 30);
    }
    this.save();
  }

  addBookmark(item: BookmarkItem): BookmarkItem[] {
    const exists = this.data.bookmarks.some((b) => b.url === item.url);
    if (!exists) {
      this.data.bookmarks.unshift({ ...item, updatedAt: item.updatedAt ?? Date.now() });
      this.save();
      this.onLocalMutation?.();
    }
    return this.data.bookmarks;
  }

  updateBookmark(id: string, title: string, url: string): BookmarkItem[] {
    this.data.bookmarks = this.data.bookmarks.map((b) =>
      b.id === id
        ? { ...b, title: title.trim() || b.title, url: url.trim() || b.url, updatedAt: Date.now() }
        : b
    );
    this.save();
    this.onLocalMutation?.();
    return this.data.bookmarks;
  }

  removeBookmark(id: string): BookmarkItem[] {
    this.data.bookmarks = this.data.bookmarks.filter((b) => b.id !== id);
    this.addTombstone('bookmark', id);
    this.save();
    this.onLocalMutation?.();
    return this.data.bookmarks;
  }

  applyRemoteSyncMerge(merged: {
    bookmarks: BookmarkItem[];
    researchFolders: ResearchFolder[];
    offlinePages: OfflinePageEntry[];
    deletedRecords: SyncTombstone[];
    settings?: Partial<BrowserSettings>;
    settingsUpdatedAt?: number;
  }): void {
    this.data.bookmarks = merged.bookmarks;
    this.researchFolders = merged.researchFolders;
    this.data.offlinePages = merged.offlinePages;
    this.data.deletedRecords = merged.deletedRecords;
    if (
      merged.settings &&
      merged.settingsUpdatedAt &&
      merged.settingsUpdatedAt > (this.data.settingsUpdatedAt ?? 0)
    ) {
      this.data.settings = { ...this.data.settings, ...merged.settings };
      this.data.settingsUpdatedAt = merged.settingsUpdatedAt;
    }
    this.saveVault();
    this.save();
  }

  private getTodayDateStr(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private ensureFamilySafety() {
    if (!this.data.familySafety) {
      this.data.familySafety = {
        enabled: false,
        activeRole: 'parent',
        activeChildId: null,
        parentBiometricEnabled: false,
        children: [],
        accessRequests: []
      };
    }
    return this.data.familySafety;
  }

  getFamilySafetyView(): FamilySafetyView {
    const fsData = this.ensureFamilySafety();
    return {
      enabled: fsData.enabled,
      activeRole: fsData.activeRole,
      activeChildId: fsData.activeChildId,
      hasParentPin: Boolean(fsData.parentPinHash),
      parentBiometricEnabled: Boolean(fsData.parentBiometricEnabled),
      children: fsData.children,
      accessRequests: fsData.accessRequests
    };
  }

  setFamilyEnabled(enabled: boolean): void {
    const fsData = this.ensureFamilySafety();
    fsData.enabled = enabled;
    this.save();
  }

  setFamilyParentPin(pin: string): void {
    const fsData = this.ensureFamilySafety();
    const clean = pin.trim();
    if (!clean) {
      fsData.parentPinHash = undefined;
    } else {
      const cryptoMod = require('crypto') as typeof import('crypto');
      fsData.parentPinHash = cryptoMod.createHash('sha256').update(`FAMILY_PIN:${clean}`).digest('hex');
    }
    this.save();
  }

  verifyFamilyParentPin(pin: string): boolean {
    const fsData = this.ensureFamilySafety();
    if (!fsData.parentPinHash) return true;
    const cryptoMod = require('crypto') as typeof import('crypto');
    const candidate = cryptoMod.createHash('sha256').update(`FAMILY_PIN:${pin.trim()}`).digest('hex');
    return candidate === fsData.parentPinHash;
  }

  setFamilyBiometric(enabled: boolean): void {
    const fsData = this.ensureFamilySafety();
    fsData.parentBiometricEnabled = enabled;
    this.save();
  }

  setFamilyActiveRole(role: FamilyRole, childId?: string | null): void {
    const fsData = this.ensureFamilySafety();
    fsData.activeRole = role;
    if (role === 'child') {
      fsData.activeChildId = childId || fsData.children[0]?.id || null;
    } else {
      fsData.activeChildId = null;
    }
    this.save();
  }

  addFamilyChild(name: string): FamilyChildProfile {
    const fsData = this.ensureFamilySafety();
    const child: FamilyChildProfile = {
      id: `child-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || `Child ${fsData.children.length + 1}`,
      restrictAdultContent: true,
      blockedDomains: [],
      allowedDomains: [],
      screenTimeLimitMinutes: 60,
      screenTimeUsedMinutes: 0,
      lastResetDate: this.getTodayDateStr(),
      customLockMessage: 'Screen time is over for today. Please check with your parents.',
      history: []
    };
    fsData.children.push(child);
    if (!fsData.activeChildId) fsData.activeChildId = child.id;
    this.save();
    return child;
  }

  updateFamilyChild(childId: string, patch: Partial<FamilyChildProfile>): void {
    const fsData = this.ensureFamilySafety();
    fsData.children = fsData.children.map((c) => (c.id === childId ? { ...c, ...patch } : c));
    this.save();
  }

  removeFamilyChild(childId: string): void {
    const fsData = this.ensureFamilySafety();
    fsData.children = fsData.children.filter((c) => c.id !== childId);
    if (fsData.activeChildId === childId) {
      fsData.activeChildId = fsData.children[0]?.id ?? null;
      if (!fsData.activeChildId) fsData.activeRole = 'parent';
    }
    this.save();
  }

  recordChildHistory(url: string, title: string): void {
    const fsData = this.ensureFamilySafety();
    if (!fsData.enabled || fsData.activeRole !== 'child' || !fsData.activeChildId) return;
    if (!url.startsWith('http')) return;
    const child = fsData.children.find((c) => c.id === fsData.activeChildId);
    if (!child) return;
    const latest = child.history[0];
    if (latest && latest.url === url && Date.now() - latest.visitedAt < 10_000) return;
    child.history.unshift({ url, title: title || url, visitedAt: Date.now() });
    if (child.history.length > 200) child.history = child.history.slice(0, 200);
    this.scheduleSave();
  }

  tickChildScreenTime(): boolean {
    const fsData = this.ensureFamilySafety();
    if (!fsData.enabled || fsData.activeRole !== 'child' || !fsData.activeChildId) return false;
    const child = fsData.children.find((c) => c.id === fsData.activeChildId);
    if (!child || child.screenTimeLimitMinutes <= 0) return false;
    const today = this.getTodayDateStr();
    if (child.lastResetDate !== today) {
      child.lastResetDate = today;
      child.screenTimeUsedMinutes = 0;
    }
    child.screenTimeUsedMinutes += 1;
    this.save();
    return child.screenTimeUsedMinutes >= child.screenTimeLimitMinutes;
  }

  getScreenTimeLockState(): { childId: string; childName: string; message: string } | null {
    const fsData = this.ensureFamilySafety();
    if (!fsData.enabled || fsData.activeRole !== 'child' || !fsData.activeChildId) return null;
    const child = fsData.children.find((c) => c.id === fsData.activeChildId);
    if (!child || child.screenTimeLimitMinutes <= 0) return null;
    const today = this.getTodayDateStr();
    if (child.lastResetDate !== today) return null;
    if (child.screenTimeUsedMinutes >= child.screenTimeLimitMinutes) {
      return {
        childId: child.id,
        childName: child.name,
        message: child.customLockMessage || 'Screen time is over for today. Please ask your parent.'
      };
    }
    return null;
  }

  isUrlBlockedByFamilySafety(rawUrl: string): { blocked: boolean; reason: string } {
    const fsData = this.ensureFamilySafety();
    if (!fsData.enabled || fsData.activeRole !== 'child' || !fsData.activeChildId) {
      return { blocked: false, reason: '' };
    }
    if (!rawUrl.startsWith('http')) return { blocked: false, reason: '' };
    const child = fsData.children.find((c) => c.id === fsData.activeChildId);
    if (!child) return { blocked: false, reason: '' };

    const host = this.normalizeWebsiteHost(rawUrl);
    if (!host) return { blocked: false, reason: '' };

    // Explicitly approved by parent overrides filters
    if (child.allowedDomains.some((a) => host === a || host.endsWith(`.${a}`))) {
      return { blocked: false, reason: '' };
    }

    if (child.blockedDomains.some((b) => host === b || host.endsWith(`.${b}`))) {
      return { blocked: true, reason: 'Blocked by Parent' };
    }

    if (child.restrictAdultContent) {
      const adultKeywords = [
        'porn', 'xxx', 'xvideos', 'xnxx', 'pornhub', 'redtube', 'youporn',
        'onlyfans', 'brazzers', 'nude', 'nudes', 'nsfw', 'hentai', 'chaturbate',
        'camgirl', 'sex', 'erotic', 'xhamster', 'spankbang', 'stripchat'
      ];
      const lower = rawUrl.toLowerCase();
      if (adultKeywords.some((kw) => host.includes(kw) || lower.includes(kw))) {
        return { blocked: true, reason: 'Age-Restricted / Adult Content' };
      }
    }

    return { blocked: false, reason: '' };
  }

  addFamilyAccessRequest(rawUrl: string, reason: string): FamilyAccessRequest | null {
    const fsData = this.ensureFamilySafety();
    if (!fsData.activeChildId) return null;
    const child = fsData.children.find((c) => c.id === fsData.activeChildId);
    if (!child) return null;
    const host = this.normalizeWebsiteHost(rawUrl);
    const existingPending = fsData.accessRequests.find(
      (r) => r.childId === child.id && r.hostname === host && r.status === 'pending'
    );
    if (existingPending) return existingPending;

    const req: FamilyAccessRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      childId: child.id,
      childName: child.name,
      url: rawUrl,
      hostname: host,
      reason,
      requestedAt: Date.now(),
      status: 'pending'
    };
    fsData.accessRequests = [req, ...fsData.accessRequests].slice(0, 50);
    this.save();
    return req;
  }

  resolveFamilyAccessRequest(reqId: string, approve: boolean): void {
    const fsData = this.ensureFamilySafety();
    const target = fsData.accessRequests.find((r) => r.id === reqId);
    if (!target) return;
    target.status = approve ? 'approved' : 'denied';
    if (approve && target.hostname) {
      fsData.children = fsData.children.map((c) => {
        if (c.id !== target.childId) return c;
        const allowed = c.allowedDomains.includes(target.hostname)
          ? c.allowedDomains
          : [...c.allowedDomains, target.hostname];
        const blocked = c.blockedDomains.filter((b) => b !== target.hostname);
        return { ...c, allowedDomains: allowed, blockedDomains: blocked };
      });
    }
    this.save();
  }

  addReadingListItem(item: ReadingListItem): ReadingListItem[] {
    const exists = this.data.readingList.some((r) => r.url === item.url);
    if (!exists) {
      this.data.readingList.unshift(item);
      this.save();
    }
    return this.data.readingList;
  }

  toggleReadingListRead(id: string): ReadingListItem[] {
    this.data.readingList = this.data.readingList.map((r) =>
      r.id === id ? { ...r, isRead: !r.isRead } : r
    );
    this.save();
    return this.data.readingList;
  }

  removeReadingListItem(id: string): ReadingListItem[] {
    this.data.readingList = this.data.readingList.filter((r) => r.id !== id);
    this.save();
    return this.data.readingList;
  }

  recordHistory(item: HistoryItem): HistoryItem[] {
    if (!item.url || item.url.startsWith('safari://')) return this.data.history;
    const latest = this.data.history[0];
    if (latest && latest.url === item.url && item.visitedAt - latest.visitedAt < 10_000) {
      latest.title = item.title || latest.title;
      latest.visitedAt = item.visitedAt;
    } else {
      this.data.history.unshift(item);
      if (this.data.history.length > 500) this.data.history = this.data.history.slice(0, 500);
    }
    this.scheduleSave();
    return this.data.history;
  }

  clearHistory(): HistoryItem[] {
    this.data.history = [];
    this.scheduleSave();
    return this.data.history;
  }

  setGroups(groups: TabGroup[]): void {
    this.data.groups = groups.filter((g) => !g.isPrivate);
    if (this.data.groups.length === 0) this.data.groups = structuredClone(DEFAULT_GROUPS);
    this.save();
  }

  recordTrackerBlocked(domain: string): void {
    this.data.privacyStats.totalTrackersBlocked += 1;
    this.data.privacyStats.blockedDomains[domain] =
      (this.data.privacyStats.blockedDomains[domain] ?? 0) + 1;
    this.scheduleSave();
  }

  recordHttpsUpgrade(): void {
    this.data.privacyStats.httpsUpgrades += 1;
    this.scheduleSave();
  }
}
