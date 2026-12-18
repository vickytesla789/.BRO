import { BaseWindow, WebContentsView } from 'electron';

export interface ShortcutsOverlayCallbacks {
  getMainWindow: () => BaseWindow | null;
  getTopBarHeight: () => number;
  onRunBuiltin: (id: string) => void;
}

export class ShortcutsOverlayManager {
  private view: WebContentsView | null = null;
  private visible = false;
  private callbacks: ShortcutsOverlayCallbacks;

  constructor(callbacks: ShortcutsOverlayCallbacks) {
    this.callbacks = callbacks;
  }

  isOpen(): boolean {
    return this.visible;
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
      if (!msg.startsWith('__RETINA_SC__:')) return;
      try {
        const payload = JSON.parse(msg.slice('__RETINA_SC__:'.length)) as {
          type: 'close' | 'run';
          id?: string;
        };
        if (payload.type === 'close') {
          setImmediate(() => this.hide());
        } else if (payload.type === 'run' && payload.id) {
          const actionId = payload.id;
          setImmediate(() => {
            this.hide();
            try {
              this.callbacks.onRunBuiltin(actionId);
            } catch (err) {
              console.error('[ShortcutsOverlay] run action error:', err);
            }
          });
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
    const topY = Math.max(0, Math.round(this.callbacks.getTopBarHeight()));
    const h = Math.max(100, bounds.height - topY);
    this.view.setBounds({ x: 0, y: topY, width: bounds.width, height: h });
    try {
      win.contentView.addChildView(this.view);
    } catch {
      // Ignore
    }
  }

  toggle(): boolean {
    if (this.visible) {
      this.hide();
      return false;
    }
    this.show();
    return true;
  }

  show(): void {
    const win = this.callbacks.getMainWindow();
    if (!win || win.isDestroyed()) return;
    this.ensureView();
    this.visible = true;
    this.renderContent();
    win.contentView.addChildView(this.view!);
    this.syncBounds();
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

  private renderContent(): void {
    if (!this.view || this.view.webContents.isDestroyed()) return;
    const html = this.buildHtml();
    this.view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(() => {});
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
    width: 100%; height: 100%; background: transparent;
    display: flex; justify-content: flex-end; align-items: flex-start;
    padding: 8px 24px 0 0;
  }
  .glass-panel {
    width: 348px;
    background: rgba(16, 20, 32, 0.72);
    backdrop-filter: blur(22px);
    -webkit-backdrop-filter: blur(22px);
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 16px;
    padding: 13px;
    color: #f4f7ff;
    box-shadow: 0 20px 48px rgba(0, 0, 0, 0.45);
    animation: popIn 0.16s ease-out;
  }
  @keyframes popIn {
    from { opacity: 0; transform: translateY(-6px) scale(0.97); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
  .header-title { font-size: 11px; font-weight: 700; letter-spacing: 0.05em; color: rgba(255,255,255,0.68); }
  .close-btn { border: none; background: transparent; color: rgba(255,255,255,0.7); cursor: pointer; font-size: 15px; padding: 2px 6px; border-radius: 6px; }
  .close-btn:hover { background: rgba(255,255,255,0.12); color: #fff; }
  .matrix {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }
  .tile {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
    min-height: 54px;
    padding: 8px 6px; border-radius: 12px;
    border: 1px solid rgba(255,255,255,0.16);
    background: rgba(255,255,255,0.07);
    color: #f4f7ff; cursor: pointer; font-size: 10.5px; font-weight: 600;
    text-align: center; line-height: 1.2;
    transition: background 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
  }
  .tile:hover { background: rgba(10, 132, 255, 0.30); border-color: rgba(10, 132, 255, 0.65); transform: translateY(-1px); }
  .tile .shape { width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; color: #7cc4ff; }
  .tile .shape svg { width: 15px; height: 15px; display: block; }
</style>
</head>
<body>
  <div class="backdrop" id="backdrop">
    <div class="glass-panel" onmousedown="event.stopPropagation()" onclick="event.stopPropagation()">
      <div class="header">
        <span class="header-title">SHORTCUTS (4×4 MATRIX)</span>
        <button class="close-btn" onclick="send({type:'close'})" title="Close">&times;</button>
      </div>
      <div class="matrix" id="matrix"></div>
    </div>
  </div>
  <script>
    const BUILTIN = [
      { id: 'readAloud', label: 'Read Aloud', shape: '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>' },
      { id: 'reader', label: 'Reader', shape: '<rect x="5" y="4" width="14" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>' },
      { id: 'print', label: 'Print', shape: '<rect x="4" y="8" width="16" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="7" y="4" width="10" height="4" fill="none" stroke="currentColor" stroke-width="1.8"/>' },
      { id: 'save', label: 'Save Page', shape: '<polygon points="12,4 20,12 12,20 4,12" fill="none" stroke="currentColor" stroke-width="2"/>' },
      { id: 'screenshot', label: 'Screenshot', shape: '<rect x="4" y="6" width="16" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>' },
      { id: 'translate', label: 'Translate', shape: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="12" cy="12" rx="3.5" ry="8" fill="none" stroke="currentColor" stroke-width="1.6"/>' },
      { id: 'history', label: 'History', shape: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><polyline points="12,7 12,12 15.5,14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
      { id: 'performance', label: 'Perf Mode', shape: '<polygon points="12,3 20,19 4,19" fill="none" stroke="currentColor" stroke-width="2"/>' },
      { id: 'voice', label: 'Voice Nav', shape: '<rect x="8.5" y="4" width="7" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><line x1="12" y1="16" x2="12" y2="20" stroke="currentColor" stroke-width="2"/>' },
      { id: 'aiSummary', label: 'AI Summary', shape: '<polygon points="12,3 14.5,9.5 21,12 14.5,14.5 12,21 9.5,14.5 3,12 9.5,9.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' },
      { id: 'searchTabs', label: 'Search Tabs', shape: '<circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><line x1="15" y1="15" x2="20" y2="20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
      { id: 'splitView', label: 'Split View', shape: '<rect x="4" y="5" width="16" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><line x1="12" y1="5" x2="12" y2="19" stroke="currentColor" stroke-width="2"/>' },
      { id: 'zapper', label: 'Hide Ads', shape: '<polygon points="12,3 19.8,7.5 19.8,16.5 12,21 4.2,16.5 4.2,7.5" fill="none" stroke="currentColor" stroke-width="2"/>' },
      { id: 'ghost', label: 'Ghost Win', shape: '<path d="M6 19V11a6 6 0 0 1 12 0v8l-3-2-3 2-3-2-3 2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' },
      { id: 'networkHub', label: 'Mesh Hub', shape: '<polygon points="12,4 20,9.5 17,19 7,19 4,9.5" fill="none" stroke="currentColor" stroke-width="2"/>' },
      { id: 'chat', label: 'E2E Chat', shape: '<rect x="4" y="5" width="16" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="8,17 12,17 8,21" fill="currentColor"/>' }
    ];
    function send(obj) { console.log('__RETINA_SC__:' + JSON.stringify(obj)); }

    const matrix = document.getElementById('matrix');
    BUILTIN.forEach(item => {
      const btn = document.createElement('button');
      btn.className = 'tile';
      btn.type = 'button';
      btn.innerHTML = '<span class="shape"><svg viewBox="0 0 24 24" aria-hidden="true">' + item.shape + '</svg></span><span>' + item.label + '</span>';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        send({ type: 'run', id: item.id });
      });
      matrix.appendChild(btn);
    });

    const backdrop = document.getElementById('backdrop');
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop) send({ type: 'close' });
    });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') send({ type: 'close' }); });
  </script>
</body>
</html>`;
  }
}
