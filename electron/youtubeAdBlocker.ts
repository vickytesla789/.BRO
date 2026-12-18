export function isYouTubeHost(hostname: string): boolean {
  const clean = hostname.toLowerCase();
  return (
    clean === 'youtube.com' ||
    clean === 'www.youtube.com' ||
    clean === 'm.youtube.com' ||
    clean === 'music.youtube.com' ||
    clean === 'youtu.be'
  );
}

export function isYouTubeAdRequest(url: string, hostname: string, referrer?: string): boolean {
  const refHost = (() => {
    if (!referrer) return '';
    try {
      return new URL(referrer).hostname.toLowerCase();
    } catch {
      return '';
    }
  })();

  if (!isYouTubeHost(refHost) && !isYouTubeHost(hostname)) {
    return false;
  }

  const lower = url.toLowerCase();
  const cleanHost = hostname.toLowerCase();

  // Never block actual video/audio streams or player API
  if (cleanHost.endsWith('googlevideo.com') || lower.includes('/youtubei/v1/player')) {
    return false;
  }

  if (
    cleanHost === 'doubleclick.net' ||
    cleanHost.endsWith('.doubleclick.net') ||
    cleanHost === 'googlesyndication.com' ||
    cleanHost.endsWith('.googlesyndication.com') ||
    cleanHost === 'googleadservices.com' ||
    cleanHost.endsWith('.googleadservices.com') ||
    cleanHost === 'adservice.google.com'
  ) {
    return true;
  }

  return (
    lower.includes('/pagead/') ||
    lower.includes('/api/stats/ads') ||
    lower.includes('/get_midroll_info') ||
    lower.includes('/ptracking') ||
    lower.includes('ad_break') ||
    lower.includes('adunit=')
  );
}

export const YOUTUBE_AD_CSS = `
  ytd-ad-slot-renderer,
  ytd-banner-promo-renderer,
  ytd-statement-banner-renderer,
  ytd-in-feed-ad-layout-renderer,
  ytd-display-ad-renderer,
  ytd-promoted-sparkles-web-renderer,
  ytd-promoted-sparkles-text-search-renderer,
  ytd-companion-slot-renderer,
  ytd-action-companion-ad-renderer,
  ytd-merch-shelf-renderer,
  #masthead-ad,
  #player-ads,
  .ytp-ad-overlay-container,
  .ytp-ad-message-container,
  .ytp-ad-player-overlay,
  .ytp-ad-player-overlay-layout,
  .ytp-ad-module,
  .ytp-ad-overlay-slot,
  .ytp-ad-text,
  .ytp-ad-preview-container,
  .ytp-ad-badge,
  .ytp-ad-info-dialog-container,
  .ytp-ad-visit-advertiser-button,
  .ytp-ad-action-interstitial,
  .ytp-ad-image-overlay,
  .ytp-ad-persistent-progress-bar-container,
  .ytp-skip-ad-button,
  .ytp-ad-skip-button,
  .ytp-ad-skip-button-modern,
  .ytp-ad-skip-button-container,
  button[id^="skip-button"],
  #movie_player.ad-showing video,
  #movie_player.ad-interrupting video,
  .ytd-mealbar-promo-renderer,
  ytmusic-mealbar-promo-renderer,
  ytmusic-statement-banner-renderer {
    display: none !important;
    visibility: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
  }
`;

/**
 * Lightweight, safe YouTube & YouTube Music ad-skipper + anti-adblock popup dismissal.
 */
export function getYouTubeAdBlockScript(): string {
  return `(() => {
    if (window.__retinaYtAdBlockInstalled) return;
    window.__retinaYtAdBlockInstalled = true;

    let savedMuted = null;

    function handleAds() {
      try {
        const player = document.querySelector('#movie_player');
        const video = document.querySelector('#movie_player video, video.html5-main-video');

        if (player && player.classList.contains('ad-showing')) {
          if (video) {
            if (savedMuted === null) savedMuted = video.muted;
            video.muted = true;
            if (Number.isFinite(video.duration) && video.duration > 0.2) {
              video.currentTime = Math.max(0, video.duration - 0.1);
            } else {
              video.playbackRate = 16;
            }
          }
          const skipBtn = document.querySelector(
            '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, button[id^="skip-button"]'
          );
          if (skipBtn) skipBtn.click();
        } else if (video && savedMuted !== null) {
          video.muted = savedMuted;
          if (video.playbackRate > 2) video.playbackRate = 1;
          savedMuted = null;
        }

        // Dismiss anti-adblock / YouTube Music upsell dialogs if present
        const dialogs = document.querySelectorAll('tp-yt-paper-dialog, ytd-enforcement-message-view-model');
        for (let i = 0; i < dialogs.length; i++) {
          const d = dialogs[i];
          const txt = (d.textContent || '').toLowerCase();
          if (txt.includes('ad blocker') || txt.includes('ads allow youtube') || txt.includes('music premium')) {
            const closeBtn = d.querySelector('button[aria-label="Close"], yt-button-renderer#dismiss-button button, #dismiss-button');
            if (closeBtn) closeBtn.click();
            d.style.setProperty('display', 'none', 'important');
            const backdrop = document.querySelector('tp-yt-iron-overlay-backdrop');
            if (backdrop) backdrop.style.setProperty('display', 'none', 'important');
            if (video && video.paused) video.play().catch(() => {});
          }
        }
      } catch {}
    }

    handleAds();
    const timer = setInterval(handleAds, 500);
    window.__retinaYtAdBlockStop = () => {
      clearInterval(timer);
      window.__retinaYtAdBlockInstalled = false;
    };
  })();`;
}
