import { app, BaseWindow, ipcMain, session, WebContentsView } from 'electron';
import * as crypto from 'crypto';
import * as path from 'path';
import {
  BrowserSettings,
  GhostStateSnapshot,
  GhostTabInfo,
  LayoutMetrics
} from '../shared/types';
import { attachSessionSecurity, SecurityHooks } from './security';

interface GhostManagedTab {
  info: GhostTabInfo;
  view: WebContentsView | null;
}

export class GhostWindowManager {
  private win: BaseWindow | null = null;
  private chromeView: WebContentsView | null = null;
  private decoyView: WebContentsView | null = null;
  private currentAttachedView: WebContentsView | null = null;

  private sessionPasswordHash: string | null = null;
  private sessionNonce = '';
  private decoyActive = false;
  private activeTabId = '';
  private tabOrder: string[] = [];
  private tabs = new Map<string, GhostManagedTab>();
  private layout: LayoutMetrics = {
    topBarHeight: 86,
    sidebarWidth: 0,
    chatDrawerWidth: 0,
    hasOverlay: false
  };

  constructor(
    private getMainSettings: () => BrowserSettings,
    private getSecurityHooks: () => SecurityHooks
  ) {
    this.registerIpc();
  }

  private hashPassword(pw: string): string {
    return crypto.createHash('sha256').update(pw).digest('hex');
  }

  private getSnapshot(): GhostStateSnapshot {
    const ordered = this.tabOrder
      .map((id) => this.tabs.get(id)?.info)
      .filter((t): t is GhostTabInfo => Boolean(t));
    return {
      tabs: ordered,
      activeTabId: this.activeTabId,
      decoyActive: this.decoyActive,
      decoyUrl: this.getMainSettings().decoyUrl || 'https://en.wikipedia.org/wiki/Main_Page'
    };
  }

  private broadcast(): void {
    if (!this.chromeView || this.chromeView.webContents.isDestroyed()) return;
    this.chromeView.webContents.send('ghost:state-updated', this.getSnapshot());
  }

  private getGhostSession(): Electron.Session {
    const sess = session.fromPartition(`ghost-oil-in-water-${this.sessionNonce}`, { cache: false });
    sess.setUserAgent(app.userAgentFallback);
    attachSessionSecurity(sess, this.getSecurityHooks());
    return sess;
  }

  private syncBounds(): void {
    if (!this.win || !this.chromeView) return;
    const bounds = this.win.getContentBounds();
    this.chromeView.setBounds({ x: 0, y: 0, width: bounds.width, height: bounds.height });

    const y = Math.max(0, Math.round(this.layout.topBarHeight));
    const width = Math.max(0, Math.round(bounds.width));
    const height = Math.max(0, Math.round(bounds.height - y));

    if (this.decoyActive && !this.layout.hasOverlay) {
      if (this.currentAttachedView && this.currentAttachedView !== this.decoyView) {
        try {
          this.win.contentView.removeChildView(this.currentAttachedView);
        } catch {
          // Ignore
        }
        this.currentAttachedView = null;
      }
      if (!this.decoyView) {
        const profileId = this.getMainSettings().activeProfileId || 'profile-personal';
        const normalSess = session.fromPartition(`persist:${profileId}-container-main`);
        attachSessionSecurity(normalSess, this.getSecurityHooks());
        this.decoyView = new WebContentsView({
          webPreferences: {
            session: normalSess,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true
          }
        });
        const target = this.getMainSettings().decoyUrl || 'https://en.wikipedia.org/wiki/Main_Page';
        this.decoyView.webContents.loadURL(target).catch(() => {});
      }
      if (this.currentAttachedView !== this.decoyView) {
        this.win.contentView.addChildView(this.decoyView);
        this.currentAttachedView = this.decoyView;
      }
      this.decoyView.setBounds({ x: 0, y, width, height });
      return;
    }

    const activeTab = this.tabs.get(this.activeTabId);
    const shouldShow =
      Boolean(activeTab?.view) &&
      !activeTab?.info.isStartPage &&
      !this.layout.hasOverlay &&
      !this.decoyActive;

    if (!shouldShow || !activeTab?.view) {
      if (this.currentAttachedView) {
        try {
          this.win.contentView.removeChildView(this.currentAttachedView);
        } catch {
          // Ignore
        }
        this.currentAttachedView = null;
      }
      return;
    }

    if (this.currentAttachedView !== activeTab.view) {
      if (this.currentAttachedView) {
        try {
          this.win.contentView.removeChildView(this.currentAttachedView);
        } catch {
          // Ignore
        }
      }
      this.win.contentView.addChildView(activeTab.view);
      this.currentAttachedView = activeTab.view;
    }
    activeTab.view.setBounds({ x: 0, y, width, height });
  }

  private ensureTabView(managed: GhostManagedTab): WebContentsView {
    if (managed.view) return managed.view;
    const view = new WebContentsView({
      webPreferences: {
        session: this.getGhostSession(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false
      }
    });

    const wc = view.webContents;
    wc.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('http://') || url.startsWith('https://')) {
        this.createTab(url);
      }
      return { action: 'deny' };
    });

    wc.on('did-start-loading', () => {
      managed.info.isLoading = true;
      this.broadcast();
    });

    wc.on('did-stop-loading', () => {
      managed.info.isLoading = false;
      managed.info.canGoBack = wc.navigationHistory.canGoBack();
      managed.info.canGoForward = wc.navigationHistory.canGoForward();
      this.broadcast();
    });

    wc.on('page-title-updated', (_e, title) => {
      managed.info.title = title || managed.info.url;
      this.broadcast();
    });

    const updateNav = (url: string) => {
      managed.info.url = url;
      managed.info.isStartPage = false;
      managed.info.canGoBack = wc.navigationHistory.canGoBack();
      managed.info.canGoForward = wc.navigationHistory.canGoForward();
      this.broadcast();
    };
    wc.on('did-navigate', (_e, url) => updateNav(url));
    wc.on('did-navigate-in-page', (_e, url) => updateNav(url));

    managed.view = view;
    return view;
  }

  private resolveUrl(input: string): string {
    const trimmed = input.trim();
    if (!trimmed) return 'ghost://start';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (!/\s/.test(trimmed) && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(:\d+)?(\/.*)?$/.test(trimmed)) {
      return 'https://' + trimmed;
    }
    return 'https://duckduckgo.com/?q=' + encodeURIComponent(trimmed);
  }

  private createTab(rawUrl?: string): void {
    const id = `gtab-${crypto.randomBytes(4).toString('hex')}`;
    const resolved = rawUrl ? this.resolveUrl(rawUrl) : 'ghost://start';
    const isStart = resolved === 'ghost://start';
    const info: GhostTabInfo = {
      id,
      title: isStart ? 'Ghost Tab' : resolved,
      url: resolved,
      isLoading: !isStart,
      canGoBack: false,
      canGoForward: false,
      isStartPage: isStart
    };
    const managed: GhostManagedTab = { info, view: null };
    this.tabs.set(id, managed);
    this.tabOrder.push(id);
    this.activeTabId = id;

    if (!isStart) {
      const view = this.ensureTabView(managed);
      view.webContents.loadURL(resolved).catch(() => {});
    }
    this.syncBounds();
    this.broadcast();
  }

  open(sessionPassword: string): void {
    if (!sessionPassword.trim()) return;
    if (this.win && !this.win.isDestroyed()) {
      this.win.focus();
      return;
    }

    this.sessionPasswordHash = this.hashPassword(sessionPassword);
    this.sessionNonce = crypto.randomBytes(6).toString('hex');
    this.decoyActive = false;

    this.win = new BaseWindow({
      width: 1240,
      height: 800,
      minWidth: 820,
      minHeight: 540,
      frame: false,
      titleBarStyle: 'hidden',
      backgroundColor: '#120f1c'
    });

    this.chromeView = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    this.win.contentView.addChildView(this.chromeView);

    const isDev = !app.isPackaged && process.argv.includes('--dev');
    if (isDev) {
      this.chromeView.webContents.loadURL('http://localhost:5173/?ghost=1');
    } else {
      this.chromeView.webContents.loadFile(path.join(__dirname, '../../dist/index.html'), {
        query: { ghost: '1' }
      });
    }

    this.win.on('resize', () => this.syncBounds());
    this.win.on('maximize', () => this.syncBounds());
    this.win.on('unmaximize', () => this.syncBounds());
    this.win.on('closed', () => {
      this.wipeAll();
    });

    this.createTab();
  }

  async wipeAll(): Promise<void> {
    this.sessionPasswordHash = null;
    this.decoyActive = false;
    this.currentAttachedView = null;

    if (this.decoyView) {
      try {
        if (!this.decoyView.webContents.isDestroyed()) this.decoyView.webContents.close();
      } catch {
        // Ignore
      }
      this.decoyView = null;
    }

    for (const m of this.tabs.values()) {
      try {
        if (m.view && !m.view.webContents.isDestroyed()) m.view.webContents.close();
      } catch {
        // Ignore
      }
    }
    this.tabs.clear();
    this.tabOrder = [];
    this.activeTabId = '';

    if (this.sessionNonce) {
      const sess = session.fromPartition(`ghost-oil-in-water-${this.sessionNonce}`, { cache: false });
      await sess.clearCache().catch(() => {});
      await sess.clearStorageData().catch(() => {});
      this.sessionNonce = '';
    }

    if (this.win && !this.win.isDestroyed()) {
      const w = this.win;
      this.win = null;
      this.chromeView = null;
      w.destroy();
    } else {
      this.win = null;
      this.chromeView = null;
    }
  }

  private registerIpc(): void {
    ipcMain.handle('ghost:open', (_e, password: string) => {
      this.open(password);
    });

    ipcMain.handle('ghost:get-state', () => this.getSnapshot());

    ipcMain.handle('ghost:verify-password', async (_e, password: string, useBiometric?: boolean) => {
      if (useBiometric && process.platform === 'darwin') {
        try {
          const { systemPreferences } = require('electron') as typeof import('electron');
          await systemPreferences.promptTouchID('Re-enter Ghost Window');
          return true;
        } catch {
          return false;
        }
      }
      if (!this.sessionPasswordHash) return false;
      return this.hashPassword(password) === this.sessionPasswordHash;
    });

    ipcMain.handle('ghost:set-decoy', (_e, active: boolean) => {
      this.decoyActive = active;
      if (!active && this.decoyView) {
        try {
          if (this.currentAttachedView === this.decoyView && this.win) {
            this.win.contentView.removeChildView(this.decoyView);
            this.currentAttachedView = null;
          }
          if (!this.decoyView.webContents.isDestroyed()) this.decoyView.webContents.close();
        } catch {
          // Ignore
        }
        this.decoyView = null;
      }
      this.syncBounds();
      this.broadcast();
    });

    ipcMain.on('ghost:layout-metrics', (_e, metrics: LayoutMetrics) => {
      this.layout = metrics;
      this.syncBounds();
    });

    ipcMain.handle('ghost:create-tab', (_e, url?: string) => this.createTab(url));

    ipcMain.handle('ghost:activate-tab', (_e, tabId: string) => {
      if (!this.tabs.has(tabId)) return;
      this.activeTabId = tabId;
      this.syncBounds();
      this.broadcast();
    });

    ipcMain.handle('ghost:close-tab', (_e, tabId: string) => {
      const m = this.tabs.get(tabId);
      if (!m) return;
      if (this.currentAttachedView === m.view && this.win && m.view) {
        try {
          this.win.contentView.removeChildView(m.view);
        } catch {
          // Ignore
        }
        this.currentAttachedView = null;
      }
      if (m.view && !m.view.webContents.isDestroyed()) m.view.webContents.close();
      this.tabs.delete(tabId);
      this.tabOrder = this.tabOrder.filter((id) => id !== tabId);
      if (this.tabOrder.length === 0) {
        this.createTab();
        return;
      }
      if (this.activeTabId === tabId) this.activeTabId = this.tabOrder[0];
      this.syncBounds();
      this.broadcast();
    });

    ipcMain.handle('ghost:navigate', (_e, tabId: string, input: string) => {
      const m = this.tabs.get(tabId);
      if (!m) return;
      const resolved = this.resolveUrl(input);
      if (resolved === 'ghost://start') {
        m.info.url = 'ghost://start';
        m.info.title = 'Ghost Tab';
        m.info.isStartPage = true;
        this.syncBounds();
        this.broadcast();
        return;
      }
      m.info.url = resolved;
      m.info.isStartPage = false;
      const view = this.ensureTabView(m);
      this.syncBounds();
      view.webContents.loadURL(resolved).catch(() => {});
      this.broadcast();
    });

    ipcMain.handle('ghost:back', (_e, tabId: string) => {
      const m = this.tabs.get(tabId);
      if (m?.view?.webContents.navigationHistory.canGoBack()) {
        m.view.webContents.navigationHistory.goBack();
      }
    });

    ipcMain.handle('ghost:forward', (_e, tabId: string) => {
      const m = this.tabs.get(tabId);
      if (m?.view?.webContents.navigationHistory.canGoForward()) {
        m.view.webContents.navigationHistory.goForward();
      }
    });

    ipcMain.handle('ghost:reload', (_e, tabId: string) => {
      const m = this.tabs.get(tabId);
      if (m?.view && !m.info.isStartPage) m.view.webContents.reload();
    });

    ipcMain.on('ghost:minimize', () => this.win?.minimize());
    ipcMain.on('ghost:maximize', () => {
      if (!this.win) return;
      if (this.win.isMaximized()) this.win.unmaximize();
      else this.win.maximize();
    });

    ipcMain.handle('ghost:close-wipe', async () => {
      await this.wipeAll();
    });
  }
}
