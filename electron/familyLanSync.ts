import * as os from 'os';
import WebSocket, { WebSocketServer } from 'ws';
import { Bonjour, Service } from 'bonjour-service';
import { FamilyAccessRequest, FamilyChildProfile, FamilyRole } from '../shared/types';

export interface DiscoveredFamilyPeer {
  id: string;
  name: string;
  ip: string;
  port: number;
  role: FamilyRole;
  lastSeenAt: number;
}

export interface FamilyLanCallbacks {
  getRole: () => FamilyRole;
  getActiveChild: () => FamilyChildProfile | null;
  onReceiveChildRules: (rules: Partial<FamilyChildProfile>) => void;
  onReceiveChildTelemetry: (payload: {
    childName: string;
    history: FamilyChildProfile['history'];
    accessRequests: FamilyAccessRequest[];
  }) => void;
  onPeersUpdated: () => void;
}

function getLocalLanIp(): string {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

export class FamilyLanSyncManager {
  private bonjour: Bonjour | null = null;
  private published: Service | null = null;
  private wss: WebSocketServer | null = null;
  private port = 0;
  private localIp = getLocalLanIp();
  private deviceId = `fam-${os.hostname()}-${Math.random().toString(36).slice(2, 6)}`;
  private peers = new Map<string, DiscoveredFamilyPeer>();
  private clientSocket: WebSocket | null = null;
  private connectedTarget = '';
  private callbacks: FamilyLanCallbacks;

  constructor(callbacks: FamilyLanCallbacks) {
    this.callbacks = callbacks;
  }

  start(): void {
    if (this.wss) return;
    try {
      const server = new WebSocketServer({ host: '0.0.0.0', port: 0 });
      this.wss = server;

      server.on('connection', (ws) => {
        ws.on('message', (raw) => {
          this.handleMessage(raw.toString(), ws);
        });
      });

      server.on('listening', () => {
        const addr = server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        this.publishBonjour();
      });

      server.on('error', () => {
        // Non-fatal if port bind fails
      });
    } catch {
      // Non-fatal
    }
  }

  private publishBonjour(): void {
    try {
      if (!this.bonjour) this.bonjour = new Bonjour();
      this.published?.stop?.();
      this.published = this.bonjour.publish({
        name: `.BROWSER-${os.hostname()}-${this.deviceId.slice(-4)}`,
        type: 'retinax-family',
        port: this.port,
        txt: {
          id: this.deviceId,
          hostName: os.hostname(),
          ip: this.localIp,
          port: String(this.port),
          role: this.callbacks.getRole(),
          app: '.BROWSER'
        }
      });
      (this.published as unknown as { on?: (ev: string, fn: () => void) => void })?.on?.('error', () => {});

      const browser = this.bonjour.find({ type: 'retinax-family' });
      (browser as unknown as { on?: (ev: string, fn: () => void) => void })?.on?.('error', () => {});
      browser.on('up', (svc: Service) => {
        const txt = (svc.txt || {}) as Record<string, string>;
        const id = txt.id || svc.name;
        if (id === this.deviceId) return;
        const ip = txt.ip || svc.addresses?.find((a) => /^\d+\./.test(a)) || svc.host;
        const port = Number(txt.port || svc.port || 0);
        if (!ip || !port) return;
        this.peers.set(id, {
          id,
          name: txt.hostName || svc.name,
          ip,
          port,
          role: txt.role === 'child' ? 'child' : 'parent',
          lastSeenAt: Date.now()
        });
        this.callbacks.onPeersUpdated();
      });
      browser.on('down', (svc: Service) => {
        const txt = (svc.txt || {}) as Record<string, string>;
        const id = txt.id || svc.name;
        if (this.peers.delete(id)) {
          this.callbacks.onPeersUpdated();
        }
      });
    } catch {
      // Non-fatal when mDNS unavailable
    }
  }

  refreshAdvertisement(): void {
    if (this.port > 0) this.publishBonjour();
  }

  getLocalEndpoint(): { ip: string; port: number } {
    return { ip: this.localIp, port: this.port };
  }

  getDiscoveredPeers(): DiscoveredFamilyPeer[] {
    return Array.from(this.peers.values());
  }

  getConnectedTarget(): string {
    return this.connectedTarget;
  }

  connectToPeer(ipOrHostPort: string): Promise<{ ok: boolean; error?: string }> {
    let target = ipOrHostPort.trim();
    if (!target) return Promise.resolve({ ok: false, error: 'Enter IP:port or select a system.' });
    if (!/^wss?:\/\//i.test(target)) {
      target = `ws://${target}`;
    }
    if (this.clientSocket) {
      try {
        this.clientSocket.close();
      } catch {
        // Ignore
      }
      this.clientSocket = null;
    }

    return new Promise((resolve) => {
      let settled = false;
      const done = (res: { ok: boolean; error?: string }) => {
        if (settled) return;
        settled = true;
        resolve(res);
      };
      try {
        const ws = new WebSocket(target, { handshakeTimeout: 5000 });
        this.clientSocket = ws;
        ws.on('open', () => {
          this.connectedTarget = target;
          this.syncNow();
          this.callbacks.onPeersUpdated();
          done({ ok: true });
        });
        ws.on('message', (raw) => this.handleMessage(raw.toString(), ws));
        ws.on('close', () => {
          if (this.clientSocket === ws) {
            this.connectedTarget = '';
            this.clientSocket = null;
            this.callbacks.onPeersUpdated();
          }
        });
        ws.on('error', (err) => {
          this.connectedTarget = '';
          done({ ok: false, error: err.message });
        });
      } catch (err) {
        done({ ok: false, error: (err as Error).message });
      }
    });
  }

  syncNow(): void {
    const role = this.callbacks.getRole();
    const child = this.callbacks.getActiveChild();
    const payload =
      role === 'parent'
        ? {
            type: 'parent-rules',
            rules: child
              ? {
                  restrictAdultContent: child.restrictAdultContent,
                  blockedDomains: child.blockedDomains,
                  allowedDomains: child.allowedDomains,
                  screenTimeLimitMinutes: child.screenTimeLimitMinutes,
                  customLockMessage: child.customLockMessage
                }
              : null
          }
        : {
            type: 'child-telemetry',
            childName: child?.name || os.hostname(),
            history: child?.history ?? [],
            accessRequests: [] as FamilyAccessRequest[]
          };

    const msg = JSON.stringify(payload);
    if (this.clientSocket && this.clientSocket.readyState === WebSocket.OPEN) {
      this.clientSocket.send(msg);
    }
    if (this.wss) {
      for (const client of this.wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(msg);
        }
      }
    }
  }

  private handleMessage(raw: string, _sender: WebSocket): void {
    try {
      const data = JSON.parse(raw) as {
        type?: string;
        rules?: Partial<FamilyChildProfile> | null;
        childName?: string;
        history?: FamilyChildProfile['history'];
        accessRequests?: FamilyAccessRequest[];
      };
      if (data.type === 'parent-rules' && data.rules && this.callbacks.getRole() === 'child') {
        this.callbacks.onReceiveChildRules(data.rules);
      } else if (data.type === 'child-telemetry' && this.callbacks.getRole() === 'parent') {
        this.callbacks.onReceiveChildTelemetry({
          childName: data.childName || 'Child PC',
          history: data.history ?? [],
          accessRequests: data.accessRequests ?? []
        });
      }
    } catch {
      // Ignore malformed LAN packet
    }
  }

  stop(): void {
    try {
      this.clientSocket?.close();
    } catch {
      // Ignore
    }
    try {
      this.published?.stop?.();
    } catch {
      // Ignore
    }
    try {
      this.bonjour?.destroy();
    } catch {
      // Ignore
    }
    try {
      this.wss?.close();
    } catch {
      // Ignore
    }
    this.clientSocket = null;
    this.published = null;
    this.bonjour = null;
    this.wss = null;
  }
}
