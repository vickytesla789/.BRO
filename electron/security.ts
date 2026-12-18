import { Session } from 'electron';
import { BrowserSettings, IncursionCategory, SitePermissionEntry } from '../shared/types';
import { analyzeNetworkIncursion } from './incursionGuard';
import { isYouTubeAdRequest } from './youtubeAdBlocker';

// Curated high-confidence tracker, telemetry, and ad-network domains
const TRACKER_DOMAINS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'google-analytics.com',
  'googletagmanager.com',
  'googletagservices.com',
  'facebook.net',
  'connect.facebook.net',
  'pixel.facebook.com',
  'analytics.twitter.com',
  'ads-twitter.com',
  'adservice.google.com',
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'mixpanel.com',
  'segment.io',
  'segment.com',
  'amplitude.com',
  'fullstory.com',
  'clarity.ms',
  'criteo.com',
  'outbrain.com',
  'taboola.com',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'adnxs.com',
  'amazon-adsystem.com',
  'moatads.com',
  'omtrdc.net',
  'demdex.net',
  'krxd.net',
  'bluekai.com',
  'bounceexchange.com',
  'branch.io',
  'appsflyer.com',
  'adjust.com',
  'sentry.io'
];

const configuredSessions = new WeakSet<Session>();

const TRACKER_DOMAIN_SET = new Set(TRACKER_DOMAINS);
const BASIC_TRACKER_SET = new Set(['scorecardresearch.com', 'hotjar.com', 'fullstory.com']);

function extractHostname(rawUrl: string): string | null {
  const schemeIdx = rawUrl.indexOf('://');
  if (schemeIdx === -1) return null;
  let start = schemeIdx + 3;
  if (rawUrl[start] === '[') return null; // IPv6 fallback not needed for tracker list
  const atIdx = rawUrl.indexOf('@', start);
  const slashIdx = rawUrl.indexOf('/', start);
  if (atIdx !== -1 && (slashIdx === -1 || atIdx < slashIdx)) start = atIdx + 1;
  let end = rawUrl.length;
  for (let i = start; i < end; i++) {
    const ch = rawUrl.charCodeAt(i);
    if (ch === 47 || ch === 58 || ch === 63 || ch === 35) { // / : ? #
      end = i;
      break;
    }
  }
  return end > start ? rawUrl.slice(start, end).toLowerCase() : null;
}

export function isTrackerDomain(hostname: string): string | null {
  let cur = hostname;
  while (cur) {
    if (TRACKER_DOMAIN_SET.has(cur)) return cur;
    const dot = cur.indexOf('.');
    if (dot === -1) break;
    cur = cur.slice(dot + 1);
  }
  return null;
}

function isLocalhost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname.endsWith('.local')
  );
}

export interface SecurityHooks {
  getSettings: () => BrowserSettings;
  getSitePermissions: (origin: string) => SitePermissionEntry | undefined;
  hasVisitedDomain: (hostname: string) => boolean;
  onTrackerBlocked: (webContentsId: number | undefined, domain: string) => void;
  onHttpsUpgrade: () => void;
  onIncursionDetected?: (
    webContentsId: number | undefined,
    payload: {
      url: string;
      hostname: string;
      method: string;
      resourceType: string;
      category: IncursionCategory;
      reason: string;
      action: 'blocked' | 'flagged';
      severity: 'critical' | 'warning';
    }
  ) => void;
}

export function attachSessionSecurity(targetSession: Session, hooks: SecurityHooks): void {
  if (configuredSessions.has(targetSession)) return;
  configuredSessions.add(targetSession);

  const checkSitePermission = (requestingUrl: string, permission: string): boolean => {
    if (permission === 'fullscreen' || permission === 'clipboard-sanitized-write') return true;
    try {
      const origin = new URL(requestingUrl).origin;
      const entry = hooks.getSitePermissions(origin);
      if (!entry) return false;
      if (permission === 'media' || permission === 'mediaKeySystem') return Boolean(entry.media);
      if (permission === 'geolocation') return Boolean(entry.geolocation);
      if (permission === 'notifications') return Boolean(entry.notifications);
      return false;
    } catch {
      return false;
    }
  };

  targetSession.setPermissionRequestHandler((webContents, permission, callback) => {
    try {
      const url = webContents && !webContents.isDestroyed() ? webContents.getURL() : '';
      callback(checkSitePermission(url, permission));
    } catch {
      callback(false);
    }
  });

  targetSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    try {
      const url = requestingOrigin || (webContents && !webContents.isDestroyed() ? webContents.getURL() : '') || '';
      return checkSitePermission(url, permission);
    } catch {
      return false;
    }
  });

  // Tracker blocking + HTTPS-Only upgrade
  targetSession.webRequest.onBeforeRequest((details, callback) => {
    try {
      const settings = hooks.getSettings();
      const urlStr = details.url;

      // Never interfere with internal or non-HTTP(S) URLs
      if (!urlStr.startsWith('http://') && !urlStr.startsWith('https://')) {
        callback({});
        return;
      }

      const hostname = extractHostname(urlStr);
      if (!hostname) {
        callback({});
        return;
      }

    // 0. Family Safety Filter on mainFrame navigation
    if (settings.familySafetyMode !== 'off' && details.resourceType === 'mainFrame') {
      const blockedKeywords = ['pornhub', 'xvideos', 'xnxx', 'onlyfans', 'bet365', 'gambling'];
      if (blockedKeywords.some((kw) => hostname.includes(kw))) {
        callback({ cancel: true });
        return;
      }
    }

    // 1. Tracker Blocking (only for subresources, respecting per-site override & level)
    let siteAllowsTrackers = false;
    if (details.referrer) {
      try {
        const refOrigin = new URL(details.referrer).origin;
        siteAllowsTrackers = Boolean(hooks.getSitePermissions(refOrigin)?.disableTrackerBlocking);
      } catch {
        // Ignore invalid referrer
      }
    }
    if (settings.trackerBlocking && !siteAllowsTrackers && details.resourceType !== 'mainFrame') {
      const matchedTracker = isTrackerDomain(hostname);
      let shouldBlock = false;
      if (matchedTracker) {
        if (settings.trackingPreventionLevel === 'basic') {
          shouldBlock = BASIC_TRACKER_SET.has(matchedTracker);
        } else if (settings.trackingPreventionLevel === 'balanced') {
          shouldBlock = !hooks.hasVisitedDomain(matchedTracker);
        } else {
          // strict: blocks majority of trackers from all sites
          shouldBlock = true;
        }
      }
      if (shouldBlock && matchedTracker) {
        hooks.onTrackerBlocked(details.webContentsId, matchedTracker);
        callback({ cancel: true });
        return;
      }
    }

    // 1b. Optional YouTube & YouTube Music Ad-Free Extension
    if (settings.youtubeAdBlockEnabled && details.resourceType !== 'mainFrame') {
      if (isYouTubeAdRequest(urlStr, hostname, details.referrer)) {
        hooks.onTrackerBlocked(details.webContentsId, hostname);
        callback({ cancel: true });
        return;
      }
    }

    // 2. HTTPS-Only Mode for external mainFrame navigations
    if (settings.httpsOnly && details.resourceType === 'mainFrame' && urlStr.startsWith('http://') && !isLocalhost(hostname)) {
      const upgraded = 'https://' + urlStr.slice('http://'.length);
      hooks.onHttpsUpgrade();
      callback({ redirectURL: upgraded });
      return;
    }

    callback({});
    } catch {
      callback({});
    }
  });

  // Enforce privacy headers (and use Firefox UA on accounts.google.com to avoid Electron blocks)
  targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
    try {
      const urlStr = details.url || '';
      if (!urlStr.startsWith('http://') && !urlStr.startsWith('https://')) {
        callback({});
        return;
      }
      const settings = hooks.getSettings();
      const hostname = extractHostname(urlStr) || '';
      const refHost = details.referrer ? extractHostname(details.referrer) || '' : '';
      const isGoogleAuth =
        hostname === 'accounts.google.com' ||
        hostname === 'accounts.youtube.com' ||
        refHost === 'accounts.google.com';
      const hasXrw =
        'X-Requested-With' in details.requestHeaders ||
        'x-requested-with' in details.requestHeaders;
      const isStrictSub =
        settings.trackingPreventionLevel === 'strict' &&
        details.resourceType !== 'mainFrame' &&
        !(
          isGoogleAuth ||
          hostname === 'mail.google.com' ||
          hostname.endsWith('.google.com') ||
          hostname === 'gstatic.com' ||
          hostname.endsWith('.gstatic.com') ||
          hostname === 'appleid.apple.com' ||
          hostname === 'login.microsoftonline.com'
        );

      if (!isGoogleAuth && !hasXrw && !settings.sendDoNotTrack && !isStrictSub) {
        callback({});
        return;
      }

      const headers = { ...details.requestHeaders };
      if (hasXrw) {
        delete headers['X-Requested-With'];
        delete headers['x-requested-with'];
      }

      if (isGoogleAuth) {
        headers['User-Agent'] =
          process.platform === 'darwin'
            ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:136.0) Gecko/20100101 Firefox/136.0'
            : process.platform === 'linux'
              ? 'Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0'
              : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0';
        for (const key of Object.keys(headers)) {
          if (key.toLowerCase().startsWith('sec-ch-ua')) {
            delete headers[key];
          }
        }
      }

      if (settings.sendDoNotTrack) {
        headers['DNT'] = '1';
        headers['Sec-GPC'] = '1';
      }

      if (isStrictSub) {
        delete headers['Referer'];
        delete headers['referer'];
      }
      callback({ requestHeaders: headers });
    } catch {
      callback({});
    }
  });
}

const PROTECTED_BRANDS = [
  'google.com',
  'paypal.com',
  'apple.com',
  'microsoft.com',
  'amazon.com',
  'facebook.com',
  'netflix.com',
  'github.com',
  'instagram.com',
  'whatsapp.com',
  'chase.com',
  'bankofamerica.com'
];

const SUSPICIOUS_TLDS = ['.tk', '.ml', '.ga', '.cf', '.gq', '.xyz', '.top', '.click', '.buzz', '.work'];
const PHISHING_KEYWORDS = ['verify', 'secure-login', 'account-update', 'wallet-connect', 'signin-auth', 'billing-confirm'];

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[b.length];
}

export interface RiskAnalysisResult {
  level: 'none' | 'medium' | 'high';
  hostname: string;
  reasons: string[];
}

export function analyzeUrlRisk(
  rawUrl: string,
  blockedDomains: string[],
  redirectCount = 0
): RiskAnalysisResult {
  const hostname = extractHostname(rawUrl);
  if (!hostname || isLocalhost(hostname)) {
    return { level: 'none', hostname: hostname || '', reasons: [] };
  }

  const reasons: string[] = [];
  let level: 'none' | 'medium' | 'high' = 'none';
  const cleanHost = hostname.replace(/^www\./, '');

  // 1. User-blocked domains
  if (blockedDomains.some((b) => cleanHost === b || cleanHost.endsWith(`.${b}`))) {
    reasons.push('Domain is on your profile blocked list.');
    level = 'high';
  }

  // 2. Punycode / IDN homograph
  if (cleanHost.includes('xn--')) {
    reasons.push('Internationalized (Punycode) domain may be a lookalike address.');
    level = 'high';
  }

  // 3. Raw IP address host (non-localhost)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanHost)) {
    reasons.push('Site uses a raw IP address instead of a verified domain.');
    level = level === 'high' ? 'high' : 'medium';
  }

  // 4. Excessive subdomains
  if (cleanHost.split('.').length >= 5) {
    reasons.push('Unusually deep subdomain chain.');
    level = level === 'high' ? 'high' : 'medium';
  }

  // 5. Typosquatting / lookalike brand checks
  const parts = cleanHost.split('.');
  const regDomain = parts.length >= 2 ? `${parts[parts.length - 2]}.${parts[parts.length - 1]}` : cleanHost;
  const regLabel = parts.length >= 2 ? parts[parts.length - 2] : cleanHost;
  for (const brand of PROTECTED_BRANDS) {
    if (cleanHost === brand || cleanHost.endsWith(`.${brand}`)) break;
    const brandLabel = brand.split('.')[0];
    if (levenshtein(regDomain, brand) === 1 || levenshtein(regLabel, brandLabel) === 1) {
      reasons.push(`Domain closely mimics ${brand} (possible typosquatting).`);
      level = 'high';
      break;
    }
    if (cleanHost.includes(brandLabel) && SUSPICIOUS_TLDS.some((tld) => cleanHost.endsWith(tld))) {
      reasons.push(`Contains "${brandLabel}" on a high-risk domain extension.`);
      level = 'high';
      break;
    }
  }

  // 6. Phishing URL keywords
  const lowerUrl = rawUrl.toLowerCase();
  if (PHISHING_KEYWORDS.some((kw) => lowerUrl.includes(kw)) && SUSPICIOUS_TLDS.some((tld) => cleanHost.endsWith(tld))) {
    reasons.push('URL combines credential-verification keywords with a high-risk domain.');
    level = 'high';
  }

  // 7. Suspicious redirect chain
  if (redirectCount >= 3) {
    reasons.push(`Multiple redirects detected (${redirectCount} hops).`);
    level = level === 'high' ? 'high' : 'medium';
  }

  return { level, hostname: cleanHost, reasons };
}

export function analyzePostLoadDomRisk(
  rawUrl: string,
  domSignals: { hasPasswordInput: boolean; hasPaymentInput: boolean; formActionCrossOrigin: boolean }
): RiskAnalysisResult {
  const hostname = extractHostname(rawUrl) || '';
  if (!hostname || isLocalhost(hostname)) {
    return { level: 'none', hostname, reasons: [] };
  }
  const reasons: string[] = [];
  let level: 'none' | 'medium' | 'high' = 'none';
  const isHttps = rawUrl.startsWith('https://');

  if (!isHttps && (domSignals.hasPasswordInput || domSignals.hasPaymentInput)) {
    reasons.push('Insecure non-HTTPS page is asking for a password or payment details.');
    level = 'high';
  } else if (domSignals.formActionCrossOrigin && (domSignals.hasPasswordInput || domSignals.hasPaymentInput)) {
    reasons.push('Login or payment form submits credentials to a different domain.');
    level = 'medium';
  }

  return { level, hostname: hostname.replace(/^www\./, ''), reasons };
}
