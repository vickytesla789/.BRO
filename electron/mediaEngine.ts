import { MediaEngineConfig, MediaEnginePreset } from '../shared/types';

export const DEFAULT_MEDIA_ENGINE: MediaEngineConfig = {
  enabled: false,
  preset: 'cinema',
  videoEnhance: true,
  audioEnhance: true,
  bassBoost: 4,
  volumeBoost: 1.15
};

const PRESET_VIDEO_FILTERS: Record<MediaEnginePreset, string> = {
  off: 'none',
  cinema: 'contrast(1.12) saturate(1.18) brightness(1.03)',
  music: 'contrast(1.04) saturate(1.08)',
  voice: 'contrast(1.05) brightness(1.02)',
  night: 'contrast(0.96) saturate(0.92) brightness(0.86)'
};

export function getMediaEngineCSS(config?: MediaEngineConfig): string {
  const cfg = config ?? DEFAULT_MEDIA_ENGINE;
  if (!cfg.enabled || !cfg.videoEnhance || cfg.preset === 'off') {
    return '';
  }
  const filter = PRESET_VIDEO_FILTERS[cfg.preset] || PRESET_VIDEO_FILTERS.cinema;
  return `
    video {
      filter: ${filter} !important;
    }
  `;
}

export function getMediaEngineScript(config?: MediaEngineConfig): string {
  const cfg = config ?? DEFAULT_MEDIA_ENGINE;
  const serialized = JSON.stringify(cfg);

  return `(() => {
    const cfg = ${serialized};
    window.__retinaMediaConfig = cfg;

    if (!window.__retinaMediaNodes) {
      window.__retinaMediaNodes = new WeakMap();
    }

    function applyVideoFilter(el) {
      try {
        if (!cfg.enabled || !cfg.videoEnhance || cfg.preset === 'off') {
          el.style.removeProperty('filter');
          return;
        }
        const map = {
          cinema: 'contrast(1.12) saturate(1.18) brightness(1.03)',
          music: 'contrast(1.04) saturate(1.08)',
          voice: 'contrast(1.05) brightness(1.02)',
          night: 'contrast(0.96) saturate(0.92) brightness(0.86)'
        };
        el.style.setProperty('filter', map[cfg.preset] || map.cinema, 'important');
      } catch {}
    }

    function applyAudioGraph(el) {
      try {
        let entry = window.__retinaMediaNodes.get(el);
        if (!entry) {
          if (!cfg.enabled || !cfg.audioEnhance || cfg.preset === 'off') return;
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          const ctx = new Ctx();
          const source = ctx.createMediaElementSource(el);
          const lowShelf = ctx.createBiquadFilter();
          lowShelf.type = 'lowshelf';
          lowShelf.frequency.value = 100;

          const midPeak = ctx.createBiquadFilter();
          midPeak.type = 'peaking';
          midPeak.frequency.value = 3200;
          midPeak.Q.value = 1.1;

          const highShelf = ctx.createBiquadFilter();
          highShelf.type = 'highshelf';
          highShelf.frequency.value = 10000;

          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18;
          comp.knee.value = 18;
          comp.ratio.value = 3.5;

          const gain = ctx.createGain();
          source.connect(lowShelf);
          lowShelf.connect(midPeak);
          midPeak.connect(highShelf);
          highShelf.connect(comp);
          comp.connect(gain);
          gain.connect(ctx.destination);

          entry = { ctx, lowShelf, midPeak, highShelf, gain };
          window.__retinaMediaNodes.set(el, entry);

          el.addEventListener('play', () => {
            if (entry.ctx.state === 'suspended') entry.ctx.resume().catch(() => {});
          });
        }

        if (!cfg.enabled || !cfg.audioEnhance || cfg.preset === 'off') {
          entry.lowShelf.gain.value = 0;
          entry.midPeak.gain.value = 0;
          entry.highShelf.gain.value = 0;
          entry.gain.gain.value = 1;
          return;
        }

        if (entry.ctx.state === 'suspended' && !el.paused) {
          entry.ctx.resume().catch(() => {});
        }

        const baseBass = Math.max(0, Math.min(12, Number(cfg.bassBoost) || 0));
        const boost = Math.max(0.8, Math.min(1.6, Number(cfg.volumeBoost) || 1));

        if (cfg.preset === 'music') {
          entry.lowShelf.gain.value = baseBass + 2;
          entry.midPeak.gain.value = 1.5;
          entry.highShelf.gain.value = 3.5;
        } else if (cfg.preset === 'voice') {
          entry.lowShelf.gain.value = -2;
          entry.midPeak.gain.value = 5;
          entry.highShelf.gain.value = 2;
        } else if (cfg.preset === 'night') {
          entry.lowShelf.gain.value = Math.max(0, baseBass - 2);
          entry.midPeak.gain.value = 2.5;
          entry.highShelf.gain.value = -1.5;
        } else {
          // cinema
          entry.lowShelf.gain.value = baseBass;
          entry.midPeak.gain.value = 2.5;
          entry.highShelf.gain.value = 2.5;
        }
        entry.gain.gain.value = boost;
      } catch {}
    }

    function scanMedia() {
      const nodes = document.querySelectorAll('video, audio');
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el.tagName.toLowerCase() === 'video') applyVideoFilter(el);
        applyAudioGraph(el);
      }
    }

    window.__retinaApplyMediaEngine = scanMedia;
    scanMedia();

    if (!window.__retinaMediaObserver && document.body) {
      let t = null;
      const obs = new MutationObserver(() => {
        if (t) return;
        t = setTimeout(() => {
          t = null;
          scanMedia();
        }, 600);
      });
      obs.observe(document.body, { childList: true, subtree: true });
      window.__retinaMediaObserver = obs;
    }
  })();`;
}
