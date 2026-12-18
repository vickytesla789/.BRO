import Bonjour, { Browser, Service } from 'bonjour-service';
import * as os from 'os';
import WebSocket, { WebSocketServer } from 'ws';
import { PeerIdentityProfile } from './peerIdentity';

export type SignalingMode = 'lan' | 'wan';

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface WanSignalingConfig {
  signalingServerUrl: string;
  iceServers: IceServerConfig[];
}

export interface DiscoveredPeer {
  peerId: string;
  displayName: string;
  identityPkBase64: string;
  poolId: string;
  host: string;
  wsPort: number;
  lastSeenAt: number;
}

export interface SignalingEnvelope {
  fromPeerId: string;
  targetPeerId: string;
  kind: 'offer' | 'answer' | 'ice' | 'pool-join';
  payload: unknown;
  signature?: string;
}

export interface SignalingTransport {
  readonly mode: SignalingMode;
  start(identity: PeerIdentityProfile, poolId: string): Promise<void>;
  stop(): Promise<void>;
  updateAnnouncement(identity: PeerIdentityProfile, poolId: string): Promise<void>;
  sendSignal(targetPeerId: string, envelope: SignalingEnvelope): Promise<boolean>;
}

function getLocalLanIp(): string {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

export class LanSignalingTransport implements SignalingTransport {
  readonly mode: SignalingMode = 'lan';
  private bonjour: Bonjour | null = null;
  private publishedService: Service | null = null;
  private browser: Browser | null = null;
  private wss: WebSocketServer | null = null;
  private wsPort = 0;
  private peers = new Map<string, DiscoveredPeer>();
  private onPeersChanged: (peers: DiscoveredPeer[]) => void;
  private onSignalReceived: (env: SignalingEnvelope) => void;
  private identity: PeerIdentityProfile | null = null;
  private poolId = 'General-LAN';

  constructor(
    onPeersChanged: (peers: DiscoveredPeer[]) => void,
    onSignalReceived: (env: SignalingEnvelope) => void
  ) {
    this.onPeersChanged = onPeersChanged;
    this.onSignalReceived = onSignalReceived;
  }

  async start(identity: PeerIdentityProfile, poolId: string): Promise<void> {
    await this.stop();
    this.identity = identity;
    this.poolId = poolId || 'General-LAN';

    await new Promise<void>((resolve) => {
      const server = new WebSocketServer({ host: '0.0.0.0', port: 0 });
      this.wss = server;

      server.on('connection', (sock) => {
        sock.on('message', (raw) => {
          try {
            const env = JSON.parse(raw.toString()) as SignalingEnvelope;
            if (env && env.fromPeerId && env.targetPeerId === this.identity?.peerId) {
              this.onSignalReceived(env);
            }
          } catch {
            // Ignore malformed signaling packets
          }
        });
      });

      server.on('listening', () => {
        const addr = server.address();
        this.wsPort = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });

      server.on('error', () => resolve());
    });

    this.bonjour = new Bonjour();
    this.publishMdns();

    this.browser = this.bonjour.find({ type: 'retinax-p2p' }, (service) => {
      const txt = (service.txt || {}) as Record<string, string>;
      if (!txt.peerId || txt.peerId === this.identity?.peerId) return;
      const host =
        (service.addresses || []).find((a) => /^\d+\.\d+\.\d+\.\d+$/.test(a)) ||
        service.host ||
        '127.0.0.1';
      const peer: DiscoveredPeer = {
        peerId: txt.peerId,
        displayName: txt.displayName || txt.peerId,
        identityPkBase64: txt.identityPk || '',
        poolId: txt.poolId || 'General-LAN',
        host,
        wsPort: Number(txt.wsPort) || service.port || 0,
        lastSeenAt: Date.now()
      };
      this.peers.set(peer.peerId, peer);
      this.onPeersChanged(this.getPeers());
    });

    this.browser.on('down', (service) => {
      const txt = (service.txt || {}) as Record<string, string>;
      if (txt.peerId && this.peers.delete(txt.peerId)) {
        this.onPeersChanged(this.getPeers());
      }
    });
  }

  private publishMdns(): void {
    if (!this.bonjour || !this.identity || !this.wsPort) return;
    try {
      this.publishedService?.stop?.();
    } catch {
      // Ignore
    }
    this.publishedService = this.bonjour.publish({
      name: `RetinaX-${this.identity.peerId}`,
      type: 'retinax-p2p',
      port: this.wsPort,
      host: getLocalLanIp(),
      txt: {
        peerId: this.identity.peerId,
        displayName: this.identity.displayName,
        identityPk: this.identity.identityPkBase64,
        poolId: this.poolId,
        wsPort: String(this.wsPort)
      }
    });
  }

  async updateAnnouncement(identity: PeerIdentityProfile, poolId: string): Promise<void> {
    this.identity = identity;
    this.poolId = poolId || 'General-LAN';
    this.publishMdns();
  }

  getPeers(): DiscoveredPeer[] {
    return Array.from(this.peers.values());
  }

  async sendSignal(targetPeerId: string, envelope: SignalingEnvelope): Promise<boolean> {
    const peer = this.peers.get(targetPeerId);
    if (!peer || !peer.wsPort) return false;
    return new Promise((resolve) => {
      try {
        const ws = new WebSocket(`ws://${peer.host}:${peer.wsPort}`);
        const timer = setTimeout(() => {
          try {
            ws.close();
          } catch {
            // Ignore
          }
          resolve(false);
        }, 3000);
        ws.on('open', () => {
          ws.send(JSON.stringify(envelope), () => {
            clearTimeout(timer);
            ws.close();
            resolve(true);
          });
        });
        ws.on('error', () => {
          clearTimeout(timer);
          resolve(false);
        });
      } catch {
        resolve(false);
      }
    });
  }

  async stop(): Promise<void> {
    try {
      this.browser?.stop();
    } catch {
      // Ignore
    }
    this.browser = null;
    try {
      this.publishedService?.stop?.();
    } catch {
      // Ignore
    }
    this.publishedService = null;
    try {
      this.bonjour?.destroy();
    } catch {
      // Ignore
    }
    this.bonjour = null;
    try {
      this.wss?.close();
    } catch {
      // Ignore
    }
    this.wss = null;
    this.peers.clear();
    this.onPeersChanged([]);
  }
}

/**
 * Future WAN Signaling Adapter stub for outside-internet WebRTC connections
 * using a wss:// signaling server and STUN/TURN iceServers.
 */
export class WanSignalingTransport implements SignalingTransport {
  readonly mode: SignalingMode = 'wan';
  private config: WanSignalingConfig;

  constructor(config: WanSignalingConfig) {
    this.config = config;
  }

  async start(_identity: PeerIdentityProfile, _poolId: string): Promise<void> {
    if (!this.config.signalingServerUrl) {
      throw new Error('WAN signaling server URL (wss://...) is not configured yet.');
    }
  }

  async stop(): Promise<void> {
    // No-op stub
  }

  async updateAnnouncement(_identity: PeerIdentityProfile, _poolId: string): Promise<void> {
    // No-op stub
  }

  async sendSignal(_targetPeerId: string, _envelope: SignalingEnvelope): Promise<boolean> {
    return false;
  }
}

export class DiscoveryManager {
  private mode: SignalingMode = 'lan';
  private lanTransport: LanSignalingTransport;
  private wanConfig: WanSignalingConfig = {
    signalingServerUrl: '',
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  };
  private poolId = 'General-LAN';
  private active = false;
  private identity: PeerIdentityProfile | null = null;

  constructor(
    onPeersChanged: (peers: DiscoveredPeer[]) => void,
    onSignalReceived: (env: SignalingEnvelope) => void
  ) {
    this.lanTransport = new LanSignalingTransport(onPeersChanged, onSignalReceived);
  }

  getStatus(): {
    mode: SignalingMode;
    active: boolean;
    poolId: string;
    peers: DiscoveredPeer[];
    wanConfig: WanSignalingConfig;
  } {
    return {
      mode: this.mode,
      active: this.active,
      poolId: this.poolId,
      peers: this.lanTransport.getPeers(),
      wanConfig: this.wanConfig
    };
  }

  async start(identity: PeerIdentityProfile, mode: SignalingMode = 'lan', poolId = 'General-LAN'): Promise<void> {
    this.identity = identity;
    this.mode = mode;
    this.poolId = poolId || 'General-LAN';
    if (mode === 'lan') {
      await this.lanTransport.start(identity, this.poolId);
      this.active = true;
    } else {
      await this.lanTransport.stop();
      const wan = new WanSignalingTransport(this.wanConfig);
      await wan.start(identity, this.poolId);
      this.active = true;
    }
  }

  async setPoolId(poolId: string): Promise<void> {
    this.poolId = poolId.trim() || 'General-LAN';
    if (this.active && this.mode === 'lan' && this.identity) {
      await this.lanTransport.updateAnnouncement(this.identity, this.poolId);
    }
  }

  setWanConfig(config: WanSignalingConfig): void {
    this.wanConfig = config;
  }

  async sendSignal(targetPeerId: string, envelope: SignalingEnvelope): Promise<boolean> {
    if (this.mode === 'lan') {
      return this.lanTransport.sendSignal(targetPeerId, envelope);
    }
    return false;
  }

  async stop(): Promise<void> {
    await this.lanTransport.stop();
    this.active = false;
  }
}
