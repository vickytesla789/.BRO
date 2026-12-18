import { BaseWindow, WebContents, WebContentsView } from 'electron';

export interface SpotlightOverlayCallbacks {
  getMainWindow: () => BaseWindow | null;
  isEnabled: () => boolean;
  isSuggestionsEnabled: () => boolean;
  getSuggestions: (query: string) => Promise<string[]>;
  onOpenNewTab: (queryOrUrl: string) => void;
}

export class SpotlightOverlayManager {
  private view: WebContentsView | null = null;
  private visible = false;
  private lastToggleAt = 0;
  private callbacks: SpotlightOverlayCallbacks;

  constructor(callbacks: SpotlightOverlayCallbacks) {
    this.callbacks = callbacks;
  }

  isOpen(): boolean {
    return this.visible;
  }

  getWebContents(): WebContents | null {
    return this.view && !this.view.webContents.isDestroyed() ? this.view.webContents : null;
  }

  private ensureView(): WebContentsView {
    if (this.view && !this.view.webContents.isDestroyed()) {
      return this.view;
    }
    const v = new WebContentsView({
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    v.setBackgroundColor('#00000000');
    v.webContents.on('console-message', (_e, _level, msg) => {
      if (!msg.startsWith('__RETINA_SPOTLIGHT__:')) return;
      try {
        const payload = JSON.parse(msg.slice('__RETINA_SPOTLIGHT__:'.length)) as {
          type: 'close' | 'open' | 'suggest';
          query?: string;
        };
        if (payload.type === 'close') {
          setImmediate(() => this.hide());
        } else if (payload.type === 'open' && payload.query?.trim()) {
          const q = payload.query.trim();
          setImmediate(() => {
            this.hide();
            try {
              this.callbacks.onOpenNewTab(q);
            } catch (err) {
              console.error('[Spotlight] open tab error:', err);
            }
          });
        } else if (payload.type === 'suggest') {
          const q = (payload.query ?? '').trim();
          if (!q || !this.callbacks.isSuggestionsEnabled()) {
            if (!v.webContents.isDestroyed()) {
              v.webContents.executeJavaScript(`window.__setSpotlightSuggestions && window.__setSpotlightSuggestions([]);`).catch(() => {});
            }
            return;
          }
          this.callbacks
            .getSuggestions(q)
            .then((items) => {
              if (this.visible && !v.webContents.isDestroyed()) {
                v.webContents
                  .executeJavaScript(
                    `window.__setSpotlightSuggestions && window.__setSpotlightSuggestions(${JSON.stringify(items.slice(0, 7))});`
                  )
                  .catch(() => {});
              }
            })
            .catch(() => {});
        }
      } catch {
        // Ignore malformed bridge message
      }
    });
    this.view = v;
    return v;
  }

  syncBounds(): void {
    const win = this.callbacks.getMainWindow();
    if (!win || win.isDestroyed() || !this.view || !this.visible) return;
    const bounds = win.getContentBounds();
    this.view.setBounds({ x: 0, y: 0, width: bounds.width, height: bounds.height });
    try {
      win.contentView.addChildView(this.view);
    } catch {
      // Ignore
    }
  }

  toggle(): boolean {
    if (!this.callbacks.isEnabled()) {
      if (this.visible) this.hide();
      return false;
    }
    const now = Date.now();
    if (now - this.lastToggleAt < 180) return this.visible;
    this.lastToggleAt = now;

    if (this.visible) {
      this.hide();
      return false;
    }
    this.show();
    return true;
  }

  show(): void {
    if (!this.callbacks.isEnabled()) return;
    const win = this.callbacks.getMainWindow();
    if (!win || win.isDestroyed()) return;
    const v = this.ensureView();
    this.visible = true;
    const html = this.buildHtml();
    v.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(() => {});
    try {
      win.contentView.addChildView(v);
    } catch {
      // Ignore
    }
    this.syncBounds();
    setTimeout(() => {
      if (this.visible && !v.webContents.isDestroyed()) {
        v.webContents.focus();
      }
    }, 60);
  }

  hide(): void {
    this.visible = false;
    const win = this.callbacks.getMainWindow();
    if (win && !win.isDestroyed() && this.view) {
      try {
        win.contentView.removeChildView(this.view);
      } catch {
        // Ignore
      }
    }
  }

  destroy(): void {
    this.hide();
    if (this.view && !this.view.webContents.isDestroyed()) {
      try {
        this.view.webContents.close();
      } catch {
        // Ignore
      }
    }
    this.view = null;
  }

  private buildHtml(): string {
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  html, body { width: 100%; height: 100%; background: transparent; overflow: hidden; }
  .backdrop {
    width: 100%; height: 100%;
    background: rgba(8, 10, 18, 0.25);
    display: flex; align-items: center; justify-content: center;
    padding: 20px;
  }
  .spotlight {
    width: min(620px, 92vw);
    background: rgba(16, 20, 32, 0.84);
    backdrop-filter: blur(26px);
    -webkit-backdrop-filter: blur(26px);
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 18px;
    padding: 14px 16px;
    color: #f5f7ff;
    box-shadow: 0 26px 64px rgba(0, 0, 0, 0.58);
    animation: spotIn 0.16s ease-out;
  }
  @keyframes spotIn {
    from { opacity: 0; transform: scale(0.95) translateY(-8px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  .row { display: flex; align-items: center; gap: 10px; }
  .icon { font-size: 18px; opacity: 0.85; }
  input {
    flex: 1; border: none; outline: none; background: transparent;
    color: #fff; font-size: 16px; padding: 6px 2px;
  }
  input::placeholder { color: rgba(255,255,255,0.48); }
  .go-btn {
    border: none; background: #0a84ff; color: #fff; font-size: 12px; font-weight: 700;
    padding: 7px 14px; border-radius: 999px; cursor: pointer;
  }
  .go-btn:hover { background: #2693ff; }
  .suggestions {
    margin-top: 8px;
    border-top: 1px solid rgba(255,255,255,0.1);
    padding-top: 6px;
    display: none;
    flex-direction: column;
    gap: 2px;
    max-height: 240px;
    overflow-y: auto;
  }
  .sug-item {
    display: flex; align-items: center; gap: 8px;
    width: 100%; text-align: left;
    border: none; background: transparent; color: #f5f7ff;
    padding: 7px 10px; border-radius: 9px; font-size: 13px; cursor: pointer;
  }
  .sug-item:hover, .sug-item.active { background: rgba(10, 132, 255, 0.28); }
  .hint {
    margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1);
    font-size: 11px; color: rgba(255,255,255,0.58);
    display: flex; justify-content: space-between;
  }
</style>
</head>
<body>
  <div class="backdrop" id="backdrop">
    <form class="spotlight" onclick="event.stopPropagation()" onsubmit="submitSearch(event)">
      <div class="row">
        <span class="icon">🔍</span>
        <input id="q" type="text" autofocus placeholder="Search web or paste URL — opens in a new tab..." />
        <button type="submit" class="go-btn">Open Tab</button>
      </div>
      <div class="suggestions" id="suggestions"></div>
      <div class="hint">
        <span>Opens as a new website tab without leaving your current page</span>
        <span>↑↓ Navigate • Enter Open • Esc Close</span>
      </div>
    </form>
  </div>
  <script>
    const input = document.getElementById('q');
    const sugBox = document.getElementById('suggestions');
    let sugItems = [];
    let activeIdx = -1;
    let sugTimer = null;

    setTimeout(() => input.focus(), 25);
    function send(obj) { console.log('__RETINA_SPOTLIGHT__:' + JSON.stringify(obj)); }

    window.__setSpotlightSuggestions = (items) => {
      sugItems = Array.isArray(items) ? items : [];
      activeIdx = -1;
      renderSuggestions();
    };

    function renderSuggestions() {
      sugBox.innerHTML = '';
      if (sugItems.length === 0) {
        sugBox.style.display = 'none';
        return;
      }
      sugBox.style.display = 'flex';
      sugItems.forEach((text, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sug-item' + (idx === activeIdx ? ' active' : '');
        btn.textContent = '🔍  ' + text;
        btn.onclick = () => send({ type: 'open', query: text });
        sugBox.appendChild(btn);
      });
    }

    input.addEventListener('input', () => {
      const val = input.value.trim();
      if (sugTimer) clearTimeout(sugTimer);
      if (!val) {
        sugItems = [];
        renderSuggestions();
        return;
      }
      sugTimer = setTimeout(() => send({ type: 'suggest', query: val }), 140);
    });

    function submitSearch(e) {
      e.preventDefault();
      const val = activeIdx >= 0 && sugItems[activeIdx] ? sugItems[activeIdx] : input.value.trim();
      if (!val) return;
      send({ type: 'open', query: val });
    }

    document.getElementById('backdrop').addEventListener('mousedown', () => send({ type: 'close' }));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { send({ type: 'close' }); return; }
      if (e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); send({ type: 'close' }); return; }
      if (e.key === 'ArrowDown' && sugItems.length > 0) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % sugItems.length;
        renderSuggestions();
      } else if (e.key === 'ArrowUp' && sugItems.length > 0) {
        e.preventDefault();
        activeIdx = activeIdx <= 0 ? sugItems.length - 1 : activeIdx - 1;
        renderSuggestions();
      }
    });
  </script>
</body>
</html>`;
  }
}
