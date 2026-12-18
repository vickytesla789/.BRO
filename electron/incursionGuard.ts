import { IncursionCategory, IncursionRequestRecord, TabIncursionState } from '../shared/types';

export interface NetworkIncursionMatch {
  category: IncursionCategory;
  reason: string;
  action: 'blocked' | 'flagged';
  severity: 'critical' | 'warning';
}

const POPUP_AD_DOMAINS = [
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'adsterra.com',
  'clickadu.com',
  'exoclick.com',
  'juicyads.com',
  'hilltopads.net',
  'revcontent.com',
  'mgid.com',
  'zedo.com',
  'adblade.com',
  'bidvertiser.com',
  'adf.ly',
  'linkvertise.com',
  'ouo.io',
  'bc.vc',
  'shorte.st'
];

const MALICIOUS_SCRIPT_KEYWORDS = [
  'coinhive',
  'cryptoloot',
  'webminer',
  'monero-miner',
  'deepminer',
  'jsecoin',
  'keylogger',
  'formjack',
  'magecart',
  'stealer'
];

const DATA_EXFIL_URL_KEYWORDS = [
  'exfil',
  'keylog',
  'steal',
  'cred-harvest',
  'dump-cookie',
  'session-hijack',
  'seedphrase',
  'privatekey'
];

const SENSITIVE_QUERY_KEYS = ['cookie=', 'token=', 'passwd=', 'password=', 'cvv=', 'ssn=', 'auth_token='];

const SUSPICIOUS_TLDS = ['.tk', '.ml', '.ga', '.cf', '.gq', '.buzz', '.work', '.click', '.top'];

export function isPopupAdDomain(hostname: string): boolean {
  const clean = hostname.toLowerCase();
  return POPUP_AD_DOMAINS.some((d) => clean === d || clean.endsWith(`.${d}`));
}

function getRootDomain(hostname: string): string {
  const parts = hostname.toLowerCase().replace(/^www\./, '').split('.');
  if (parts.length <= 2) return parts.join('.');
  return `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
}

export function analyzeNetworkIncursion(details: {
  url: string;
  hostname: string;
  method: string;
  resourceType: string;
  referrer?: string;
}): NetworkIncursionMatch | null {
  const { url, hostname, method, resourceType, referrer } = details;
  const lowerUrl = url.toLowerCase();
  const cleanHost = hostname.toLowerCase().replace(/^www\./, '');

  let refHost = '';
  if (referrer) {
    try {
      refHost = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      refHost = '';
    }
  }
  const isCrossOrigin = Boolean(refHost && getRootDomain(refHost) !== getRootDomain(cleanHost));

  // 1. Popup / Aggressive Ad Spammer network
  if (isPopupAdDomain(cleanHost)) {
    return {
      category: 'spammer',
      reason: `Blocked aggressive ad/popup network (${cleanHost})`,
      action: 'blocked',
      severity: 'warning'
    };
  }

  // 2. Cryptominer / Keylogger / Hacker script patterns
  if (MALICIOUS_SCRIPT_KEYWORDS.some((kw) => lowerUrl.includes(kw))) {
    return {
      category: 'hacker',
      reason: `Blocked suspected malicious/keylogger/miner payload on ${cleanHost}`,
      action: 'blocked',
      severity: 'critical'
    };
  }

  // 3. Data Leak / Exfiltration patterns
  if (DATA_EXFIL_URL_KEYWORDS.some((kw) => lowerUrl.includes(kw))) {
    return {
      category: 'data-leak',
      reason: `Blocked suspected data exfiltration endpoint (${cleanHost})`,
      action: 'blocked',
      severity: 'critical'
    };
  }

  if (
    isCrossOrigin &&
    (method === 'POST' || method === 'PUT' || resourceType === 'ping') &&
    SENSITIVE_QUERY_KEYS.some((k) => lowerUrl.includes(k))
  ) {
    return {
      category: 'data-leak',
      reason: `Cross-origin ${method} / beacon leaking sensitive parameters to ${cleanHost}`,
      action: 'blocked',
      severity: 'critical'
    };
  }

  // 4. Cross-origin raw IP or Punycode script/subFrame/XHR load
  if (isCrossOrigin && (resourceType === 'script' || resourceType === 'xhr' || resourceType === 'subFrame')) {
    if (cleanHost.includes('xn--')) {
      return {
        category: 'hacker',
        reason: `Cross-origin Punycode (IDN lookalike) ${resourceType} request to ${cleanHost}`,
        action: 'flagged',
        severity: 'critical'
      };
    }
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanHost)) {
      return {
        category: 'hacker',
        reason: `Cross-origin ${resourceType} request to raw IP address (${cleanHost})`,
        action: 'flagged',
        severity: 'warning'
      };
    }
    if (
      (resourceType === 'script' || resourceType === 'subFrame') &&
      SUSPICIOUS_TLDS.some((tld) => cleanHost.endsWith(tld))
    ) {
      return {
        category: 'hacker',
        reason: `Cross-origin ${resourceType} loaded from high-risk TLD (${cleanHost})`,
        action: 'flagged',
        severity: 'warning'
      };
    }
  }

  return null;
}

export const AD_GHOST_CSS = `
  ins.adsbygoogle,
  [id^="google_ads_"],
  [id^="div-gpt-ad"],
  [data-ad-slot],
  [data-ad-client],
  [data-google-query-id],
  iframe[src*="doubleclick.net"],
  iframe[src*="googlesyndication.com"],
  iframe[src*="adnxs.com"],
  iframe[src*="taboola.com"],
  iframe[src*="outbrain.com"],
  iframe[src*="mgid.com"],
  iframe[src*="popads.net"],
  .ad-banner:not(main):not(article),
  .ad-slot:not(main):not(article),
  .ad-container:not(main):not(article),
  [class*="sponsored-ad"]:not(main):not(article) {
    display: none !important;
    visibility: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
    height: 0 !important;
    min-height: 0 !important;
    max-height: 0 !important;
    overflow: hidden !important;
  }
`;

/**
 * Returns a lightweight, throttled DOM script that:
 * 1) Ghosts ad banners/popups without disturbing <main>/<article>/<video> content
 * 2) Escapes "click/watch to continue" & anti-adblock overlays + clickjacking shields
 * 3) Detects DOM-level cross-origin credential/payment exfiltration attempts
 */
export function getIncursionAndAdGhostScript(options: {
  adGhostEnabled: boolean;
  incursionShieldEnabled: boolean;
  forceGateEscape?: boolean;
}): string {
  const { adGhostEnabled, incursionShieldEnabled, forceGateEscape = false } = options;
  return `(() => {
    if (window.__retinaIncursionGuardInstalled && !${forceGateEscape}) {
      if (window.__retinaRunGuardPass) window.__retinaRunGuardPass(${forceGateEscape});
      return;
    }
    window.__retinaIncursionGuardInstalled = true;

    const AD_GHOST = ${adGhostEnabled};
    const SHIELD = ${incursionShieldEnabled};
    const AD_SELECTORS = [
      'ins.adsbygoogle',
      '[id^="google_ads_"]',
      '[id^="div-gpt-ad"]',
      '[data-ad-slot]',
      '[data-ad-client]',
      'iframe[src*="doubleclick.net"]',
      'iframe[src*="googlesyndication.com"]',
      'iframe[src*="adnxs.com"]',
      'iframe[src*="taboola.com"]',
      'iframe[src*="outbrain.com"]',
      'iframe[src*="mgid.com"]',
      '.ad-banner',
      '.ad-slot',
      '.ad-container',
      '[class*="sticky-ad"]',
      '[id*="sticky-ad"]',
      '[class*="popup-ad"]',
      '[id*="popup-ad"]'
    ];

    const GATE_REGEX = /click\\s*(here\\s*)?to\\s*continue|watch\\s*(an?\\s*)?(ad|video)\\s*to\\s*continue|please\\s*wait\\s*\\d+\\s*sec|skip\\s*ad\\s*to\\s*continue|disable\\s*(your\\s*)?ad\\s*block|ad\\s*blocker\\s*detected|unlock\\s*(this\\s*)?(content|link|download)|continue\\s*after\\s*ad/i;

    function isProtectedContent(el) {
      if (!el || !el.tagName) return true;
      const tag = el.tagName.toLowerCase();
      if (tag === 'html' || tag === 'body' || tag === 'main' || tag === 'article' || tag === 'header' || tag === 'nav' || tag === 'video') return true;
      if (tag.startsWith('ytd-') || el.id === 'movie_player') return true;
      if (el.querySelector && (el.querySelector('input[type="password"]') || el.querySelector('main, article, video'))) {
        return true;
      }
      return false;
    }

    function ghostElement(el) {
      if (!el || el.dataset.__retinaGhosted === '1') return false;
      if (isProtectedContent(el)) return false;
      el.dataset.__retinaGhosted = '1';
      el.style.setProperty('display', 'none', 'important');
      el.style.setProperty('visibility', 'hidden', 'important');
      el.style.setProperty('pointer-events', 'none', 'important');
      return true;
    }

    function runPass(forceEscape) {
      let ghostedNow = 0;
      let escapedNow = 0;

      if (AD_GHOST) {
        try {
          for (const sel of AD_SELECTORS) {
            const nodes = document.querySelectorAll(sel);
            for (let i = 0; i < nodes.length; i++) {
              if (ghostElement(nodes[i])) ghostedNow++;
            }
          }
        } catch {}

        // Detect & escape "click/watch to continue" gates, anti-adblock modals, and invisible clickjack shields
        try {
          const vw = window.innerWidth || 1024;
          const vh = window.innerHeight || 768;
          const candidates = document.querySelectorAll('div, section, aside, dialog');
          const limit = Math.min(candidates.length, 450);
          for (let i = 0; i < limit; i++) {
            const el = candidates[i];
            if (!el || el.dataset.__retinaGhosted === '1' || isProtectedContent(el)) continue;
            const cs = window.getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const pos = cs.position;
            const z = parseInt(cs.zIndex || '0', 10) || 0;
            if ((pos === 'fixed' || pos === 'sticky' || pos === 'absolute') && z >= 500) {
              const rect = el.getBoundingClientRect();
              const coversViewport = rect.width >= vw * 0.45 && rect.height >= vh * 0.35;
              if (!coversViewport) continue;

              // 1. Invisible full-screen clickjacking ad overlay
              const op = parseFloat(cs.opacity || '1');
              const bg = cs.backgroundColor || '';
              const isInvisibleShield =
                (op === 0 || (bg.includes('rgba') && bg.endsWith(', 0)'))) &&
                (el.innerText || '').trim().length < 20 &&
                !el.querySelector('input, video, canvas');
              if (isInvisibleShield) {
                if (ghostElement(el)) escapedNow++;
                continue;
              }

              // 2. "Click / Watch to continue" or Adblock gate overlay
              const text = (el.innerText || '').slice(0, 600);
              if (GATE_REGEX.test(text) || (forceEscape && z >= 999 && rect.width >= vw * 0.75 && rect.height >= vh * 0.75)) {
                if (ghostElement(el)) escapedNow++;
              }
            }
          }

          if (escapedNow > 0 || forceEscape) {
            // Restore scroll lock & unblur content
            if (document.documentElement) {
              document.documentElement.style.setProperty('overflow', 'auto', 'important');
              document.documentElement.style.setProperty('filter', 'none', 'important');
            }
            if (document.body) {
              document.body.style.setProperty('overflow', 'auto', 'important');
              document.body.style.setProperty('position', 'static', 'important');
              document.body.style.setProperty('filter', 'none', 'important');
            }
            const blurred = document.querySelectorAll('[style*="blur("]');
            for (let i = 0; i < blurred.length; i++) {
              blurred[i].style.setProperty('filter', 'none', 'important');
            }
          }
        } catch {}
      }

      if (SHIELD && !window.__retinaDomThreatReported) {
        try {
          const sensitiveForms = document.querySelectorAll('form[action]');
          for (let i = 0; i < sensitiveForms.length; i++) {
            const form = sensitiveForms[i];
            const hasCreds = Boolean(form.querySelector('input[type="password"], input[autocomplete*="cc-" i], input[name*="card" i], input[name*="cvv" i]'));
            if (!hasCreds) continue;
            const actionUrl = new URL(form.getAttribute('action') || '', location.href);
            if (actionUrl.hostname && actionUrl.hostname !== location.hostname) {
              window.__retinaDomThreatReported = true;
              console.log('__RETINA_INCURSION__:' + JSON.stringify({
                type: 'dom-threat',
                category: 'data-leak',
                url: actionUrl.href,
                hostname: actionUrl.hostname,
                method: (form.getAttribute('method') || 'POST').toUpperCase(),
                resourceType: 'form',
                reason: 'Credential or payment form submits data to external domain (' + actionUrl.hostname + ')'
              }));
              break;
            }
          }
        } catch {}
      }

      if (ghostedNow > 0) {
        console.log('__RETINA_INCURSION__:' + JSON.stringify({ type: 'ad-ghost', count: ghostedNow }));
      }
      if (escapedNow > 0) {
        console.log('__RETINA_INCURSION__:' + JSON.stringify({ type: 'ad-gate', count: escapedNow }));
      }
    }

    window.__retinaRunGuardPass = runPass;
    runPass(${forceGateEscape});

    // Throttled MutationObserver so dynamic popup ads / gates are ghosted without hurting performance
    if (AD_GHOST && document.body && !window.__retinaGuardObserver) {
      let timer = null;
      const obs = new MutationObserver(() => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          runPass(false);
        }, 450);
      });
      obs.observe(document.body, { childList: true, subtree: true });
      window.__retinaGuardObserver = obs;
    }
  })();`;
}

export function buildInitialIncursionState(tabId: string, hostname: string): TabIncursionState {
  return {
    tabId,
    hostname,
    level: 'info',
    category: 'ad-burst',
    title: 'Incursion Shield Active',
    summary: '',
    requests: [],
    adsGhosted: 0,
    popupsBlocked: 0,
    adGatesEscaped: 0,
    popupDismissed: false,
    adAlertDismissed: false,
    updatedAt: Date.now()
  };
}

export function recordIncursionRequest(
  current: TabIncursionState | undefined,
  tabId: string,
  pageHostname: string,
  record: Omit<IncursionRequestRecord, 'id' | 'timestamp'> & { severity?: 'critical' | 'warning' }
): TabIncursionState {
  const base = current ?? buildInitialIncursionState(tabId, pageHostname);
  const entry: IncursionRequestRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    url: record.url,
    hostname: record.hostname,
    method: record.method,
    resourceType: record.resourceType,
    category: record.category,
    reason: record.reason,
    action: record.action
  };

  // Deduplicate identical url+reason within 3 seconds to avoid flooding
  const recentDup = base.requests.find(
    (r) => r.url === entry.url && r.reason === entry.reason && entry.timestamp - r.timestamp < 3000
  );
  const nextRequests = recentDup ? base.requests : [entry, ...base.requests].slice(0, 60);

  const isCritical = record.severity === 'critical' || record.category === 'data-leak' || record.category === 'hacker';
  const nextLevel: TabIncursionState['level'] =
    base.level === 'critical' || isCritical ? 'critical' : 'warning';

  const nextCategory: IncursionCategory =
    base.level === 'critical' && !isCritical ? base.category : record.category;

  const titleByCategory: Record<IncursionCategory, string> = {
    'data-leak': 'Incursion Alert: Data Leak / Stealer Attempt',
    hacker: 'Incursion Alert: Malicious / Hacker Activity',
    spammer: 'Incursion Alert: Spammer / Popup Threat',
    'ad-burst': 'Ad Alert: Multiple Ads Intercepted',
    'ad-gate': 'Ad Gate Escaped'
  };

  return {
    ...base,
    hostname: base.hostname || pageHostname,
    level: nextLevel,
    category: nextCategory,
    title: titleByCategory[nextCategory],
    summary: record.reason,
    requests: nextRequests,
    popupDismissed: isCritical ? false : base.popupDismissed,
    updatedAt: Date.now()
  };
}
