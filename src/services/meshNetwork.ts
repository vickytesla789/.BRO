import type { NetworkPeerInfo, NetworkSignalEnvelope } from '../../electron/preload';

const CHUNK_BYTES = 16 * 1024; // 16 KB encrypted chunks

export interface MeshChatMessage {
  id: string;
  scope: 'b2b' | 'pool';
  peerId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  verified: boolean;
  isSelf: boolean;
}

export interface SharedPoolFile {
  fileId: string;
  fileName: string;
  sizeBytes: number;
  sha256Hex: string;
  ownerPeerId: string;
  ownerName: string;
  poolId: string;
  progress: number;
  downloadedBytes?: Uint8Array;
  localFile?: File;
  verifiedHash?: boolean;
}

type ChannelPacket =
  | {
      type: 'pq-hello';
      x25519Pk: string;
      mlKemPk: string;
      sig: string;
    }
  | {
      type: 'pq-kem';
      kemCiphertext: string;
      sig: string;
    }
  | {
      type: 'enc-frame';
      seq: number;
      nonce: string;
      ciphertext: string;
    };

type DecryptedInner =
  | {
      kind: 'b2b-msg';
      id: string;
      text: string;
      timestamp: number;
      sig: string;
    }
  | {
      kind: 'pool-msg';
      id: string;
      poolId: string;
      text: string;
      timestamp: number;
      sig: string;
    }
  | {
      kind: 'pool-file-offer';
      fileId: string;
      fileName: string;
      sizeBytes: number;
      sha256Hex: string;
      poolId: string;
      sig: string;
    }
  | {
      kind: 'file-request';
      fileId: string;
    }
  | {
      kind: 'file-chunk';
      fileId: string;
      index: number;
      totalChunks: number;
      chunkBase64: string;
      isDirectB2B?: boolean;
      fileName?: string;
      sizeBytes?: number;
      sha256Hex?: string;
    };

interface PeerSession {
  peer: NetworkPeerInfo;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  xSk: string;
  xPk: string;
  kemSk: string;
  kemPk: string;
  peerXPk: string;
  sessionKeyB64: string | null;
  txSeq: number;
  rxSeq: number;
  connected: boolean;
}

interface IncomingFileAssembly {
  fileId: string;
  fileName: string;
  sizeBytes: number;
  sha256Hex: string;
  totalChunks: number;
  receivedChunks: Map<number, Uint8Array>;
  isDirectB2B: boolean;
  fromPeerId: string;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hash = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class MeshNetworkService {
  private myPeerId = '';
  private myDisplayName = '';
  private myPoolId = 'General-LAN';
  private peers = new Map<string, NetworkPeerInfo>();
  private sessions = new Map<string, PeerSession>();
  private messages: MeshChatMessage[] = [];
  private sharedFiles = new Map<string, SharedPoolFile>();
  private incomingFiles = new Map<string, IncomingFileAssembly>();
  private listeners = new Set<() => void>();
  private unsubSignal: (() => void) | null = null;
  private unsubPeers: (() => void) | null = null;
  private iceServers: RTCIceServer[] = [];

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  async init(): Promise<void> {
    const profile = await window.retinaxNetwork.getProfile();
    this.myPeerId = profile.peerId;
    this.myDisplayName = profile.displayName;
    const status = await window.retinaxNetwork.getDiscoveryStatus();
    this.myPoolId = status.poolId || 'General-LAN';
    this.iceServers = status.wanConfig.iceServers || [];
    for (const p of status.peers) this.peers.set(p.peerId, p);

    this.unsubPeers?.();
    this.unsubPeers = window.retinaxNetwork.onPeersChanged((list) => {
      this.peers.clear();
      for (const p of list) this.peers.set(p.peerId, p);
      this.notify();
    });

    this.unsubSignal?.();
    this.unsubSignal = window.retinaxNetwork.onSignal((env) => {
      this.handleSignal(env).catch(() => {});
    });
    this.notify();
  }

  dispose(): void {
    this.unsubPeers?.();
    this.unsubSignal?.();
    for (const s of this.sessions.values()) {
      s.sessionKeyB64 = null;
      s.pc.close();
    }
    this.sessions.clear();
  }

  getPeers(): NetworkPeerInfo[] {
    return Array.from(this.peers.values());
  }

  getMessages(scope?: 'b2b' | 'pool', peerId?: string): MeshChatMessage[] {
    if (!scope) return this.messages;
    if (scope === 'pool') return this.messages.filter((m) => m.scope === 'pool');
    return this.messages.filter((m) => m.scope === 'b2b' && (!peerId || m.peerId === peerId));
  }

  getSharedFiles(): SharedPoolFile[] {
    return Array.from(this.sharedFiles.values());
  }

  isPeerEncryptedConnected(peerId: string): boolean {
    const s = this.sessions.get(peerId);
    return Boolean(s?.connected && s.sessionKeyB64);
  }

  async setPoolId(poolId: string): Promise<void> {
    this.myPoolId = poolId.trim() || 'General-LAN';
    await window.retinaxNetwork.setPoolId(this.myPoolId);
    this.notify();
  }

  async connectPeer(peerId: string): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    const existing = this.sessions.get(peerId);
    if (existing?.connected && existing.sessionKeyB64) return;

    const session = await this.createSession(peer);
    const dc = session.pc.createDataChannel('retinax-mesh', { ordered: true });
    this.bindDataChannel(session, dc);

    const offer = await session.pc.createOffer();
    await session.pc.setLocalDescription(offer);
    await window.retinaxNetwork.sendSignal(peerId, {
      fromPeerId: this.myPeerId,
      targetPeerId: peerId,
      kind: 'offer',
      payload: offer
    });
  }

  async connectPoolMesh(): Promise<void> {
    for (const peer of this.peers.values()) {
      if (peer.poolId === this.myPoolId) {
        await this.connectPeer(peer.peerId);
      }
    }
  }

  private async createSession(peer: NetworkPeerInfo): Promise<PeerSession> {
    const prev = this.sessions.get(peer.peerId);
    if (prev) prev.pc.close();

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const keys = await window.retinaxNetwork.pqKeygen();

    const session: PeerSession = {
      peer,
      pc,
      dc: null,
      xSk: keys.xSk,
      xPk: keys.xPk,
      kemSk: keys.kemSk,
      kemPk: keys.kemPk,
      peerXPk: '',
      sessionKeyB64: null,
      txSeq: 1,
      rxSeq: 0,
      connected: false
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        window.retinaxNetwork.sendSignal(peer.peerId, {
          fromPeerId: this.myPeerId,
          targetPeerId: peer.peerId,
          kind: 'ice',
          payload: e.candidate.toJSON()
        });
      }
    };

    pc.ondatachannel = (e) => {
      this.bindDataChannel(session, e.channel);
    };

    this.sessions.set(peer.peerId, session);
    return session;
  }

  private bindDataChannel(session: PeerSession, dc: RTCDataChannel): void {
    session.dc = dc;
    dc.onopen = async () => {
      session.connected = true;
      const sig = await window.retinaxNetwork.signPayload(`${session.xPk}|${session.kemPk}`);
      const hello: ChannelPacket = {
        type: 'pq-hello',
        x25519Pk: session.xPk,
        mlKemPk: session.kemPk,
        sig
      };
      dc.send(JSON.stringify(hello));
      this.notify();
    };

    dc.onclose = () => {
      session.connected = false;
      this.notify();
    };

    dc.onmessage = async (ev) => {
      try {
        const pkt = JSON.parse(String(ev.data)) as ChannelPacket;
        if (pkt.type === 'pq-hello') {
          const ok = await window.retinaxNetwork.verifyPayload(
            `${pkt.x25519Pk}|${pkt.mlKemPk}`,
            pkt.sig,
            session.peer.identityPkBase64
          );
          if (!ok) return;
          session.peerXPk = pkt.x25519Pk;

          if (this.myPeerId < session.peer.peerId) {
            const { kemCiphertext, sessionKey } = await window.retinaxNetwork.pqEncapsulate(
              session.xSk,
              pkt.x25519Pk,
              pkt.mlKemPk
            );
            session.sessionKeyB64 = sessionKey;
            const sig = await window.retinaxNetwork.signPayload(kemCiphertext);
            dc.send(JSON.stringify({ type: 'pq-kem', kemCiphertext, sig } satisfies ChannelPacket));
            this.notify();
          }
          return;
        }

        if (pkt.type === 'pq-kem') {
          const ok = await window.retinaxNetwork.verifyPayload(
            pkt.kemCiphertext,
            pkt.sig,
            session.peer.identityPkBase64
          );
          if (!ok || !session.peerXPk) return;
          session.sessionKeyB64 = await window.retinaxNetwork.pqDecapsulate(
            session.xSk,
            session.peerXPk,
            session.kemSk,
            pkt.kemCiphertext
          );
          this.notify();
          return;
        }

        if (pkt.type === 'enc-frame' && session.sessionKeyB64) {
          if (pkt.seq <= session.rxSeq) return;
          session.rxSeq = pkt.seq;
          const plainB64 = await window.retinaxNetwork.aeadDecrypt(
            session.sessionKeyB64,
            pkt.seq,
            pkt.nonce,
            pkt.ciphertext
          );
          const inner = JSON.parse(new TextDecoder().decode(fromBase64(plainB64))) as DecryptedInner;
          await this.handleDecryptedInner(session.peer, inner);
        }
      } catch {
        // Ignore malformed/unauthenticated frames
      }
    };
  }

  private async handleSignal(env: NetworkSignalEnvelope): Promise<void> {
    const peer = this.peers.get(env.fromPeerId);
    if (!peer) return;

    if (env.kind === 'offer') {
      const session = await this.createSession(peer);
      await session.pc.setRemoteDescription(new RTCSessionDescription(env.payload as RTCSessionDescriptionInit));
      const answer = await session.pc.createAnswer();
      await session.pc.setLocalDescription(answer);
      await window.retinaxNetwork.sendSignal(peer.peerId, {
        fromPeerId: this.myPeerId,
        targetPeerId: peer.peerId,
        kind: 'answer',
        payload: answer
      });
    } else if (env.kind === 'answer') {
      const session = this.sessions.get(peer.peerId);
      if (session) {
        await session.pc.setRemoteDescription(new RTCSessionDescription(env.payload as RTCSessionDescriptionInit));
      }
    } else if (env.kind === 'ice') {
      const session = this.sessions.get(peer.peerId);
      if (session) {
        await session.pc.addIceCandidate(new RTCIceCandidate(env.payload as RTCIceCandidateInit));
      }
    }
  }

  private async sendEncrypted(peerId: string, inner: DecryptedInner): Promise<boolean> {
    const session = this.sessions.get(peerId);
    if (!session?.dc || session.dc.readyState !== 'open' || !session.sessionKeyB64) return false;
    const seq = session.txSeq++;
    const plainBytes = new TextEncoder().encode(JSON.stringify(inner));
    const { nonce, ciphertext } = await window.retinaxNetwork.aeadEncrypt(
      session.sessionKeyB64,
      seq,
      toBase64(plainBytes)
    );
    plainBytes.fill(0);
    const frame: ChannelPacket = { type: 'enc-frame', seq, nonce, ciphertext };
    session.dc.send(JSON.stringify(frame));
    return true;
  }

  private async handleDecryptedInner(peer: NetworkPeerInfo, inner: DecryptedInner): Promise<void> {
    if (inner.kind === 'b2b-msg') {
      const verified = await window.retinaxNetwork.verifyPayload(
        `${inner.id}|${inner.text}|${inner.timestamp}`,
        inner.sig,
        peer.identityPkBase64
      );
      this.messages.push({
        id: inner.id,
        scope: 'b2b',
        peerId: peer.peerId,
        senderId: peer.peerId,
        senderName: peer.displayName,
        text: inner.text,
        timestamp: inner.timestamp,
        verified,
        isSelf: false
      });
      this.notify();
    } else if (inner.kind === 'pool-msg') {
      if (inner.poolId !== this.myPoolId) return;
      const verified = await window.retinaxNetwork.verifyPayload(
        `${inner.id}|${inner.poolId}|${inner.text}|${inner.timestamp}`,
        inner.sig,
        peer.identityPkBase64
      );
      this.messages.push({
        id: inner.id,
        scope: 'pool',
        peerId: peer.peerId,
        senderId: peer.peerId,
        senderName: peer.displayName,
        text: inner.text,
        timestamp: inner.timestamp,
        verified,
        isSelf: false
      });
      this.notify();
    } else if (inner.kind === 'pool-file-offer') {
      const verified = await window.retinaxNetwork.verifyPayload(
        `${inner.fileId}|${inner.fileName}|${inner.sizeBytes}|${inner.sha256Hex}`,
        inner.sig,
        peer.identityPkBase64
      );
      if (!verified) return;
      this.sharedFiles.set(inner.fileId, {
        fileId: inner.fileId,
        fileName: inner.fileName,
        sizeBytes: inner.sizeBytes,
        sha256Hex: inner.sha256Hex,
        ownerPeerId: peer.peerId,
        ownerName: peer.displayName,
        poolId: inner.poolId,
        progress: 0
      });
      this.notify();
    } else if (inner.kind === 'file-request') {
      const fileRec = this.sharedFiles.get(inner.fileId);
      if (!fileRec?.localFile) return;
      const buf = new Uint8Array(await fileRec.localFile.arrayBuffer());
      const totalChunks = Math.max(1, Math.ceil(buf.length / CHUNK_BYTES));
      for (let i = 0; i < totalChunks; i++) {
        const slice = buf.subarray(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES);
        await this.sendEncrypted(peer.peerId, {
          kind: 'file-chunk',
          fileId: fileRec.fileId,
          index: i,
          totalChunks,
          chunkBase64: toBase64(slice)
        });
      }
    } else if (inner.kind === 'file-chunk') {
      let asm = this.incomingFiles.get(inner.fileId);
      if (!asm) {
        const existing = this.sharedFiles.get(inner.fileId);
        asm = {
          fileId: inner.fileId,
          fileName: inner.fileName || existing?.fileName || 'shared-file',
          sizeBytes: inner.sizeBytes || existing?.sizeBytes || 0,
          sha256Hex: inner.sha256Hex || existing?.sha256Hex || '',
          totalChunks: inner.totalChunks,
          receivedChunks: new Map(),
          isDirectB2B: Boolean(inner.isDirectB2B),
          fromPeerId: peer.peerId
        };
        this.incomingFiles.set(inner.fileId, asm);
      }
      asm.receivedChunks.set(inner.index, fromBase64(inner.chunkBase64));
      const pct = Math.round((asm.receivedChunks.size / asm.totalChunks) * 100);
      const sf = this.sharedFiles.get(inner.fileId);
      if (sf) {
        sf.progress = pct;
        this.notify();
      }
      if (asm.receivedChunks.size === asm.totalChunks) {
        const totalLen = Array.from(asm.receivedChunks.values()).reduce((a, b) => a + b.length, 0);
        const merged = new Uint8Array(totalLen);
        let offset = 0;
        for (let i = 0; i < asm.totalChunks; i++) {
          const part = asm.receivedChunks.get(i)!;
          merged.set(part, offset);
          offset += part.length;
        }
        const actualHash = await sha256Hex(merged);
        const verifiedHash = !asm.sha256Hex || actualHash === asm.sha256Hex;
        this.sharedFiles.set(inner.fileId, {
          fileId: asm.fileId,
          fileName: asm.fileName,
          sizeBytes: merged.length,
          sha256Hex: actualHash,
          ownerPeerId: peer.peerId,
          ownerName: peer.displayName,
          poolId: this.myPoolId,
          progress: 100,
          downloadedBytes: merged,
          verifiedHash
        });
        this.incomingFiles.delete(inner.fileId);
        this.notify();
      }
    }
  }

  async sendB2BMessage(peerId: string, text: string): Promise<boolean> {
    if (!text.trim()) return false;
    const id = `b2b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = Date.now();
    const sig = await window.retinaxNetwork.signPayload(`${id}|${text}|${timestamp}`);
    const sent = await this.sendEncrypted(peerId, { kind: 'b2b-msg', id, text, timestamp, sig });
    if (sent) {
      this.messages.push({
        id,
        scope: 'b2b',
        peerId,
        senderId: this.myPeerId,
        senderName: this.myDisplayName,
        text,
        timestamp,
        verified: true,
        isSelf: true
      });
      this.notify();
    }
    return sent;
  }

  async sendB2BFile(peerId: string, file: File): Promise<boolean> {
    const buf = new Uint8Array(await file.arrayBuffer());
    const hash = await sha256Hex(buf);
    const fileId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const totalChunks = Math.max(1, Math.ceil(buf.length / CHUNK_BYTES));
    for (let i = 0; i < totalChunks; i++) {
      const slice = buf.subarray(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES);
      const ok = await this.sendEncrypted(peerId, {
        kind: 'file-chunk',
        fileId,
        index: i,
        totalChunks,
        chunkBase64: toBase64(slice),
        isDirectB2B: true,
        fileName: file.name,
        sizeBytes: buf.length,
        sha256Hex: hash
      });
      if (!ok) return false;
    }
    return true;
  }

  async sendPoolMessage(text: string): Promise<void> {
    if (!text.trim()) return;
    const id = `pool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = Date.now();
    const sig = await window.retinaxNetwork.signPayload(`${id}|${this.myPoolId}|${text}|${timestamp}`);
    for (const peer of this.peers.values()) {
      if (peer.poolId === this.myPoolId) {
        await this.sendEncrypted(peer.peerId, {
          kind: 'pool-msg',
          id,
          poolId: this.myPoolId,
          text,
          timestamp,
          sig
        });
      }
    }
    this.messages.push({
      id,
      scope: 'pool',
      peerId: this.myPeerId,
      senderId: this.myPeerId,
      senderName: this.myDisplayName,
      text,
      timestamp,
      verified: true,
      isSelf: true
    });
    this.notify();
  }

  async publishPoolFile(file: File): Promise<void> {
    const buf = new Uint8Array(await file.arrayBuffer());
    const hash = await sha256Hex(buf);
    const fileId = `poolfile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const sig = await window.retinaxNetwork.signPayload(`${fileId}|${file.name}|${buf.length}|${hash}`);

    this.sharedFiles.set(fileId, {
      fileId,
      fileName: file.name,
      sizeBytes: buf.length,
      sha256Hex: hash,
      ownerPeerId: this.myPeerId,
      ownerName: this.myDisplayName,
      poolId: this.myPoolId,
      progress: 100,
      localFile: file,
      verifiedHash: true
    });

    for (const peer of this.peers.values()) {
      if (peer.poolId === this.myPoolId) {
        await this.sendEncrypted(peer.peerId, {
          kind: 'pool-file-offer',
          fileId,
          fileName: file.name,
          sizeBytes: buf.length,
          sha256Hex: hash,
          poolId: this.myPoolId,
          sig
        });
      }
    }
    this.notify();
  }

  async requestPoolFile(fileId: string): Promise<void> {
    const rec = this.sharedFiles.get(fileId);
    if (!rec || rec.ownerPeerId === this.myPeerId) return;
    await this.sendEncrypted(rec.ownerPeerId, { kind: 'file-request', fileId });
  }
}
