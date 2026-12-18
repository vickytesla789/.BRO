import { BaseWindow, WebContentsView } from 'electron';
import { DynamicNotificationItem } from '../shared/types';

export interface DynamicIslandCallbacks {
  getMainWindow: () => BaseWindow | null;
  isDndOrSnoozed: () => boolean;
  onViewNotification: (item: DynamicNotificationItem) => void;
  onSnooze: (minutes: number) => void;
  onDontDisturb: () => void;
}

const ISLAND_WIDTH = 368;
const ISLAND_HEIGHT = 136;
const ISLAND_MARGIN = 14;

export class DynamicIslandManager {
  private view: WebContentsView | null = null;
  private attached = false;
  private current: DynamicNotificationItem | null = null;
  private autoHideTimer: NodeJS.Timeout | null = null;
  private idleDestroyTimer: NodeJS.Timeout | null = null;
  private callbacks: DynamicIslandCallbacks;

  constructor(callbacks: DynamicIslandCallbacks) {
    this.callbacks = callbacks;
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
      if (!msg.startsWith('__RETINA_ISLAND__:')) return;
      const action = msg.slice('__RETINA_ISLAND__:'.length).trim();
      if (action === 'view' && this.current) {
        const target = this.current;
        setImmediate(() => {
          this.hide();
          try {
            this.callbacks.onViewNotification(target);
          } catch (err) {
            console.error('[DynamicIsland] view action error:', err);
          }
        });
      } else if (action === 'snooze') {
        setImmediate(() => {
          this.hide();
          try {
            this.callbacks.onSnooze(10);
          } catch (err) {
            console.error('[DynamicIsland] snooze action error:', err);
          }
        });
      } else if (action === 'dnd') {
        setImmediate(() => {
          this.hide();
          try {
            this.callbacks.onDontDisturb();
          } catch (err) {
            console.error('[DynamicIsland] dnd action error:', err);
          }
        });
      } else if (action === 'close') {
        setImmediate(() => this.hide());
      } else if (action === 'hover-enter') {
        if (this.autoHideTimer) {
          clearTimeout(this.autoHideTimer);
          this.autoHideTimer = null;
        }
      } else if (action === 'hover-leave') {
        this.scheduleAutoHide(4500);
      }
    });
    this.view = v;
    return v;
  }

  private scheduleAutoHide(ms: number): void {
    if (this.autoHideTimer) clearTimeout(this.autoHideTimer);
    this.autoHideTimer = setTimeout(() => {
      this.hide();
    }, ms);
    this.autoHideTimer.unref();
  }

  syncBounds(): void {
    const win = this.callbacks.getMainWindow();
    if (!win || win.isDestroyed() || !this.view || !this.attached) return;
    const bounds = win.getContentBounds();
    const x = Math.max(0, bounds.width - ISLAND_WIDTH - ISLAND_MARGIN);
    const y = Math.max(0, bounds.height - ISLAND_HEIGHT - ISLAND_MARGIN);
    this.view.setBounds({ x, y, width: ISLAND_WIDTH, height: ISLAND_HEIGHT });
    // Re-add at end of contentView so it stays above fullscreen / tab WebContentsViews
    try {
      win.contentView.addChildView(this.view);
    } catch {
      // Ignore if already top-most
    }
  }

  show(item: DynamicNotificationItem): void {
    if (this.callbacks.isDndOrSnoozed()) return;
    const win = this.callbacks.getMainWindow();
    if (!win || win.isDestroyed()) return;

    if (this.idleDestroyTimer) {
      clearTimeout(this.idleDestroyTimer);
      this.idleDestroyTimer = null;
    }
    this.current = item;
    const view = this.ensureView();
    const html = this.buildHtml(item);
    view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(() => {});

    if (!this.attached) {
      win.contentView.addChildView(view);
      this.attached = true;
    }
    this.syncBounds();
    this.scheduleAutoHide(9000);
  }

  hide(): void {
    if (this.autoHideTimer) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = null;
    }
    this.current = null;
    const win = this.callbacks.getMainWindow();
    if (win && !win.isDestroyed() && this.view && this.attached) {
      try {
        win.contentView.removeChildView(this.view);
      } catch {
        // Ignore
      }
    }
    this.attached = false;
    if (!this.idleDestroyTimer && this.view) {
      this.idleDestroyTimer = setTimeout(() => {
        this.idleDestroyTimer = null;
        if (!this.attached && this.view && !this.view.webContents.isDestroyed()) {
          try {
            this.view.webContents.close();
          } catch {
            // Ignore
          }
          this.view = null;
        }
      }, 30_000);
      this.idleDestroyTimer.unref();
    }
  }

  destroy(): void {
    if (this.idleDestroyTimer) {
      clearTimeout(this.idleDestroyTimer);
      this.idleDestroyTimer = null;
    }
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

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private buildHtml(item: DynamicNotificationItem): string {
    const accent =
      item.kind === 'security'
        ? '#ff453a'
        : item.kind === 'media'
          ? '#bf5af2'
          : item.kind === 'download'
            ? '#30d158'
            : '#0a84ff';

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  html, body { width: 100%; height: 100%; background: transparent; overflow: hidden; }
  .wrap {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: flex-end;
    justify-content: flex-end;
    padding: 4px;
  }
  .island {
    width: 100%;
    background: rgba(14, 17, 28, 0.94);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 22px;
    padding: 12px 14px;
    color: #f5f7ff;
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
    transform-origin: bottom right;
    animation: islandExpand 0.42s cubic-bezier(0.22, 1.28, 0.36, 1) forwards;
  }
  @keyframes islandExpand {
    0% { opacity: 0; transform: scale(0.45, 0.55) translateY(18px); border-radius: 999px; }
    65% { opacity: 1; transform: scale(1.02, 1.02) translateY(-2px); }
    100% { opacity: 1; transform: scale(1, 1) translateY(0); border-radius: 22px; }
  }
  .top { display: flex; align-items: center; gap: 9px; margin-bottom: 6px; }
  .dot {
    width: 10px; height: 10px; border-radius: 50%; background: ${accent};
    box-shadow: 0 0 10px ${accent}; flex-shrink: 0;
  }
  .title { font-size: 12.5px; font-weight: 700; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .source { font-size: 10px; color: rgba(255,255,255,0.58); }
  .close-btn {
    border: none; background: transparent; color: rgba(255,255,255,0.6); cursor: pointer;
    font-size: 13px; padding: 2px 4px; border-radius: 6px;
  }
  .close-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
  .body {
    font-size: 11.5px; color: rgba(235, 240, 255, 0.84); line-height: 1.35;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    margin-bottom: 9px;
  }
  .actions { display: flex; gap: 6px; }
  .btn {
    flex: 1; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.07);
    color: #fff; font-size: 11px; font-weight: 600; padding: 5px 8px; border-radius: 999px;
    cursor: pointer; transition: background 0.15s ease, transform 0.12s ease;
  }
  .btn:hover { background: rgba(255,255,255,0.16); }
  .btn:active { transform: scale(0.96); }
  .btn.primary { background: ${accent}; border-color: ${accent}; color: #fff; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="island" onmouseenter="console.log('__RETINA_ISLAND__:hover-enter')" onmouseleave="console.log('__RETINA_ISLAND__:hover-leave')">
      <div class="top">
        <span class="dot"></span>
        <span class="title">${this.escapeHtml(item.title)}</span>
        ${item.source ? `<span class="source">${this.escapeHtml(item.source)}</span>` : ''}
        <button class="close-btn" onclick="console.log('__RETINA_ISLAND__:close')" title="Dismiss">&times;</button>
      </div>
      <div class="body">${this.escapeHtml(item.body)}</div>
      <div class="actions">
        <button class="btn primary" onclick="console.log('__RETINA_ISLAND__:view')">View</button>
        <button class="btn" onclick="console.log('__RETINA_ISLAND__:snooze')">Snooze 10m</button>
        <button class="btn" onclick="console.log('__RETINA_ISLAND__:dnd')">Don't Disturb</button>
      </div>
    </div>
  </div>
</body>
</html>`;
  }
}
