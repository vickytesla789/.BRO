import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  Ban,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  Gauge,
  Globe,
  Home,
  Info,
  KeyRound,
  Languages,
  LayoutGrid,
  Lock,
  Palette,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import {
  AddressEntry,
  BrowserAboutInfo,
  BrowserProfile,
  BrowserSettings,
  BuiltinShortcutId,
  ClearDataRequest,
  ClearTimeRange,
  CloseBehavior,
  ExternalLinkBehavior,
  FamilySafetyMode,
  FamilySafetyView,
  PasswordScanIssue,
  PaymentMethodEntry,
  PerformanceMode,
  PrivacyStats,
  SearchEngineId,
  SessionRestoreMode,
  SitePermissionEntry,
  SystemSpecsProfile,
  TabBarStyle,
  ThemeMode,
  UpdateStatusState
} from '../../shared/types';
import { getAccessiblePalette } from '../utils/contrastEngine';
import { DotBrandIcon } from './DotBrandIcon';
import { FamilySafetySection } from './FamilySafetySection';

type SettingsSectionId =
  | 'profiles'
  | 'passwords'
  | 'privacy'
  | 'family'
  | 'appearance'
  | 'defaultBrowser'
  | 'startHome'
  | 'languages'
  | 'downloads'
  | 'accessibility'
  | 'performance'
  | 'shortcuts'
  | 'reset'
  | 'extensions'
  | 'about';

const SECTIONS: Array<{ id: SettingsSectionId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'profiles', label: 'Profiles', icon: Users },
  { id: 'passwords', label: 'Passwords and Autofill', icon: KeyRound },
  { id: 'privacy', label: 'Privacy, Search and Services', icon: ShieldCheck },
  { id: 'family', label: 'Family Safety', icon: Shield },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'defaultBrowser', label: 'Default Browser', icon: Globe },
  { id: 'startHome', label: 'Start, Home and New Tab Page', icon: Home },
  { id: 'languages', label: 'Languages', icon: Languages },
  { id: 'downloads', label: 'Downloads', icon: Download },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
  { id: 'performance', label: 'System and Performance', icon: Gauge },
  { id: 'shortcuts', label: 'Shortcut Manager', icon: LayoutGrid },
  { id: 'reset', label: 'Reset Settings', icon: RotateCcw },
  { id: 'extensions', label: 'Extensions', icon: Puzzle },
  { id: 'about', label: 'About', icon: Info }
];

interface SettingsModalProps {
  settings: BrowserSettings;
  profiles: BrowserProfile[];
  paymentMethods: PaymentMethodEntry[];
  addresses: AddressEntry[];
  privacyStats: PrivacyStats;
  sitePermissions: Record<string, SitePermissionEntry>;
  downloadsCount: number;
  familySafety?: FamilySafetyView;
  hasGeminiApiKey?: boolean;
  updateStatus?: UpdateStatusState;
  initialSection?: SettingsSectionId;
  onOpenPasswords: () => void;
  onOpenGhost: () => void;
  onOpenVaultSecurity?: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  profiles,
  paymentMethods,
  addresses,
  privacyStats,
  sitePermissions,
  downloadsCount,
  familySafety,
  hasGeminiApiKey = false,
  updateStatus,
  initialSection = 'appearance',
  onOpenPasswords,
  onOpenGhost,
  onOpenVaultSecurity,
  onClose
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection);
  const [newProfileName, setNewProfileName] = useState('');
  const [resetDone, setResetDone] = useState(false);
  const [signInName, setSignInName] = useState('');
  const [signInEmail, setSignInEmail] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [signInPopupOpen, setSignInPopupOpen] = useState(false);

  const [passwordTab, setPasswordTab] = useState<'manager' | 'payments' | 'addresses' | 'autofill'>('manager');
  const [scanResults, setScanResults] = useState<PasswordScanIssue[] | null>(null);
  const [cardLabel, setCardLabel] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [addrName, setAddrName] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrPostal, setAddrPostal] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [exceptionInput, setExceptionInput] = useState('');
  const [clearDone, setClearDone] = useState(false);
  const [decoyUrlDraft, setDecoyUrlDraft] = useState(settings.decoyUrl || 'https://en.wikipedia.org/wiki/Main_Page');
  const [showAddLanguages, setShowAddLanguages] = useState(false);
  const [pendingDownloadLang, setPendingDownloadLang] = useState<{ code: string; name: string; size: string } | null>(null);
  const [aboutInfo, setAboutInfo] = useState<BrowserAboutInfo | null>(null);
  const [manualCheckBusy, setManualCheckBusy] = useState(false);
  const [chromiumCheckStatus, setChromiumCheckStatus] = useState<string>('');
  const [chromiumCheckBusy, setChromiumCheckBusy] = useState(false);
  const [chromiumUpdateAvailable, setChromiumUpdateAvailable] = useState(false);
  const [chromiumLatestLabel, setChromiumLatestLabel] = useState('');
  const [chromiumUpdating, setChromiumUpdating] = useState(false);
  const [lockPinDraft, setLockPinDraft] = useState('');
  const [showLockPinDraft, setShowLockPinDraft] = useState(false);
  const [oldPinDraft, setOldPinDraft] = useState('');
  const [showOldPinDraft, setShowOldPinDraft] = useState(false);
  const [forgotPinMode, setForgotPinMode] = useState(false);
  const [recoveryAnswerDraft, setRecoveryAnswerDraft] = useState('');
  const [showRecoveryAnswer, setShowRecoveryAnswer] = useState(false);
  const [securityQuestionChoice, setSecurityQuestionChoice] = useState("What was your first pet's name?");
  const [customSecurityQuestion, setCustomSecurityQuestion] = useState('');
  const [securityAnswerDraft, setSecurityAnswerDraft] = useState('');
  const [showSecurityAnswerDraft, setShowSecurityAnswerDraft] = useState(false);
  const [securityQuestionStatus, setSecurityQuestionStatus] = useState('');
  const [lockStatusMsg, setLockStatusMsg] = useState('');
  const [profileMgmtUnlockedForId, setProfileMgmtUnlockedForId] = useState<string | null>(null);
  const [deleteProfileTargetId, setDeleteProfileTargetId] = useState<string>('');
  const [deleteProfileConfirmOpen, setDeleteProfileConfirmOpen] = useState(false);
  const [deleteProfilePin, setDeleteProfilePin] = useState('');
  const [deleteProfileError, setDeleteProfileError] = useState('');
  const [profileMgmtAuthPin, setProfileMgmtAuthPin] = useState('');
  const [showProfileMgmtAuthPin, setShowProfileMgmtAuthPin] = useState(false);
  const [profileMgmtAuthError, setProfileMgmtAuthError] = useState('');
  const [pendingSwitchProfileId, setPendingSwitchProfileId] = useState<string | null>(null);
  const [switchAuthPin, setSwitchAuthPin] = useState('');
  const [showSwitchAuthPin, setShowSwitchAuthPin] = useState(false);
  const [switchAuthError, setSwitchAuthError] = useState('');
  const [blockSiteDraft, setBlockSiteDraft] = useState('');
  const [geminiKeyDraft, setGeminiKeyDraft] = useState('');
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState('');
  const [vaultStatus, setVaultStatus] = useState<{
    version: string;
    initialized: boolean;
    locked: boolean;
    hasPin: boolean;
    autoLockMinutes: number;
    knightLayerEnabled: boolean;
  } | null>(null);
  const [sysSpecs, setSysSpecs] = useState<SystemSpecsProfile | null>(null);

  useEffect(() => {
    window.safariAPI.getAboutInfo().then(setAboutInfo).catch(() => {});
    window.safariAPI.getSystemSpecs().then(setSysSpecs).catch(() => {});
    window.retinaxVault?.getStatus().then(setVaultStatus).catch(() => {});
  }, []);
  const [clearReq, setClearReq] = useState<ClearDataRequest>({
    timeRange: 'all',
    browsingHistory: true,
    downloadHistory: true,
    cookiesAndCache: true,
    autofillData: false,
    sitePermissions: false,
    mediaFoundationData: false
  });

  const activeProfile = profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0];

  const update = (patch: Partial<BrowserSettings>) => {
    window.safariAPI.updateSettings(patch);
  };

  const handleResetDefaults = () => {
    update({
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
      customWallpaperDataUrl: undefined,
      glassIntensity: 70,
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
      pageColorMode: 'system',
      customPageBg: '#121826',
      fontFamily: 'Roboto',
      fontSize: 13,
      preferredLanguage: 'en',
      offlineTranslationEnabled: false,
      downloadedLanguages: [],
      defaultDownloadPath: '',
      askDownloadLocation: false,
      highVisibilityFocusOutline: false,
      defaultPageZoom: 1,
      showMiniSelectionMenu: true,
      startupBoost: true,
      continueBackgroundRunning: false,
      graphicsAcceleration: true,
      enhanceVideos: false,
      autoCheckUpdates: true,
      searchSuggestionsEnabled: true
    });
    setResetDone(true);
    setTimeout(() => setResetDone(false), 2500);
  };

  const activeTheme =
    settings.theme === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : settings.theme;
  const palette = getAccessiblePalette(activeTheme, settings.textColor);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 820, maxWidth: '94vw', height: '78vh', padding: 0, display: 'flex', overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Navigation Sidebar */}
        <div
          style={{
            width: 260,
            flexShrink: 0,
            background: 'var(--bg-glass-tile)',
            borderRight: '1px solid var(--border-subtle)',
            padding: '14px 10px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 3
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 700, padding: '4px 10px 10px' }}>
            .BROWSER Settings
          </div>
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 9,
                  fontSize: 12.5,
                  fontWeight: isActive ? 600 : 500,
                  textAlign: 'left',
                  background: isActive ? 'var(--accent-soft)' : 'transparent',
                  color: isActive ? 'var(--accent)' : 'var(--text-primary)'
                }}
              >
                <Icon size={15} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {sec.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Content Area */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 20px',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>
              {SECTIONS.find((s) => s.id === activeSection)?.label}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
            {activeSection === 'profiles' && (() => {
              const needsMgmtAuth = Boolean(activeProfile?.lockEnabled && profileMgmtUnlockedForId !== activeProfile?.id);
              const activeBlocked = Boolean(activeProfile?.lockoutUntil && activeProfile.lockoutUntil > Date.now());
              if (needsMgmtAuth && activeProfile) {
                return (
                  <div className="glass-card" style={{ padding: 18 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <Lock size={16} color="var(--accent)" />
                      <div style={{ fontSize: 14, fontWeight: 700 }}>
                        Authenticate to Manage Profiles ({activeProfile.name})
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.5 }}>
                      Profile management requires authentication to switch accounts, edit security settings, or change lock options.
                    </div>
                    {activeBlocked ? (
                      <div style={{ fontSize: 12.5, color: '#ff453a', fontWeight: 600 }}>
                        This profile is universally blocked due to failed PIN attempts. Please wait until the block expires.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type={showProfileMgmtAuthPin ? 'text' : 'password'}
                            placeholder="Enter current PIN..."
                            value={profileMgmtAuthPin}
                            onChange={(e) => {
                              setProfileMgmtAuthPin(e.target.value);
                              setProfileMgmtAuthError('');
                            }}
                            style={{
                              width: '100%',
                              padding: '8px 34px 8px 10px',
                              borderRadius: 8,
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-url-bar)',
                              fontSize: 13
                            }}
                          />
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setShowProfileMgmtAuthPin((v) => !v)}
                            title={showProfileMgmtAuthPin ? 'Hide PIN' : 'Show PIN'}
                            style={{ position: 'absolute', right: 4 }}
                          >
                            {showProfileMgmtAuthPin ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                        {profileMgmtAuthError && (
                          <div style={{ fontSize: 12, color: 'var(--danger)' }}>{profileMgmtAuthError}</div>
                        )}
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="pill-btn primary"
                            onClick={async () => {
                              if (!profileMgmtAuthPin.trim()) {
                                setProfileMgmtAuthError('Please enter your PIN.');
                                return;
                              }
                              const res = await window.safariAPI.verifyProfileLock(activeProfile.id, profileMgmtAuthPin, false);
                              if (res.ok) {
                                setProfileMgmtUnlockedForId(activeProfile.id);
                                setProfileMgmtAuthPin('');
                                setProfileMgmtAuthError('');
                              } else {
                                setProfileMgmtAuthError(res.message || 'Incorrect PIN.');
                                setProfileMgmtAuthPin('');
                              }
                            }}
                          >
                            Verify &amp; Continue
                          </button>
                          <button
                            type="button"
                            className="pill-btn"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                            onClick={async () => {
                              const res = await window.safariAPI.verifyProfileLock(activeProfile.id, '', true);
                              if (res.ok) {
                                setProfileMgmtUnlockedForId(activeProfile.id);
                                setProfileMgmtAuthPin('');
                                setProfileMgmtAuthError('');
                              } else {
                                setProfileMgmtAuthError(res.message || 'Biometric verification unavailable.');
                              }
                            }}
                          >
                            <Fingerprint size={14} /> Biometric
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }
              return (
              <>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Active Profile</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                    Each profile keeps its own isolated cookies, site logins, and session storage.
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                    {profiles.map((p) => {
                      const isBlocked = Boolean(p.lockoutUntil && p.lockoutUntil > Date.now());
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={isBlocked}
                          className={`pill-btn ${settings.activeProfileId === p.id ? 'primary' : ''}`}
                          style={{
                            opacity: isBlocked ? 0.5 : 1,
                            cursor: isBlocked ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5
                          }}
                          onClick={async () => {
                            if (isBlocked) return;
                            if (p.id === settings.activeProfileId) return;
                            if (p.lockEnabled) {
                              setPendingSwitchProfileId(p.id);
                              setSwitchAuthPin('');
                              setSwitchAuthError('');
                            } else {
                              await window.safariAPI.switchProfile(p.id);
                              setPendingSwitchProfileId(null);
                              setProfileMgmtUnlockedForId(null);
                            }
                          }}
                        >
                          {p.name}
                          {isBlocked && <span style={{ fontSize: 10, color: '#ff453a' }}>(Blocked)</span>}
                          {!isBlocked && p.lockEnabled && <Lock size={11} />}
                        </button>
                      );
                    })}
                  </div>
                  {pendingSwitchProfileId && (() => {
                    const target = profiles.find((p) => p.id === pendingSwitchProfileId);
                    if (!target) return null;
                    return (
                      <div className="glass-card" style={{ padding: 12, marginBottom: 10 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                          Authenticate to switch to {target.name}
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <div style={{ position: 'relative', flex: 1, minWidth: 160, display: 'flex', alignItems: 'center' }}>
                            <input
                              type={showSwitchAuthPin ? 'text' : 'password'}
                              placeholder={`Enter ${target.name} PIN...`}
                              value={switchAuthPin}
                              onChange={(e) => {
                                setSwitchAuthPin(e.target.value);
                                setSwitchAuthError('');
                              }}
                              style={{
                                width: '100%',
                                padding: '7px 34px 7px 10px',
                                borderRadius: 8,
                                border: '1px solid var(--border-subtle)',
                                background: 'var(--bg-url-bar)',
                                fontSize: 12.5
                              }}
                            />
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setShowSwitchAuthPin((v) => !v)}
                              title={showSwitchAuthPin ? 'Hide PIN' : 'Show PIN'}
                              style={{ position: 'absolute', right: 4 }}
                            >
                              {showSwitchAuthPin ? <EyeOff size={14} /> : <Eye size={14} />}
                            </button>
                          </div>
                          <button
                            type="button"
                            className="pill-btn primary"
                            onClick={async () => {
                              if (!switchAuthPin.trim()) {
                                setSwitchAuthError('Please enter PIN.');
                                return;
                              }
                              const res = await window.safariAPI.verifyProfileLock(target.id, switchAuthPin, false);
                              if (res.ok) {
                                await window.safariAPI.switchProfile(target.id);
                                setPendingSwitchProfileId(null);
                                setSwitchAuthPin('');
                                setSwitchAuthError('');
                                setProfileMgmtUnlockedForId(target.id);
                              } else {
                                setSwitchAuthError(res.message || 'Incorrect PIN.');
                                setSwitchAuthPin('');
                              }
                            }}
                          >
                            Switch
                          </button>
                          <button
                            type="button"
                            className="pill-btn"
                            onClick={() => setPendingSwitchProfileId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                        {switchAuthError && (
                          <div style={{ fontSize: 11.5, color: 'var(--danger)', marginTop: 6 }}>{switchAuthError}</div>
                        )}
                      </div>
                    );
                  })()}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      placeholder="New profile name (e.g. School)..."
                      value={newProfileName}
                      onChange={(e) => setNewProfileName(e.target.value)}
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-url-bar)',
                        fontSize: 12.5
                      }}
                    />
                    <button
                      type="button"
                      className="pill-btn primary"
                      onClick={() => {
                        if (!newProfileName.trim()) return;
                        window.safariAPI.createProfile(newProfileName.trim(), 'teal');
                        setNewProfileName('');
                      }}
                    >
                      + Add Profile
                    </button>
                  </div>
                </div>

                {/* Browser Lock (PIN / Biometric) - User Specific */}
                {activeProfile && (
                  <div className="glass-card" style={{ padding: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Lock size={15} color="var(--accent)" />
                        <div style={{ fontSize: 13, fontWeight: 600 }}>
                          Browser Lock ({activeProfile.name})
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: activeProfile.lockEnabled ? 'rgba(48, 209, 88, 0.16)' : 'rgba(142, 142, 147, 0.16)',
                          color: activeProfile.lockEnabled ? '#30d158' : 'var(--text-secondary)'
                        }}
                      >
                        {activeProfile.lockEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.45 }}>
                      Require PIN or Biometric verification to open the browser or switch into <strong>{activeProfile.name}</strong>.
                    </div>

                    {activeProfile.lockEnabled ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {!forgotPinMode ? (
                          <>
                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                              <input
                                type={showOldPinDraft ? 'text' : 'password'}
                                placeholder="Enter current (old) PIN..."
                                value={oldPinDraft}
                                onChange={(e) => {
                                  setOldPinDraft(e.target.value);
                                  setLockStatusMsg('');
                                }}
                                style={{
                                  width: '100%',
                                  padding: '7px 34px 7px 10px',
                                  borderRadius: 8,
                                  border: '1px solid var(--border-subtle)',
                                  background: 'var(--bg-url-bar)',
                                  fontSize: 12.5
                                }}
                              />
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => setShowOldPinDraft((v) => !v)}
                                title={showOldPinDraft ? 'Hide password' : 'Show password'}
                                style={{ position: 'absolute', right: 4 }}
                              >
                                {showOldPinDraft ? <EyeOff size={14} /> : <Eye size={14} />}
                              </button>
                            </div>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                              <div style={{ position: 'relative', flex: 1, minWidth: 160, display: 'flex', alignItems: 'center' }}>
                                <input
                                  type={showLockPinDraft ? 'text' : 'password'}
                                  placeholder="Enter new PIN..."
                                  value={lockPinDraft}
                                  onChange={(e) => {
                                    setLockPinDraft(e.target.value);
                                    setLockStatusMsg('');
                                  }}
                                  style={{
                                    width: '100%',
                                    padding: '7px 34px 7px 10px',
                                    borderRadius: 8,
                                    border: '1px solid var(--border-subtle)',
                                    background: 'var(--bg-url-bar)',
                                    fontSize: 12.5
                                  }}
                                />
                                <button
                                  type="button"
                                  className="icon-btn"
                                  onClick={() => setShowLockPinDraft((v) => !v)}
                                  title={showLockPinDraft ? 'Hide password' : 'Show password'}
                                  style={{ position: 'absolute', right: 4 }}
                                >
                                  {showLockPinDraft ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                              </div>
                              <button
                                type="button"
                                className="pill-btn primary"
                                onClick={async () => {
                                  if (!oldPinDraft.trim()) {
                                    setLockStatusMsg('Please enter your old PIN first.');
                                    return;
                                  }
                                  if (!lockPinDraft.trim()) {
                                    setLockStatusMsg('Enter a new PIN to update.');
                                    return;
                                  }
                                  const res = await window.safariAPI.updateProfilePin(
                                    activeProfile.id,
                                    oldPinDraft.trim(),
                                    lockPinDraft.trim()
                                  );
                                  if (res.ok) {
                                    setOldPinDraft('');
                                    setLockPinDraft('');
                                    setLockStatusMsg(res.message || 'PIN updated.');
                                  } else {
                                    setLockStatusMsg(res.message || 'Old PIN is incorrect.');
                                    if (activeProfile.securityQuestion) {
                                      setForgotPinMode(true);
                                    }
                                  }
                                }}
                              >
                                Update PIN
                              </button>
                              <button
                                type="button"
                                className="pill-btn"
                                onClick={async () => {
                                  if (!oldPinDraft.trim()) {
                                    setLockStatusMsg('Enter your current (old) PIN to turn off Browser Lock.');
                                    return;
                                  }
                                  const res = await window.safariAPI.setProfileLock(activeProfile.id, false, oldPinDraft.trim());
                                  if (res.ok) {
                                    setOldPinDraft('');
                                    setLockPinDraft('');
                                    setLockStatusMsg('Browser Lock turned OFF for this user.');
                                  } else {
                                    setLockStatusMsg(res.message || 'Incorrect PIN.');
                                  }
                                }}
                              >
                                Turn Off Lock
                              </button>
                            </div>
                            <div>
                              <button
                                type="button"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  color: 'var(--accent)',
                                  fontSize: 12,
                                  cursor: 'pointer',
                                  textDecoration: 'underline'
                                }}
                                onClick={() => {
                                  setForgotPinMode(true);
                                  setLockStatusMsg('');
                                }}
                              >
                                Forgot PIN? Verify with Security Question
                              </button>
                            </div>
                          </>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {activeProfile.securityQuestion ? (
                              <>
                                <div style={{ fontSize: 12, fontWeight: 600 }}>
                                  Security Question: {activeProfile.securityQuestion}
                                </div>
                                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                  <input
                                    type={showRecoveryAnswer ? 'text' : 'password'}
                                    placeholder="Enter security answer..."
                                    value={recoveryAnswerDraft}
                                    onChange={(e) => {
                                      setRecoveryAnswerDraft(e.target.value);
                                      setLockStatusMsg('');
                                    }}
                                    style={{
                                      width: '100%',
                                      padding: '7px 34px 7px 10px',
                                      borderRadius: 8,
                                      border: '1px solid var(--border-subtle)',
                                      background: 'var(--bg-url-bar)',
                                      fontSize: 12.5
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    onClick={() => setShowRecoveryAnswer((v) => !v)}
                                    title={showRecoveryAnswer ? 'Hide answer' : 'Show answer'}
                                    style={{ position: 'absolute', right: 4 }}
                                  >
                                    {showRecoveryAnswer ? <EyeOff size={14} /> : <Eye size={14} />}
                                  </button>
                                </div>
                                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                  <div style={{ position: 'relative', flex: 1, minWidth: 160, display: 'flex', alignItems: 'center' }}>
                                    <input
                                      type={showLockPinDraft ? 'text' : 'password'}
                                      placeholder="Enter new PIN..."
                                      value={lockPinDraft}
                                      onChange={(e) => {
                                        setLockPinDraft(e.target.value);
                                        setLockStatusMsg('');
                                      }}
                                      style={{
                                        width: '100%',
                                        padding: '7px 34px 7px 10px',
                                        borderRadius: 8,
                                        border: '1px solid var(--border-subtle)',
                                        background: 'var(--bg-url-bar)',
                                        fontSize: 12.5
                                      }}
                                    />
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      onClick={() => setShowLockPinDraft((v) => !v)}
                                      title={showLockPinDraft ? 'Hide password' : 'Show password'}
                                      style={{ position: 'absolute', right: 4 }}
                                    >
                                      {showLockPinDraft ? <EyeOff size={14} /> : <Eye size={14} />}
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    className="pill-btn primary"
                                    onClick={async () => {
                                      if (!recoveryAnswerDraft.trim() || !lockPinDraft.trim()) {
                                        setLockStatusMsg('Enter your security answer and a new PIN.');
                                        return;
                                      }
                                      const res = await window.safariAPI.resetProfilePinWithSecurityAnswer(
                                        activeProfile.id,
                                        recoveryAnswerDraft.trim(),
                                        lockPinDraft.trim()
                                      );
                                      if (res.ok) {
                                        setRecoveryAnswerDraft('');
                                        setLockPinDraft('');
                                        setForgotPinMode(false);
                                        setLockStatusMsg(res.message || 'PIN reset successfully.');
                                      } else {
                                        setLockStatusMsg(res.message || 'Incorrect security answer.');
                                      }
                                    }}
                                  >
                                    Verify & Reset PIN
                                  </button>
                                  <button
                                    type="button"
                                    className="pill-btn"
                                    onClick={() => {
                                      setForgotPinMode(false);
                                      setLockStatusMsg('');
                                    }}
                                  >
                                    Back
                                  </button>
                                </div>
                              </>
                            ) : (
                              <div style={{ fontSize: 12, color: 'var(--danger)' }}>
                                No security question is configured for {activeProfile.name}. Set one below first.
                                <button
                                  type="button"
                                  className="pill-btn"
                                  style={{ marginLeft: 8 }}
                                  onClick={() => setForgotPinMode(false)}
                                >
                                  Back
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <div style={{ position: 'relative', flex: 1, minWidth: 160, display: 'flex', alignItems: 'center' }}>
                          <input
                            type={showLockPinDraft ? 'text' : 'password'}
                            placeholder="Set PIN or password..."
                            value={lockPinDraft}
                            onChange={(e) => {
                              setLockPinDraft(e.target.value);
                              setLockStatusMsg('');
                            }}
                            style={{
                              width: '100%',
                              padding: '7px 34px 7px 10px',
                              borderRadius: 8,
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-url-bar)',
                              fontSize: 12.5
                            }}
                          />
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setShowLockPinDraft((v) => !v)}
                            title={showLockPinDraft ? 'Hide password' : 'Show password'}
                            style={{ position: 'absolute', right: 4 }}
                          >
                            {showLockPinDraft ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                        <button
                          type="button"
                          className="pill-btn primary"
                          onClick={async () => {
                            if (!lockPinDraft.trim()) {
                              setLockStatusMsg('Please enter a PIN or password first.');
                              return;
                            }
                            await window.safariAPI.setProfileLock(activeProfile.id, true, lockPinDraft.trim());
                            setLockPinDraft('');
                            setLockStatusMsg('Browser Lock turned ON for this user.');
                          }}
                        >
                          Turn On Lock
                        </button>
                      </div>
                    )}
                    {lockStatusMsg && (
                      <div style={{ fontSize: 11.5, color: 'var(--accent)', marginTop: 6 }}>{lockStatusMsg}</div>
                    )}
                  </div>
                )}

                {/* Profile Security Questions */}
                {activeProfile && (
                  <div className="glass-card" style={{ padding: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        Security Question ({activeProfile.name})
                      </div>
                      {activeProfile.securityQuestion && (
                        <span style={{ fontSize: 11, color: '#30d158', fontWeight: 600 }}>Configured</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                      Used to recover or reset your PIN if you forget it.
                    </div>
                    {activeProfile.securityQuestion && (
                      <div style={{ fontSize: 12, marginBottom: 8, color: 'var(--text-primary)' }}>
                        Current question: <strong>{activeProfile.securityQuestion}</strong>
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <select
                        value={securityQuestionChoice}
                        onChange={(e) => {
                          setSecurityQuestionChoice(e.target.value);
                          setSecurityQuestionStatus('');
                        }}
                        style={{
                          padding: '7px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-url-bar)',
                          fontSize: 12.5
                        }}
                      >
                        <option value="What was your first pet's name?">What was your first pet&apos;s name?</option>
                        <option value="What city were you born in?">What city were you born in?</option>
                        <option value="What was the name of your first school?">What was the name of your first school?</option>
                        <option value="What is your mother's maiden name?">What is your mother&apos;s maiden name?</option>
                        <option value="__custom__">Custom security question...</option>
                      </select>
                      {securityQuestionChoice === '__custom__' && (
                        <input
                          type="text"
                          placeholder="Enter your custom security question..."
                          value={customSecurityQuestion}
                          onChange={(e) => {
                            setCustomSecurityQuestion(e.target.value);
                            setSecurityQuestionStatus('');
                          }}
                          style={{
                            padding: '7px 10px',
                            borderRadius: 8,
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-url-bar)',
                            fontSize: 12.5
                          }}
                        />
                      )}
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                          <input
                            type={showSecurityAnswerDraft ? 'text' : 'password'}
                            placeholder="Enter answer..."
                            value={securityAnswerDraft}
                            onChange={(e) => {
                              setSecurityAnswerDraft(e.target.value);
                              setSecurityQuestionStatus('');
                            }}
                            style={{
                              width: '100%',
                              padding: '7px 34px 7px 10px',
                              borderRadius: 8,
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-url-bar)',
                              fontSize: 12.5
                            }}
                          />
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setShowSecurityAnswerDraft((v) => !v)}
                            title={showSecurityAnswerDraft ? 'Hide answer' : 'Show answer'}
                            style={{ position: 'absolute', right: 4 }}
                          >
                            {showSecurityAnswerDraft ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                        <button
                          type="button"
                          className="pill-btn primary"
                          onClick={async () => {
                            const question =
                              securityQuestionChoice === '__custom__'
                                ? customSecurityQuestion.trim()
                                : securityQuestionChoice;
                            if (!question || !securityAnswerDraft.trim()) {
                              setSecurityQuestionStatus('Please provide both a question and an answer.');
                              return;
                            }
                            await window.safariAPI.setProfileSecurityQuestion(
                              activeProfile.id,
                              question,
                              securityAnswerDraft.trim()
                            );
                            setSecurityAnswerDraft('');
                            setCustomSecurityQuestion('');
                            setSecurityQuestionStatus('Security question saved for this profile.');
                          }}
                        >
                          Save Question
                        </button>
                      </div>
                      {securityQuestionStatus && (
                        <div style={{ fontSize: 11.5, color: 'var(--accent)' }}>{securityQuestionStatus}</div>
                      )}
                    </div>
                  </div>
                )}

                {/* Blocked Websites (User Specific) */}
                {activeProfile && (
                  <div className="glass-card" style={{ padding: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <Ban size={15} color="#ff453a" />
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        Blocked Websites ({activeProfile.name})
                      </div>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                      Websites blocked for <strong>{activeProfile.name}</strong> cannot be opened in this profile.
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                      <input
                        type="text"
                        placeholder="Add domain to block (e.g. youtube.com)..."
                        value={blockSiteDraft}
                        onChange={(e) => setBlockSiteDraft(e.target.value)}
                        style={{
                          flex: 1,
                          padding: '7px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-url-bar)',
                          fontSize: 12.5
                        }}
                      />
                      <button
                        type="button"
                        className="pill-btn primary"
                        onClick={async () => {
                          if (!blockSiteDraft.trim()) return;
                          await window.safariAPI.blockWebsiteForProfile(activeProfile.id, blockSiteDraft.trim());
                          setBlockSiteDraft('');
                        }}
                      >
                        Block Site
                      </button>
                    </div>
                    {(activeProfile.blockedWebsites ?? []).length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        No blocked websites for {activeProfile.name}.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {(activeProfile.blockedWebsites ?? []).map((host) => (
                          <div
                            key={host}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '6px 10px',
                              borderRadius: 8,
                              background: 'var(--bg-url-bar)',
                              border: '1px solid var(--border-subtle)'
                            }}
                          >
                            <span style={{ fontSize: 12.5, fontWeight: 500 }}>{host}</span>
                            <button
                              type="button"
                              className="pill-btn"
                              style={{ fontSize: 11.5, padding: '3px 10px' }}
                              onClick={() => window.safariAPI.unblockWebsiteForProfile(activeProfile.id, host)}
                            >
                              Unblock
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Manage Account (Sign In / Sign Out) */}
                <div className="glass-card" style={{ padding: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                    Manage Account ({activeProfile?.name})
                  </div>
                  {activeProfile?.account ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{activeProfile.account.displayName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{activeProfile.account.email}</div>
                      </div>
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => window.safariAPI.signOutProfile(activeProfile.id)}
                      >
                        Sign Out
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        placeholder="Display Name"
                        value={signInName}
                        onChange={(e) => setSignInName(e.target.value)}
                        style={{
                          flex: '1 1 120px',
                          padding: '6px 9px',
                          borderRadius: 7,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-url-bar)',
                          fontSize: 12
                        }}
                      />
                      <input
                        type="email"
                        placeholder="Email address"
                        value={signInEmail}
                        onChange={(e) => setSignInEmail(e.target.value)}
                        style={{
                          flex: '1 1 160px',
                          padding: '6px 9px',
                          borderRadius: 7,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-url-bar)',
                          fontSize: 12
                        }}
                      />
                      <button
                        type="button"
                        className="pill-btn primary"
                        onClick={() => {
                          if (!activeProfile || !signInEmail.trim()) return;
                          window.safariAPI.signInProfile(activeProfile.id, signInName || 'Retina User', signInEmail);
                          setSignInName('');
                          setSignInEmail('');
                        }}
                      >
                        Sign In
                      </button>
                    </div>
                  )}
                </div>

                {/* Import Browser Data */}
                <div className="glass-card" style={{ padding: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Import Browser Data</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={async () => {
                        const res = await window.safariAPI.importBrowserData('chrome');
                        setImportStatus(res.message);
                      }}
                    >
                      Import from Chrome
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={async () => {
                        const res = await window.safariAPI.importBrowserData('edge');
                        setImportStatus(res.message);
                      }}
                    >
                      Import from Edge
                    </button>
                    <button
                      type="button"
                      className="pill-btn primary"
                      onClick={async () => {
                        const res = await window.safariAPI.importBrowserData('html');
                        setImportStatus(res.message);
                      }}
                    >
                      Import Bookmarks HTML
                    </button>
                  </div>
                  {importStatus && (
                    <div style={{ fontSize: 12, color: 'var(--shield-green)', marginTop: 8, fontWeight: 500 }}>
                      {importStatus}
                    </div>
                  )}
                </div>

                {/* Sign-in Options Across Websites (Popup Menu) */}
                <div style={{ position: 'relative' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Sign-in Options Across Websites</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Configure cross-site account prompts and credential autofill.
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`pill-btn ${signInPopupOpen ? 'primary' : ''}`}
                      onClick={() => setSignInPopupOpen((v) => !v)}
                    >
                      Sign-in Options ▾
                    </button>
                  </div>

                  {signInPopupOpen && (
                    <div
                      className="popover-card"
                      style={{
                        position: 'relative',
                        marginTop: 10,
                        maxWidth: '100%',
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <span>Offer to sign in with saved accounts across websites</span>
                        <input
                          type="checkbox"
                          checked={settings.siteSignInPrompt}
                          onChange={(e) => update({ siteSignInPrompt: e.target.checked })}
                        />
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <span>Auto-fill saved credentials in login popups</span>
                        <input
                          type="checkbox"
                          checked={settings.autoFillCredentials}
                          onChange={(e) => update({ autoFillCredentials: e.target.checked })}
                        />
                      </label>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        <button
                          type="button"
                          className="pill-btn"
                          onClick={() => {
                            setSignInPopupOpen(false);
                            onClose();
                            onOpenPasswords();
                          }}
                        >
                          Manage Saved Accounts
                        </button>
                        <button
                          type="button"
                          className="pill-btn primary"
                          onClick={() => setSignInPopupOpen(false)}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Default Behaviour for External Links */}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                    Default Behaviour for External Links
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(
                      [
                        { id: 'new-tab', label: 'Open via New Tab' },
                        { id: 'new-window', label: 'Open via New Window' },
                        { id: 'current-tab', label: 'Open in Current Tab' }
                      ] as Array<{ id: ExternalLinkBehavior; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`pill-btn ${settings.externalLinkBehavior === opt.id ? 'primary' : ''}`}
                        onClick={() => update({ externalLinkBehavior: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dedicated Remove Profile Section */}
                {(() => {
                  const chosenId =
                    profiles.some((p) => p.id === deleteProfileTargetId)
                      ? deleteProfileTargetId
                      : settings.activeProfileId;
                  const targetProf = profiles.find((p) => p.id === chosenId) ?? profiles[0];
                  const canDelete = profiles.length > 1 && Boolean(targetProf);
                  return (
                    <div
                      className="glass-card"
                      style={{
                        padding: 14,
                        marginTop: 8,
                        borderColor: 'rgba(255, 69, 58, 0.35)'
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#ff6961', marginBottom: 4 }}>
                        Remove Profile
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                        {profiles.length <= 1
                          ? 'At least one profile must remain.'
                          : 'Select a profile to permanently remove. Password-protected profiles require verification.'}
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <select
                          className="settings-input"
                          value={targetProf?.id || ''}
                          disabled={!canDelete}
                          onChange={(e) => {
                            setDeleteProfileTargetId(e.target.value);
                            setDeleteProfileConfirmOpen(false);
                            setDeleteProfilePin('');
                            setDeleteProfileError('');
                          }}
                          style={{ minWidth: 180 }}
                        >
                          {profiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} {p.lockEnabled ? '(Protected)' : ''}
                            </option>
                          ))}
                        </select>
                        {!deleteProfileConfirmOpen && (
                          <button
                            type="button"
                            className="pill-btn"
                            disabled={!canDelete}
                            style={{
                              background: 'rgba(255, 69, 58, 0.16)',
                              borderColor: 'rgba(255, 69, 58, 0.45)',
                              color: '#ff6961',
                              opacity: canDelete ? 1 : 0.45
                            }}
                            onClick={() => {
                              setDeleteProfileConfirmOpen(true);
                              setDeleteProfilePin('');
                              setDeleteProfileError('');
                            }}
                          >
                            Remove Profile
                          </button>
                        )}
                      </div>

                      {deleteProfileConfirmOpen && targetProf && canDelete && (
                        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {targetProf.lockEnabled ? (
                            <input
                              type="password"
                              className="settings-input"
                              placeholder={`Enter password/PIN for ${targetProf.name}...`}
                              value={deleteProfilePin}
                              onChange={(e) => {
                                setDeleteProfilePin(e.target.value);
                                setDeleteProfileError('');
                              }}
                              style={{ maxWidth: 280 }}
                            />
                          ) : (
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                              Are you sure you want to remove <strong>{targetProf.name}</strong>?
                            </div>
                          )}
                          {deleteProfileError && (
                            <div style={{ fontSize: 11.5, color: '#ff453a', fontWeight: 600 }}>
                              {deleteProfileError}
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              className="pill-btn"
                              style={{
                                background: '#ff453a',
                                borderColor: '#ff453a',
                                color: '#fff'
                              }}
                              onClick={async () => {
                                if (targetProf.lockEnabled && !deleteProfilePin.trim()) {
                                  setDeleteProfileError('Please enter the profile password/PIN.');
                                  return;
                                }
                                const res = await window.safariAPI.deleteProfile(
                                  targetProf.id,
                                  targetProf.lockEnabled ? deleteProfilePin : undefined
                                );
                                if (!res?.ok) {
                                  setDeleteProfileError(res?.error || 'Could not remove profile.');
                                  return;
                                }
                                setDeleteProfileConfirmOpen(false);
                                setDeleteProfilePin('');
                                setDeleteProfileError('');
                                setDeleteProfileTargetId('');
                              }}
                            >
                              Confirm Remove
                            </button>
                            <button
                              type="button"
                              className="pill-btn"
                              onClick={() => {
                                setDeleteProfileConfirmOpen(false);
                                setDeleteProfilePin('');
                                setDeleteProfileError('');
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
              );
            })()}

            {activeSection === 'passwords' && (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 10 }}>
                  {(
                    [
                      { id: 'manager', label: 'Password Manager' },
                      { id: 'payments', label: 'Payment Methods' },
                      { id: 'addresses', label: 'Addresses & More' },
                      { id: 'autofill', label: 'Autofill' }
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`pill-btn ${passwordTab === t.id ? 'primary' : ''}`}
                      onClick={() => setPasswordTab(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {passwordTab === 'manager' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="pill-btn primary"
                        onClick={() => {
                          onClose();
                          onOpenPasswords();
                        }}
                      >
                        Open Encrypted Password Vault
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={async () => {
                          const issues = await window.safariAPI.scanPasswordLeaks();
                          setScanResults(issues);
                        }}
                      >
                        Scan Password Leaks
                      </button>
                    </div>

                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Ask to save passwords and passkeys</span>
                      <input
                        type="checkbox"
                        checked={settings.askToSavePasswords}
                        onChange={(e) => update({ askToSavePasswords: e.target.checked })}
                      />
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Automatically upgrade weak passwords</span>
                      <input
                        type="checkbox"
                        checked={settings.autoUpgradePasswords}
                        onChange={(e) => update({ autoUpgradePasswords: e.target.checked })}
                      />
                    </label>

                    {scanResults !== null && (
                      <div className="glass-card" style={{ padding: 12 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                          Password Leak & Strength Scan ({scanResults.length} issue{scanResults.length === 1 ? '' : 's'})
                        </div>
                        {scanResults.length === 0 ? (
                          <div style={{ fontSize: 12, color: 'var(--shield-green)' }}>
                            All saved passwords look strong with no known leaks or reuse detected.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {scanResults.map((issue) => (
                              <div key={issue.id} style={{ fontSize: 12, padding: 6, borderRadius: 7, background: 'var(--bg-hover)' }}>
                                <strong>{issue.origin}</strong> ({issue.username}) —{' '}
                                <span style={{ color: 'var(--danger)' }}>{issue.detail}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {passwordTab === 'payments' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Save and fill payment methods</span>
                      <input
                        type="checkbox"
                        checked={settings.savePaymentMethods}
                        onChange={(e) => update({ savePaymentMethods: e.target.checked })}
                      />
                    </label>

                    <div className="glass-card" style={{ padding: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <input
                        type="text"
                        placeholder="Card label (e.g. Personal Visa)"
                        value={cardLabel}
                        onChange={(e) => setCardLabel(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <input
                        type="text"
                        placeholder="Cardholder Name"
                        value={cardHolder}
                        onChange={(e) => setCardHolder(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <input
                        type="text"
                        placeholder="Card Number (only last 4 stored)"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          type="text"
                          placeholder="MM/YY"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          style={{ flex: 1, padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                        />
                        <button
                          type="button"
                          className="pill-btn primary"
                          onClick={async () => {
                            if (!cardHolder.trim() || !cardNumber.trim()) return;
                            await window.safariAPI.addPaymentMethod(cardLabel, cardHolder, cardNumber, cardExpiry || '12/28');
                            setCardLabel('');
                            setCardHolder('');
                            setCardNumber('');
                            setCardExpiry('');
                          }}
                        >
                          Add Card
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {paymentMethods.map((pm) => (
                        <div key={pm.id} className="glass-card" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{pm.label} •••• {pm.last4}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{pm.holderName} • Exp {pm.expiry}</div>
                          </div>
                          <button type="button" className="pill-btn" onClick={() => window.safariAPI.deletePaymentMethod(pm.id)}>
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {passwordTab === 'addresses' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Save and fill addresses</span>
                      <input
                        type="checkbox"
                        checked={settings.saveAddresses}
                        onChange={(e) => update({ saveAddresses: e.target.checked })}
                      />
                    </label>

                    <div className="glass-card" style={{ padding: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <input
                        type="text"
                        placeholder="Full Name"
                        value={addrName}
                        onChange={(e) => setAddrName(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <input
                        type="text"
                        placeholder="Street Address"
                        value={addrStreet}
                        onChange={(e) => setAddrStreet(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <input
                        type="text"
                        placeholder="City / State"
                        value={addrCity}
                        onChange={(e) => setAddrCity(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          type="text"
                          placeholder="ZIP"
                          value={addrPostal}
                          onChange={(e) => setAddrPostal(e.target.value)}
                          style={{ width: 70, padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                        />
                        <input
                          type="text"
                          placeholder="Phone"
                          value={addrPhone}
                          onChange={(e) => setAddrPhone(e.target.value)}
                          style={{ flex: 1, padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                        />
                        <button
                          type="button"
                          className="pill-btn primary"
                          onClick={async () => {
                            if (!addrName.trim() || !addrStreet.trim()) return;
                            await window.safariAPI.addAddress(addrName, addrStreet, addrCity, addrPostal, addrPhone);
                            setAddrName('');
                            setAddrStreet('');
                            setAddrCity('');
                            setAddrPostal('');
                            setAddrPhone('');
                          }}
                        >
                          Save
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {addresses.map((addr) => (
                        <div key={addr.id} className="glass-card" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{addr.fullName}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                              {addr.street}, {addr.city} {addr.postalCode} • {addr.phone}
                            </div>
                          </div>
                          <button type="button" className="pill-btn" onClick={() => window.safariAPI.deleteAddress(addr.id)}>
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {passwordTab === 'autofill' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Fill website passwords and sign in automatically</span>
                      <input
                        type="checkbox"
                        checked={settings.autoFillPasswords}
                        onChange={(e) => update({ autoFillPasswords: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Suggest available passkeys</span>
                      <input
                        type="checkbox"
                        checked={settings.suggestPasskeys}
                        onChange={(e) => update({ suggestPasskeys: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Prompt for device sign-in options before viewing or filling password</span>
                      <input
                        type="checkbox"
                        checked={settings.promptDeviceAuthBeforeFill}
                        onChange={(e) => update({ promptDeviceAuthBeforeFill: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Show reveal password button</span>
                      <input
                        type="checkbox"
                        checked={settings.showRevealPasswordButton}
                        onChange={(e) => update({ showRevealPasswordButton: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Suggest strong passwords</span>
                      <input
                        type="checkbox"
                        checked={settings.suggestStrongPasswords}
                        onChange={(e) => update({ suggestStrongPasswords: e.target.checked })}
                      />
                    </label>
                  </div>
                )}
              </>
            )}

            {activeSection === 'privacy' && (
              <>
                {/* KATTABOMMAN Security Engine (.rtxvault) — Version & Feature ON/OFF */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <ShieldCheck size={16} color="var(--accent)" />
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 700 }}>KATTABOMMAN Security Engine (.rtxvault)</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          Version: <strong>{vaultStatus?.version || '1.0 (RTX\\x01)'}</strong> • XChaCha20-Poly1305 • Argon2id • BLAKE2b
                        </div>
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: vaultStatus?.locked ? 'rgba(255, 69, 58, 0.16)' : 'rgba(48, 209, 88, 0.16)',
                        color: vaultStatus?.locked ? '#ff453a' : '#30d158'
                      }}
                    >
                      {vaultStatus?.locked ? 'LOCKED' : 'ACTIVE'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 9,
                        background: 'var(--bg-url-bar)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700 }}>
                        <span>
                          KNIGHT LAYER (4-Layer PQ Encryption):{' '}
                          <span style={{ color: vaultStatus?.knightLayerEnabled !== false ? '#30d158' : 'var(--text-secondary)' }}>
                            {vaultStatus?.knightLayerEnabled !== false ? 'ON' : 'OFF'}
                          </span>
                        </span>
                        <input
                          type="checkbox"
                          checked={vaultStatus?.knightLayerEnabled !== false}
                          onChange={async (e) => {
                            await window.kattabomman?.setKnightLayer(e.target.checked);
                            const updated = await window.kattabomman?.getStatus();
                            if (updated) setVaultStatus(updated);
                          }}
                        />
                      </label>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        • Post-Quantum Hybrid Key Exchange (X25519 + ML-KEM-768)<br />
                        • Argon2id + HKDF-SHA256 Per-File &amp; Per-Message Key Ratcheting<br />
                        • 16 KB Chunked Streaming XChaCha20-Poly1305 with RAM Wipe<br />
                        • Fixed-Size Block Padding (4 KB / 64 KB / 1 MB Buckets)
                      </div>
                    </div>

                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>Scam &amp; Phishing Website Detector</span>
                      <input
                        type="checkbox"
                        checked={settings.scamDetectorEnabled !== false}
                        onChange={(e) => update({ scamDetectorEnabled: e.target.checked })}
                      />
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>Incursion Alert Shield (Hackers, Spammers &amp; Data Leaks)</span>
                      <input
                        type="checkbox"
                        checked={settings.incursionShieldEnabled !== false}
                        onChange={(e) => update({ incursionShieldEnabled: e.target.checked })}
                      />
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>Ad Ghosting &amp; &ldquo;Click / Watch to Continue&rdquo; Escape</span>
                      <input
                        type="checkbox"
                        checked={settings.adGhostEnabled !== false}
                        onChange={(e) => update({ adGhostEnabled: e.target.checked })}
                      />
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>Inactivity Auto-Lock ({vaultStatus?.autoLockMinutes ? `${vaultStatus.autoLockMinutes}m` : 'OFF'})</span>
                      <input
                        type="checkbox"
                        checked={(vaultStatus?.autoLockMinutes ?? 15) > 0}
                        onChange={async (e) => {
                          const nextMins = e.target.checked ? 15 : 0;
                          await window.retinaxVault?.setAutoLockMinutes(nextMins);
                          const updated = await window.retinaxVault?.getStatus();
                          if (updated) setVaultStatus(updated);
                        }}
                      />
                    </label>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>
                        Master PIN Hardening (Argon2id):{' '}
                        <strong style={{ color: vaultStatus?.hasPin ? '#30d158' : 'var(--text-secondary)' }}>
                          {vaultStatus?.hasPin ? 'ON' : 'OFF'}
                        </strong>
                      </span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {onOpenVaultSecurity && (
                          <button
                            type="button"
                            className="pill-btn primary"
                            style={{ fontSize: 11.5, padding: '4px 10px' }}
                            onClick={() => {
                              onClose();
                              onOpenVaultSecurity();
                            }}
                          >
                            Configure PIN &amp; Lock
                          </button>
                        )}
                        <button
                          type="button"
                          className="pill-btn"
                          style={{ fontSize: 11.5, padding: '4px 10px' }}
                          onClick={async () => {
                            await window.retinaxVault?.lock();
                            const updated = await window.retinaxVault?.getStatus();
                            if (updated) setVaultStatus(updated);
                          }}
                        >
                          Lock Now
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* AI Summaries (Gemini API Key) */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>AI Summaries (Gemini API Key)</div>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: hasGeminiApiKey ? 'rgba(48, 209, 88, 0.16)' : 'rgba(142, 142, 147, 0.16)',
                        color: hasGeminiApiKey ? '#30d158' : 'var(--text-secondary)'
                      }}
                    >
                      {hasGeminiApiKey ? 'Configured (Encrypted)' : 'Not Set'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Stored locally and encrypted via Electron safeStorage for page summarization and Q&amp;A.
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                      <input
                        type={showGeminiKey ? 'text' : 'password'}
                        placeholder={hasGeminiApiKey ? 'Enter new Gemini API key to replace...' : 'Paste your Gemini API key...'}
                        value={geminiKeyDraft}
                        onChange={(e) => {
                          setGeminiKeyDraft(e.target.value);
                          setGeminiStatus('');
                        }}
                        style={{
                          width: '100%',
                          padding: '7px 34px 7px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-url-bar)',
                          fontSize: 12.5
                        }}
                      />
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setShowGeminiKey((v) => !v)}
                        title={showGeminiKey ? 'Hide key' : 'Show key'}
                        style={{ position: 'absolute', right: 4 }}
                      >
                        {showGeminiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    <button
                      type="button"
                      className="pill-btn primary"
                      onClick={async () => {
                        if (!geminiKeyDraft.trim()) {
                          setGeminiStatus('Enter a valid Gemini API key.');
                          return;
                        }
                        await window.safariAPI.setGeminiApiKey(geminiKeyDraft.trim());
                        setGeminiKeyDraft('');
                        setGeminiStatus('Gemini API key saved securely.');
                      }}
                    >
                      Save Key
                    </button>
                    {hasGeminiApiKey && (
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={async () => {
                          await window.safariAPI.setGeminiApiKey('');
                          setGeminiStatus('Gemini API key removed.');
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {geminiStatus && <div style={{ fontSize: 11.5, color: 'var(--accent)' }}>{geminiStatus}</div>}
                </div>

                {/* Tracking Prevention */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 700 }}>
                    <span>Tracking Prevention</span>
                    <input
                      type="checkbox"
                      checked={settings.trackerBlocking}
                      onChange={(e) => update({ trackerBlocking: e.target.checked })}
                    />
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {(
                      [
                        {
                          id: 'basic',
                          label: 'Basic',
                          icon: Shield,
                          desc: 'Allow most trackers across all sites. Content and ads will likely be personalised. Sites will work as expected.'
                        },
                        {
                          id: 'balanced',
                          label: 'Balanced',
                          icon: ShieldCheck,
                          desc: "Block trackers from sites you haven't visited. Content and ads will likely be less personalised. Sites will work as expected."
                        },
                        {
                          id: 'strict',
                          label: 'Strict',
                          icon: ShieldAlert,
                          desc: 'Blocks a majority of trackers from all sites. Parts of sites might not work.'
                        }
                      ] as const
                    ).map((lvl) => {
                      const Icon = lvl.icon;
                      const isSelected = settings.trackingPreventionLevel === lvl.id;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => update({ trackingPreventionLevel: lvl.id })}
                          style={{
                            textAlign: 'left',
                            padding: 10,
                            borderRadius: 10,
                            border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border-subtle)',
                            background: isSelected ? 'var(--accent-soft)' : 'var(--bg-hover)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                            <Icon size={15} color={isSelected ? 'var(--accent)' : undefined} />
                            <span>{lvl.label}</span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                            {lvl.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    <strong>Blocked Trackers:</strong> {privacyStats.totalTrackersBlocked} total blocked
                    {Object.keys(privacyStats.blockedDomains).length > 0 && (
                      <span>
                        {' '}
                        (Top:{' '}
                        {Object.entries(privacyStats.blockedDomains)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 3)
                          .map(([d, c]) => `${d} (${c})`)
                          .join(', ')}
                        )
                      </span>
                    )}
                  </div>

                  {/* Exceptions */}
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Tracking Prevention Exceptions</div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                      <input
                        type="text"
                        placeholder="https://example.com"
                        value={exceptionInput}
                        onChange={(e) => setExceptionInput(e.target.value)}
                        style={{ flex: 1, padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => {
                          if (!exceptionInput.trim()) return;
                          let origin = exceptionInput.trim();
                          if (!/^https?:\/\//i.test(origin)) origin = 'https://' + origin;
                          try {
                            origin = new URL(origin).origin;
                          } catch {
                            return;
                          }
                          window.safariAPI.setSitePermission(origin, { disableTrackerBlocking: true });
                          setExceptionInput('');
                        }}
                      >
                        + Add Exception
                      </button>
                    </div>
                    {Object.entries(sitePermissions)
                      .filter(([, v]) => v.disableTrackerBlocking)
                      .map(([origin]) => (
                        <div key={origin} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '4px 0' }}>
                          <span>{origin}</span>
                          <button
                            type="button"
                            className="pill-btn"
                            style={{ fontSize: 11, padding: '2px 8px' }}
                            onClick={() => window.safariAPI.setSitePermission(origin, { disableTrackerBlocking: false })}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>Enable Private IP (Local network WebRTC access)</span>
                    <input
                      type="checkbox"
                      checked={settings.enablePrivateIp}
                      onChange={(e) => update({ enablePrivateIp: e.target.checked })}
                    />
                  </label>

                  {/* Device Permissions */}
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Device Permissions (Camera, Location, Notifications)</div>
                    {Object.entries(sitePermissions).filter(([, p]) => p.media || p.geolocation || p.notifications).length === 0 ? (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        No sites have been granted device permissions.
                      </div>
                    ) : (
                      Object.entries(sitePermissions)
                        .filter(([, p]) => p.media || p.geolocation || p.notifications)
                        .map(([origin, p]) => (
                          <div key={origin} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '4px 0' }}>
                            <span>
                              {origin} ({[p.media && 'Media', p.geolocation && 'Location', p.notifications && 'Notifications'].filter(Boolean).join(', ')})
                            </span>
                            <button
                              type="button"
                              className="pill-btn"
                              style={{ fontSize: 11, padding: '2px 8px' }}
                              onClick={() => window.safariAPI.removeSitePermission(origin)}
                            >
                              Revoke
                            </button>
                          </div>
                        ))
                    )}
                  </div>
                </div>

                {/* Clear Browsing Data */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700 }}>Clear Browsing Data</span>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ fontSize: 11.5 }}
                      onClick={() =>
                        setClearReq((r) => ({
                          ...r,
                          browsingHistory: true,
                          downloadHistory: true,
                          cookiesAndCache: true,
                          autofillData: true,
                          sitePermissions: true,
                          mediaFoundationData: true
                        }))
                      }
                    >
                      Select All
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12.5 }}>Time Range:</span>
                    <select
                      value={clearReq.timeRange}
                      onChange={(e) => setClearReq({ ...clearReq, timeRange: e.target.value as ClearTimeRange })}
                      style={{ flex: 1, padding: '5px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', fontSize: 12.5 }}
                    >
                      <option value="hour">Last Hour</option>
                      <option value="day">Last 24 Hours</option>
                      <option value="week">Last 7 Days</option>
                      <option value="month">Last 4 Weeks</option>
                      <option value="all">All Time</option>
                    </select>
                  </div>

                  {[
                    { key: 'browsingHistory', label: 'Browsing History' },
                    { key: 'downloadHistory', label: 'Download History' },
                    { key: 'cookiesAndCache', label: 'Cookies, Cached Images and Files' },
                    { key: 'autofillData', label: 'Autofill Form Data (Addresses & Cards)' },
                    { key: 'sitePermissions', label: 'Site Permissions' },
                    { key: 'mediaFoundationData', label: 'Media Foundation Data (Licenses, Certificates, Keys & more)' }
                  ].map((item) => (
                    <label key={item.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(clearReq[item.key as keyof ClearDataRequest])}
                        onChange={(e) =>
                          setClearReq({ ...clearReq, [item.key]: e.target.checked })
                        }
                      />
                    </label>
                  ))}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      className="pill-btn primary"
                      onClick={async () => {
                        await window.safariAPI.clearBrowsingData(clearReq);
                        setClearDone(true);
                        setTimeout(() => setClearDone(false), 2500);
                      }}
                    >
                      Clear Selected Data
                    </button>
                    {clearDone && (
                      <span style={{ fontSize: 12, color: 'var(--shield-green)', fontWeight: 600 }}>
                        Selected data cleared.
                      </span>
                    )}
                  </div>
                </div>

                {/* Ghost Mode & Decoy Website */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>Ghost Mode (Separate Oil-in-Water Window)</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Asks for a fresh session password every time (no default PIN), runs sandboxed with zero history, and wipes everything on exit.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="pill-btn primary"
                      onClick={() => {
                        onClose();
                        onOpenGhost();
                      }}
                    >
                      Launch Ghost
                    </button>
                  </div>

                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                      Decoy Website URL (Swipe Left inside Ghost Window to switch; Swipe Down to close &amp; wipe)
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        placeholder="https://en.wikipedia.org/wiki/Main_Page"
                        value={decoyUrlDraft}
                        onChange={(e) => setDecoyUrlDraft(e.target.value)}
                        style={{ flex: 1, padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12 }}
                      />
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => {
                          let url = decoyUrlDraft.trim();
                          if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
                          update({ decoyUrl: url || 'https://en.wikipedia.org/wiki/Main_Page' });
                        }}
                      >
                        Save URL
                      </button>
                    </div>
                  </div>
                </div>

                {/* Clear Browsing Data on Close */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>Clear browsing data on close</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Choose what to clear every time you close the browser
                  </div>
                  {(
                    [
                      ['browsingHistory', 'Browsing history'],
                      ['downloadHistory', 'Download history'],
                      ['cookiesAndSiteData', 'Cookies and other site data'],
                      ['cachedImagesAndFiles', 'Cached images and files'],
                      ['sitePermissions', 'Site permissions']
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settings.clearOnCloseOptions?.[key])}
                        onChange={(e) =>
                          update({
                            clearOnCloseOptions: {
                              browsingHistory: Boolean(settings.clearOnCloseOptions?.browsingHistory),
                              downloadHistory: Boolean(settings.clearOnCloseOptions?.downloadHistory),
                              cookiesAndSiteData: Boolean(settings.clearOnCloseOptions?.cookiesAndSiteData),
                              cachedImagesAndFiles: Boolean(settings.clearOnCloseOptions?.cachedImagesAndFiles),
                              sitePermissions: Boolean(settings.clearOnCloseOptions?.sitePermissions),
                              [key]: e.target.checked
                            }
                          })
                        }
                      />
                    </label>
                  ))}
                </div>

                {/* Additional Privacy Toggles */}
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Clear Browsing Data on Close (Ghost Container Mode)</span>
                  <input
                    type="checkbox"
                    checked={settings.clearOnCloseGhost}
                    onChange={(e) => update({ clearOnCloseGhost: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show search suggestions &amp; frequently searched words</span>
                  <input
                    type="checkbox"
                    checked={settings.searchSuggestionsEnabled}
                    onChange={(e) => update({ searchSuggestionsEnabled: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Website Typo Protection (Fix lookalike domains)</span>
                  <input
                    type="checkbox"
                    checked={settings.typoProtection}
                    onChange={(e) => update({ typoProtection: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Send &quot;Do Not Track&quot; Requests (DNT &amp; Sec-GPC)</span>
                  <input
                    type="checkbox"
                    checked={settings.sendDoNotTrack}
                    onChange={(e) => update({ sendDoNotTrack: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>HTTPS-Only Mode (Auto-upgrade insecure HTTP)</span>
                  <input
                    type="checkbox"
                    checked={settings.httpsOnly}
                    onChange={(e) => update({ httpsOnly: e.target.checked })}
                  />
                </label>

                {/* Family Safety */}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Setup Family Safety Feature</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {(['off', 'moderate', 'strict'] as FamilySafetyMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`pill-btn ${settings.familySafetyMode === mode ? 'primary' : ''}`}
                        onClick={() => update({ familySafetyMode: mode })}
                      >
                        {mode[0].toUpperCase() + mode.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search Engine */}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Search Engine</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(['duckduckgo', 'google', 'bing', 'ecosia'] as SearchEngineId[]).map((se) => (
                      <button
                        key={se}
                        type="button"
                        className={`pill-btn ${settings.searchEngine === se ? 'primary' : ''}`}
                        onClick={() => update({ searchEngine: se })}
                      >
                        {se === 'duckduckgo' ? 'DuckDuckGo' : se[0].toUpperCase() + se.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeSection === 'appearance' && (
              <>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                    Overall Appearance (Follow Device Colour)
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {(
                      [
                        { id: 'system', label: 'System (Follow Device)' },
                        { id: 'light', label: 'Light' },
                        { id: 'dark', label: 'Dark' }
                      ] as Array<{ id: ThemeMode; label: string }>
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`pill-btn ${settings.theme === t.id ? 'primary' : ''}`}
                        onClick={() => update({ theme: t.id })}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Page Colours */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Page Colours</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      className={`pill-btn ${(settings.pageColorMode ?? 'system') === 'system' ? 'primary' : ''}`}
                      onClick={() => update({ pageColorMode: 'system' })}
                    >
                      System Colour
                    </button>
                    {[
                      { label: 'Midnight Navy', hex: '#0b1220' },
                      { label: 'Charcoal', hex: '#141418' },
                      { label: 'Soft Slate', hex: '#1e2430' },
                      { label: 'Warm Paper', hex: '#f5efe0' },
                      { label: 'Mint Mist', hex: '#eaf4f0' }
                    ].map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => update({ pageColorMode: 'custom', customPageBg: c.hex })}
                        title={c.label}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: c.hex,
                          border: '1px solid var(--border-strong)',
                          outline:
                            settings.pageColorMode === 'custom' && settings.customPageBg === c.hex
                              ? '2px solid var(--accent)'
                              : 'none',
                          outlineOffset: 2
                        }}
                      />
                    ))}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                      <span>Custom:</span>
                      <input
                        type="color"
                        value={settings.customPageBg || '#121826'}
                        onChange={(e) => update({ pageColorMode: 'custom', customPageBg: e.target.value })}
                        style={{ width: 28, height: 24, border: 'none', background: 'none', cursor: 'pointer' }}
                      />
                    </label>
                  </div>
                </div>

                {/* Fonts & Size (Default: Roboto) */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Customize Fonts &amp; Size</div>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                      Standard Font (Default: Roboto)
                    </div>
                    <select
                      value={settings.fontFamily || 'Roboto'}
                      onChange={(e) => update({ fontFamily: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        fontSize: 12.5
                      }}
                    >
                      <option value="Roboto">Roboto (Default)</option>
                      <option value="Inter">Inter</option>
                      <option value="Segoe UI">Segoe UI</option>
                      <option value="System">System UI</option>
                      <option value="Georgia">Georgia (Serif)</option>
                      <option value="Monospace">Monospace</option>
                    </select>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                      <span>Font Size</span>
                      <span>{settings.fontSize ?? 13}px</span>
                    </div>
                    <input
                      type="range"
                      min={11}
                      max={20}
                      value={settings.fontSize ?? 13}
                      onChange={(e) => update({ fontSize: Number(e.target.value) })}
                      style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }}
                    />
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Tab Layout</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {(['separate', 'compact'] as TabBarStyle[]).map((style) => (
                      <button
                        key={style}
                        type="button"
                        className={`pill-btn ${settings.tabBarStyle === style ? 'primary' : ''}`}
                        onClick={() => update({ tabBarStyle: style })}
                      >
                        {style === 'separate' ? 'Separate Tab Bar' : 'Compact (Inline Tabs)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    <span>Universal Glass Effect (Blur & Transparency)</span>
                    <span>{settings.glassIntensity ?? 70}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={settings.glassIntensity ?? 70}
                    onChange={(e) => update({ glassIntensity: Number(e.target.value) })}
                    style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show Favorites Bar below Toolbar</span>
                  <input
                    type="checkbox"
                    checked={settings.showFavoritesBar}
                    onChange={(e) => update({ showFavoritesBar: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show Toolbar Shortcut Symbols</span>
                  <input
                    type="checkbox"
                    checked={settings.showToolbarShortcuts}
                    onChange={(e) => update({ showToolbarShortcuts: e.target.checked })}
                  />
                </label>
              </>
            )}

            {activeSection === 'defaultBrowser' && (
              <div className="glass-card" style={{ padding: 14, fontSize: 13, lineHeight: 1.6 }}>
                <strong>.BROWSER</strong> handles <code>http://</code> and <code>https://</code> links with automatic HTTPS-Only upgrades and isolated Container sessions. To set .BROWSER as your system default on Windows, open <strong>Windows Settings → Apps → Default apps</strong> after packaging.
              </div>
            )}

            {activeSection === 'startHome' && (
              <>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Start Page Wallpaper</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {[
                      { id: 'aurora', label: 'Aurora' },
                      { id: 'ocean', label: 'Ocean' },
                      { id: 'sunset', label: 'Sunset' },
                      { id: 'minimal', label: 'Minimal' }
                    ].map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        className={`pill-btn ${settings.wallpaperId === w.id ? 'primary' : ''}`}
                        onClick={() => update({ wallpaperId: w.id })}
                      >
                        {w.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={`pill-btn ${settings.wallpaperId === 'custom' ? 'primary' : ''}`}
                      onClick={() => window.safariAPI.pickWallpaperImage()}
                    >
                      + Upload Wallpaper
                    </button>
                    {settings.customWallpaperDataUrl && (
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => update({ wallpaperId: 'aurora', customWallpaperDataUrl: undefined })}
                      >
                        Clear Custom
                      </button>
                    )}
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show Favorites Grid on Start Page</span>
                  <input
                    type="checkbox"
                    checked={settings.showFavoritesOnStart}
                    onChange={(e) => update({ showFavoritesOnStart: e.target.checked })}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show Privacy Report on Start Page</span>
                  <input
                    type="checkbox"
                    checked={settings.showPrivacyReportOnStart}
                    onChange={(e) => update({ showPrivacyReportOnStart: e.target.checked })}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show Reading List on Start Page</span>
                  <input
                    type="checkbox"
                    checked={settings.showReadingListOnStart}
                    onChange={(e) => update({ showReadingListOnStart: e.target.checked })}
                  />
                </label>
              </>
            )}

            {activeSection === 'languages' && (() => {
              const AVAILABLE_LANGUAGES = [
                { code: 'es', name: 'Spanish', size: '18 MB' },
                { code: 'fr', name: 'French', size: '17 MB' },
                { code: 'de', name: 'German', size: '19 MB' },
                { code: 'hi', name: 'Hindi', size: '21 MB' },
                { code: 'ta', name: 'Tamil', size: '20 MB' },
                { code: 'ja', name: 'Japanese', size: '24 MB' },
                { code: 'zh', name: 'Chinese (Simplified)', size: '25 MB' },
                { code: 'ar', name: 'Arabic', size: '22 MB' },
                { code: 'pt', name: 'Portuguese', size: '17 MB' },
                { code: 'ko', name: 'Korean', size: '23 MB' },
                { code: 'ru', name: 'Russian', size: '20 MB' },
                { code: 'it', name: 'Italian', size: '16 MB' }
              ];
              const downloaded = settings.downloadedLanguages ?? [];

              return (
                <>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Preferred Language</div>
                    <select
                      value={settings.preferredLanguage || 'en'}
                      onChange={(e) => update({ preferredLanguage: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        fontSize: 12.5
                      }}
                    >
                      <option value="en">English (United States)</option>
                      {AVAILABLE_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 700 }}>
                      <span>Offline Translation Feature</span>
                      <input
                        type="checkbox"
                        checked={settings.offlineTranslationEnabled}
                        onChange={(e) => update({ offlineTranslationEnabled: e.target.checked })}
                      />
                    </label>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Download language packs to translate pages offline without sending page text to external servers. No languages are added by default.
                    </div>

                    {downloaded.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>Downloaded Offline Languages</div>
                        {downloaded.map((code) => {
                          const info = AVAILABLE_LANGUAGES.find((l) => l.code === code);
                          return (
                            <div key={code} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, padding: '6px 8px', borderRadius: 7, background: 'var(--bg-hover)' }}>
                              <span>{info?.name ?? code} (Offline Ready)</span>
                              <button
                                type="button"
                                className="pill-btn"
                                style={{ fontSize: 11, padding: '2px 8px' }}
                                onClick={() => window.safariAPI.removeLanguagePack(code)}
                              >
                                Remove
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div>
                      <button
                        type="button"
                        className="pill-btn primary"
                        onClick={() => setShowAddLanguages((v) => !v)}
                      >
                        {showAddLanguages ? 'Hide Languages' : '+ Add Languages'}
                      </button>
                    </div>

                    {showAddLanguages && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6 }}>
                        {AVAILABLE_LANGUAGES.filter((l) => !downloaded.includes(l.code)).map((lang) => (
                          <button
                            key={lang.code}
                            type="button"
                            className="pill-btn"
                            style={{ textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                            onClick={() => setPendingDownloadLang(lang)}
                          >
                            <span>{lang.name}</span>
                            <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{lang.size}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {pendingDownloadLang && (
                      <div
                        className="glass-card"
                        style={{
                          padding: 12,
                          border: '1px solid var(--accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10
                        }}
                      >
                        <div style={{ fontSize: 12.5 }}>
                          Download <strong>{pendingDownloadLang.name}</strong> offline language pack ({pendingDownloadLang.size})?
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="pill-btn primary"
                            onClick={async () => {
                              await window.safariAPI.downloadLanguagePack(pendingDownloadLang.code);
                              setPendingDownloadLang(null);
                            }}
                          >
                            Download
                          </button>
                          <button
                            type="button"
                            className="pill-btn"
                            onClick={() => setPendingDownloadLang(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {activeSection === 'downloads' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Default Download Location</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                      {settings.defaultDownloadPath || 'System Downloads Folder (Default)'}
                    </span>
                    <button
                      type="button"
                      className="pill-btn primary"
                      onClick={() => window.safariAPI.pickDownloadFolder()}
                    >
                      Change
                    </button>
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Ask where to save each file before downloading</span>
                  <input
                    type="checkbox"
                    checked={settings.askDownloadLocation}
                    onChange={(e) => update({ askDownloadLocation: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Open Office files in the browser</span>
                  <input
                    type="checkbox"
                    checked={settings.openOfficeFilesInBrowser !== false}
                    onChange={(e) => update({ openOfficeFilesInBrowser: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show downloads menu when a download starts</span>
                  <input
                    type="checkbox"
                    checked={settings.showDownloadsMenuOnStart !== false}
                    onChange={(e) => update({ showDownloadsMenuOnStart: e.target.checked })}
                  />
                </label>

                <div className="glass-card" style={{ padding: 14, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <strong>Active &amp; Recent Downloads:</strong> {downloadsCount}. Completed PDFs will prompt to open directly inside Retina&apos;s inbuilt PDF viewer, and you can click the folder symbol to open the file location.
                </div>
              </div>
            )}

            {activeSection === 'accessibility' && (
              <>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Text Colour & Contrast Engine</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`pill-btn ${!settings.textColor || settings.textColor === 'auto' ? 'primary' : ''}`}
                      onClick={() => update({ textColor: 'auto' })}
                    >
                      Auto (White in Dark)
                    </button>
                    {[
                      { label: 'White', value: '#ffffff' },
                      { label: 'Ice', value: '#e2f1ff' },
                      { label: 'Mint', value: '#a7f3d0' },
                      { label: 'Gold', value: '#fde68a' },
                      { label: 'Coral', value: '#fecaca' },
                      { label: 'Black', value: '#0f0f12' }
                    ].map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => update({ textColor: c.value })}
                        title={c.label}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: c.value,
                          border: '1px solid var(--border-strong)',
                          outline: settings.textColor === c.value ? '2px solid var(--accent)' : 'none',
                          outlineOffset: 2
                        }}
                      />
                    ))}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                      <span>Custom:</span>
                      <input
                        type="color"
                        value={settings.textColor && settings.textColor !== 'auto' ? settings.textColor : '#ffffff'}
                        onChange={(e) => update({ textColor: e.target.value })}
                        style={{ width: 28, height: 24, border: 'none', background: 'none', cursor: 'pointer' }}
                      />
                    </label>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8 }}>
                    Accessibility Contrast Engine: <strong>{palette.contrastRatio}:1</strong> ({palette.grade})
                    {palette.grade === 'Adjusted' ? ' — low-contrast color automatically adjusted for readability' : ''}
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Disable Website Animations (Reduce Motion)</span>
                  <input
                    type="checkbox"
                    checked={settings.disableWebsiteAnimations}
                    onChange={(e) => update({ disableWebsiteAnimations: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show high-visibility outline on the focused object</span>
                  <input
                    type="checkbox"
                    checked={settings.highVisibilityFocusOutline}
                    onChange={(e) => update({ highVisibilityFocusOutline: e.target.checked })}
                  />
                </label>

                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Page Zoom (Default: 100%)</div>
                  <select
                    value={settings.defaultPageZoom ?? 1}
                    onChange={(e) => update({ defaultPageZoom: Number(e.target.value) })}
                    style={{
                      width: '100%',
                      padding: '7px 10px',
                      borderRadius: 8,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-surface)',
                      fontSize: 12.5
                    }}
                  >
                    {[0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].map((z) => (
                      <option key={z} value={z}>
                        {Math.round(z * 100)}%{z === 1 ? ' (Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Show mini menu when selecting text (Copy, Search, Print, Translate, Visual Search, Inspect)</span>
                  <input
                    type="checkbox"
                    checked={settings.showMiniSelectionMenu}
                    onChange={(e) => update({ showMiniSelectionMenu: e.target.checked })}
                  />
                </label>
              </>
            )}

            {activeSection === 'performance' && (
              <>
                {sysSpecs && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      marginBottom: 14
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>
                        Hardware Profile ({sysSpecs.tier.toUpperCase()} TIER)
                      </strong>
                      <span style={{ fontSize: 11.5, color: '#30d158', fontWeight: 600 }}>
                        {sysSpecs.activeEdition === 'minimal' ? 'Minimal Edition' : 'Full Edition'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 10 }}>
                      RAM: {sysSpecs.totalRamGb} GB ({sysSpecs.freeRamGb} GB free) • CPU: {sysSpecs.cpuCores} cores • Disk: {sysSpecs.freeDiskGb} GB free • Max Active Tabs in RAM: {sysSpecs.limits.maxActiveTabsInRam}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className={`pill-btn ${sysSpecs.activeEdition === 'minimal' ? 'primary' : ''}`}
                        onClick={async () => {
                          const updated = await window.safariAPI.setAppEdition('minimal');
                          setSysSpecs(updated);
                        }}
                      >
                        Minimal Edition (Low-End PC / Low RAM)
                      </button>
                      <button
                        type="button"
                        className={`pill-btn ${sysSpecs.activeEdition === 'full' ? 'primary' : ''}`}
                        onClick={async () => {
                          const updated = await window.safariAPI.setAppEdition('full');
                          setSysSpecs(updated);
                        }}
                      >
                        Full Edition
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Performance &amp; Tab Sleeping Mode</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(
                      [
                        { id: 'eco', label: 'Eco (2m Tab Sleep)' },
                        { id: 'balanced', label: 'Balanced (10m Tab Sleep)' },
                        { id: 'performance', label: 'Performance (No Sleep)' }
                      ] as Array<{ id: PerformanceMode; label: string }>
                    ).map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        className={`pill-btn ${settings.performanceMode === pm.id ? 'primary' : ''}`}
                        onClick={() => update({ performanceMode: pm.id })}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Startup Boost (Avoid loading all features at once)</span>
                  <input
                    type="checkbox"
                    checked={settings.startupBoost}
                    onChange={(e) => update({ startupBoost: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Continue running in background after exiting</span>
                  <input
                    type="checkbox"
                    checked={settings.continueBackgroundRunning}
                    onChange={(e) => update({ continueBackgroundRunning: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Use graphics acceleration when available (Restart to apply)</span>
                  <input
                    type="checkbox"
                    checked={settings.graphicsAcceleration}
                    onChange={(e) => update({ graphicsAcceleration: e.target.checked })}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>Enhance videos (Clarity &amp; color boost)</span>
                  <input
                    type="checkbox"
                    checked={settings.enhanceVideos}
                    onChange={(e) => update({ enhanceVideos: e.target.checked })}
                  />
                </label>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>Proxy Settings</span>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => window.safariAPI.openSystemProxySettings()}
                  >
                    Open System Proxy Settings
                  </button>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, marginTop: 6 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>When Browser Is Closed</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                    {(
                      [
                        { id: 'quit', label: 'Quit Completely (Kill Entire Process)' },
                        { id: 'sleep', label: 'Sleep in Background (Faster Reopen)' }
                      ] as Array<{ id: CloseBehavior; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`pill-btn ${(settings.closeBehavior ?? 'quit') === opt.id ? 'primary' : ''}`}
                        onClick={() => update({ closeBehavior: opt.id, continueBackgroundRunning: opt.id === 'sleep' })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>On Reopen: Previously Closed Tabs</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                    {(
                      [
                        { id: 'ask', label: 'Ask with Popup' },
                        { id: 'auto', label: 'Reload Automatically' },
                        { id: 'off', label: 'Off (Start Fresh)' }
                      ] as Array<{ id: SessionRestoreMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`pill-btn ${(settings.sessionRestoreMode ?? 'ask') === opt.id ? 'primary' : ''}`}
                        onClick={() => update({ sessionRestoreMode: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>Prevent media autoplay on reopened tabs</span>
                    <input
                      type="checkbox"
                      checked={settings.preventMediaAutoplayOnRestore !== false}
                      onChange={(e) => update({ preventMediaAutoplayOnRestore: e.target.checked })}
                    />
                  </label>
                </div>

                <div className="glass-card" style={{ padding: 14, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Renderer process limit is capped at <strong>8</strong> processes. Inactive tabs automatically release memory based on the mode above while preserving their URL and title.
                </div>
              </>
            )}

            {activeSection === 'family' && (
              <FamilySafetySection familySafety={familySafety} />
            )}

            {activeSection === 'shortcuts' && (() => {
              const pinned = settings.pinnedMainShortcuts ?? ['ghost', 'screenshot', 'performance', 'translate'];
              const allBuiltins: Array<{ id: BuiltinShortcutId; label: string; desc: string }> = [
                { id: 'ghost', label: 'Ghost Mode / Ghost Window', desc: 'Open isolated ephemeral Ghost Window' },
                { id: 'screenshot', label: 'Screenshot Tool', desc: 'Capture area, screen, or full page' },
                { id: 'performance', label: 'Performance Mode', desc: 'Cycle Balanced / Performance / Eco' },
                { id: 'translate', label: 'Translate Page', desc: 'Translate current webpage' },
                { id: 'readAloud', label: 'Read Aloud', desc: 'Listen to current page' },
                { id: 'reader', label: 'Reader Mode', desc: 'Clean distraction-free article view' },
                { id: 'print', label: 'Print Tool', desc: 'Print or export PDF' },
                { id: 'save', label: 'Save Page', desc: 'Save webpage as HTML' },
                { id: 'history', label: 'History', desc: 'Open browsing history' },
                { id: 'voice', label: 'Voice Navigation', desc: 'Navigate by voice command' },
                { id: 'aiSummary', label: 'AI Summary', desc: 'Summarize and ask questions' },
                { id: 'searchTabs', label: 'Search Tabs', desc: 'Find open tabs quickly' },
                { id: 'splitView', label: 'Split View', desc: 'Side-by-side tab browsing' },
                { id: 'zapper', label: 'Hide Ads / Distractions', desc: 'Element zapper for current page' },
                { id: 'networkHub', label: 'Mesh Network Hub', desc: 'LAN / Wi-Fi B2B chat & file transfer' },
                { id: 'chat', label: 'Encrypted Chat', desc: 'Post-quantum E2E chat room' }
              ];
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>Spotlight Center Search (Alt+S)</div>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>Enable Spotlight Search Bar (Alt+S)</span>
                      <input
                        type="checkbox"
                        checked={settings.spotlightEnabled !== false}
                        onChange={(e) => update({ spotlightEnabled: e.target.checked })}
                      />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span>Show live search suggestions while typing in Spotlight</span>
                      <input
                        type="checkbox"
                        checked={settings.spotlightSuggestionsEnabled !== false}
                        onChange={(e) => update({ spotlightSuggestionsEnabled: e.target.checked })}
                      />
                    </label>
                  </div>

                  <div className="glass-card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}>
                      Main Tab Direct Shortcuts ({pinned.length}/10 pinned)
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 10 }}>
                      Select up to 10 built-in shortcuts to display directly on the main bar without opening the Shortcuts pill.
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      {allBuiltins.map((b) => {
                        const isPinned = pinned.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              if (isPinned) {
                                update({ pinnedMainShortcuts: pinned.filter((x) => x !== b.id) });
                              } else if (pinned.length < 10) {
                                update({ pinnedMainShortcuts: [...pinned, b.id] });
                              }
                            }}
                            style={{
                              textAlign: 'left',
                              padding: '8px 10px',
                              borderRadius: 9,
                              cursor: 'pointer',
                              border: isPinned ? '1.5px solid var(--accent)' : '1px solid var(--border-subtle)',
                              background: isPinned ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                              color: 'var(--text-primary)'
                            }}
                          >
                            <div style={{ fontSize: 12, fontWeight: 700 }}>
                              {isPinned ? '✓ ' : '+ '}{b.label}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{b.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            {activeSection === 'reset' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Restore theme, glass intensity, wallpaper, text color, toolbar shortcuts, and privacy settings to their original defaults. Your bookmarks and saved passwords will remain safe.
                </div>
                <div>
                  <button type="button" className="pill-btn primary" onClick={handleResetDefaults}>
                    Reset Settings to Default
                  </button>
                </div>
                {resetDone && (
                  <div style={{ fontSize: 12.5, color: 'var(--shield-green)', fontWeight: 600 }}>
                    Settings restored to default.
                  </div>
                )}
              </div>
            )}

            {activeSection === 'extensions' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="glass-card" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, border: '1px solid var(--border-subtle)' }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                      YouTube &amp; YouTube Music Ad-Free Extension
                      <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                        Optional
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Blocks pre-roll/mid-roll video ads, banner promos, and upsell popups on youtube.com and music.youtube.com.
                    </div>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', flexShrink: 0 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: settings.youtubeAdBlockEnabled ? 'var(--shield-green)' : 'var(--text-tertiary)' }}>
                      {settings.youtubeAdBlockEnabled ? 'ON' : 'OFF'}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.youtubeAdBlockEnabled)}
                      onChange={(e) => update({ youtubeAdBlockEnabled: e.target.checked })}
                    />
                  </label>
                </div>

                {[
                  { name: 'Viyana Tracker & Ad Blocker', desc: 'Blocks analytics, pixels, and known tracking domains.', active: settings.trackerBlocking },
                  { name: 'HTTPS-Only Upgrader', desc: 'Automatically upgrades insecure HTTP connections.', active: settings.httpsOnly },
                  { name: 'Distraction Hider & Reader Mode', desc: 'Strips cookie banners and extracts clean articles.', active: true },
                  { name: 'E2E Encrypted Chat (X25519 + AES-256-GCM)', desc: 'Host or join LAN encrypted chat rooms.', active: true }
                ].map((ext) => (
                  <div key={ext.name} className="glass-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{ext.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{ext.desc}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: ext.active ? 'var(--shield-green)' : 'var(--text-tertiary)' }}>
                      {ext.active ? 'ACTIVE' : 'OFF'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeSection === 'about' && (() => {
              const liveUpdate: UpdateStatusState = updateStatus ?? {
                phase: 'idle',
                currentVersion: aboutInfo?.appVersion ?? '2.1.0'
              };
              const isChecking = manualCheckBusy || liveUpdate.phase === 'checking';
              const isDownloading = liveUpdate.phase === 'available' || liveUpdate.phase === 'downloading';
              const isDownloaded = liveUpdate.phase === 'downloaded';
              const isError = liveUpdate.phase === 'error';
              const pct = Math.max(0, Math.min(100, liveUpdate.progressPercent ?? 0));
              const archLabel = aboutInfo?.arch === 'x64' ? '64-bit' : aboutInfo?.arch ?? '64-bit';

              const runUpdateCheck = async () => {
                setManualCheckBusy(true);
                try {
                  await window.safariAPI.checkForUpdates();
                } finally {
                  setManualCheckBusy(false);
                }
              };

              return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 18, fontWeight: 700, paddingLeft: 2 }}>About</div>
                <div className="glass-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <DotBrandIcon size={38} />
                    <div style={{ fontSize: 17, fontWeight: 700 }}>.BROWSER</div>
                  </div>

                  {/* Live Update Status Row */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ marginTop: 2 }}>
                        {isChecking || isDownloading ? (
                          <RefreshCw size={18} className="dot-spin" style={{ color: 'var(--accent)' }} />
                        ) : isError ? (
                          <AlertCircle size={18} style={{ color: '#ff5f57' }} />
                        ) : (
                          <CheckCircle2 size={18} style={{ color: 'var(--shield-green)' }} />
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>
                          {isChecking
                            ? 'Checking for updates...'
                            : isDownloading
                            ? `Updating .BROWSER (${pct}%)`
                            : isDownloaded
                            ? `Restart .BROWSER to apply update (v${liveUpdate.latestVersion ?? ''})`
                            : isError
                            ? `Update check failed${liveUpdate.error ? `: ${liveUpdate.error}` : ''}`
                            : `.BROWSER is up to date`}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          Version {aboutInfo?.appVersion ?? liveUpdate.currentVersion} (Official build) ({archLabel})
                          {aboutInfo?.chromiumVersion ? ` • Chromium ${aboutInfo.chromiumVersion}` : ''}
                        </div>
                        {liveUpdate.checkedAt && !isChecking && !isDownloading && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            Last checked {new Date(liveUpdate.checkedAt).toLocaleTimeString()}
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {isDownloaded ? (
                        <button
                          type="button"
                          className="pill-btn primary"
                          onClick={() => window.safariAPI.installUpdate()}
                        >
                          Restart
                        </button>
                      ) : !isDownloading ? (
                        <button
                          type="button"
                          className="pill-btn primary"
                          disabled={isChecking}
                          onClick={runUpdateCheck}
                        >
                          {isError ? 'Retry' : 'Check for updates'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {isDownloading && (
                    <div
                      style={{
                        width: '100%',
                        height: 6,
                        borderRadius: 999,
                        background: 'var(--border-subtle)',
                        overflow: 'hidden'
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          background: 'var(--accent)',
                          borderRadius: 999,
                          transition: 'width 0.25s ease'
                        }}
                      />
                    </div>
                  )}

                  <div style={{ height: 1, background: 'var(--border-subtle)' }} />

                  {/* Download Updates over metered connections */}
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, cursor: 'pointer' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 500 }}>Download Updates over metered connections</span>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Automatically download updates over metered networks (for example, mobile network) and apply them on browser restart. Charges may apply.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.downloadUpdatesOnMetered)}
                      onChange={(e) => update({ downloadUpdatesOnMetered: e.target.checked })}
                    />
                  </label>

                  <div style={{ height: 1, background: 'var(--border-subtle)' }} />

                  {/* Update when idle */}
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, cursor: 'pointer' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 500 }}>Update when idle</span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '1px 7px',
                            borderRadius: 999,
                            background: 'var(--border-subtle)',
                            color: 'var(--text-secondary)'
                          }}
                        >
                          Preview
                        </span>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Automatically restart .BROWSER to apply updates while you&apos;re away. .BROWSER will restore your tabs.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.updateWhenIdle)}
                      onChange={(e) => update({ updateWhenIdle: e.target.checked })}
                    />
                  </label>

                  <div style={{ height: 1, background: 'var(--border-subtle)' }} />

                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, cursor: 'pointer' }}>
                    <span>Automatically check for browser updates</span>
                    <input
                      type="checkbox"
                      checked={settings.autoCheckUpdates}
                      onChange={(e) => update({ autoCheckUpdates: e.target.checked })}
                    />
                  </label>
                </div>

                <div style={{ fontSize: 12, color: 'var(--text-secondary)', paddingLeft: 2, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div>This browser is made possible by the Chromium open source project and other open source software.</div>
                  <div>Zetelium • Author: vicky • © 2026 Zetelium. All rights reserved.</div>
                </div>

                {/* Separate Chromium Engine Version Check */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>Chromium Engine</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Current: Chromium {aboutInfo?.chromiumVersion ?? '...'} (Electron {aboutInfo?.electronVersion ?? '...'})
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Bundled inside .BROWSER Desktop (updates via app releases)
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="pill-btn"
                        disabled={chromiumCheckBusy || chromiumUpdating}
                        onClick={async () => {
                          setChromiumCheckBusy(true);
                          setChromiumCheckStatus('Checking Chromium version...');
                          try {
                            const res = await window.safariAPI.checkChromiumUpdates();
                            if (res.error) {
                              setChromiumUpdateAvailable(false);
                              setChromiumCheckStatus(`Check failed: ${res.error}`);
                            } else if (res.upToDate) {
                              setChromiumUpdateAvailable(false);
                              setChromiumCheckStatus(`Chromium ${res.currentChromium} is up to date (Checked ${new Date(res.checkedAt).toLocaleTimeString()})`);
                            } else {
                              setChromiumUpdateAvailable(true);
                              setChromiumLatestLabel(`Chromium ${res.latestChromium}`);
                              setChromiumCheckStatus(`Newer engine available: Chromium ${res.latestChromium} (Latest Electron ${res.latestElectron})`);
                            }
                          } finally {
                            setChromiumCheckBusy(false);
                          }
                        }}
                      >
                        {chromiumCheckBusy ? 'Checking...' : 'Check Chromium Version'}
                      </button>
                      {updateStatus?.phase === 'downloaded' ? (
                        <button
                          type="button"
                          className="pill-btn primary"
                          onClick={() => window.safariAPI.installUpdate()}
                        >
                          Restart &amp; Update
                        </button>
                      ) : updateStatus?.phase === 'available' || updateStatus?.phase === 'downloading' ? (
                        <button
                          type="button"
                          className="pill-btn primary"
                          disabled
                        >
                          Updating ({Math.max(0, Math.min(100, updateStatus.progressPercent ?? 0))}%)...
                        </button>
                      ) : chromiumUpdateAvailable ? (
                        <button
                          type="button"
                          className="pill-btn primary"
                          disabled={chromiumUpdating || chromiumCheckBusy}
                          onClick={async () => {
                            setChromiumUpdating(true);
                            setChromiumCheckStatus(`Checking for .BROWSER release with ${chromiumLatestLabel || 'updated Chromium'}...`);
                            try {
                              const res = await window.safariAPI.checkForUpdates();
                              if (res.upToDate) {
                                setChromiumCheckStatus(
                                  `No newer .BROWSER release published yet for ${chromiumLatestLabel || 'this Chromium version'}. You are on the latest release (v${aboutInfo?.appVersion ?? res.latestVersion ?? ''}).`
                                );
                              } else {
                                setChromiumCheckStatus(
                                  `Downloading .BROWSER v${res.latestVersion} update (includes latest bundled engine)...`
                                );
                              }
                            } catch (err: any) {
                              setChromiumCheckStatus(`Update failed: ${err?.message || 'Unable to check for updates'}`);
                            } finally {
                              setChromiumUpdating(false);
                            }
                          }}
                        >
                          {chromiumUpdating ? 'Checking...' : 'Update Chromium'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {chromiumCheckStatus && (
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                      {chromiumCheckStatus}
                    </div>
                  )}
                </div>

                {/* Mandatory Technical & Engine Details */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Mandatory Build &amp; Engine Details</div>
                  <div><strong>UI Engine:</strong> Viyana Glass UI (React 19 + TypeScript)</div>
                  <div><strong>Rendering Engine:</strong> Chromium {aboutInfo?.chromiumVersion ?? '...'}</div>
                  <div><strong>Runtime:</strong> Electron {aboutInfo?.electronVersion ?? '...'} • Node.js {aboutInfo?.nodeVersion ?? '...'} • V8 {aboutInfo?.v8Version ?? '...'}</div>
                  <div><strong>Platform / Architecture:</strong> {aboutInfo ? `${aboutInfo.platform} (${aboutInfo.arch})` : '...'}</div>
                  <div><strong>Security &amp; Crypto:</strong> Sandboxed WebContentsView • X25519 + AES-256-GCM • OS Keyring SafeStorage</div>
                </div>

                {/* Legal & Compliance (Planned) */}
                <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>Legal &amp; Compliance (Upcoming)</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>Terms of Use</span>
                    <span>Scheduled</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>Privacy Statement</span>
                    <span>Scheduled</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>Services Agreement</span>
                    <span>Scheduled</span>
                  </div>
                </div>
              </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};
