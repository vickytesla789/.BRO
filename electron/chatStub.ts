import * as crypto from 'crypto';
import * as os from 'os';
import WebSocket, { WebSocketServer } from 'ws';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ml_kem768 } = require('@noble/post-quantum/ml-kem.js') as {
  ml_kem768: {
    keygen: () => { publicKey: Uint8Array; secretKey: Uint8Array };
    encapsulate: (publicKey: Uint8Array) => { cipherText: Uint8Array; sharedSecret: Uint8Array };
    decapsulate: (cipherText: Uint8Array, secretKey: Uint8Array) => Uint8Array;
  };
};
import {
  ChatEncryptedDemoResult,
  ChatIdentityStub,
  ChatRoomMessage,
  ChatRoomState
} from '../shared/types';

interface PeerRecord {
  deviceId: string;
  fingerprint: string;
  publicKey: crypto.KeyObject;
  mlKemPublicKey?: Uint8Array;
  x25519Secret: Buffer;
  sharedKey: Buffer;
  pqActive: boolean;
}

type WirePacket =
  | {
      type: 'hello';
      deviceId: string;
      fingerprint: string;
      publicKeyBase64: string;
      mlKemPublicKeyBase64?: string;
    }
  | {
      type: 'pq-kem';
      senderId: string;
      targetId: string;
      kemCiphertextBase64: string;
    }
  | {
      type: 'msg';
      id: string;
      senderId: string;
      senderFingerprint: string;
      targetId: string;
      iv: string;
      msgSalt?: string;
      ciphertext: string;
      authTag: string;
      timestamp: number;
    };

function getLanIp(): string {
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

/**
 * Inbuilt E2E Encrypted Chat Engine.
 * Uses X25519 ECDH key agreement + AES-256-GCM authenticated encryption.
 * Supports hosting or joining a WebSocket relay room where the relay only sees ciphertext.
 */
export class EncryptedChatStub {
  private privateKey: crypto.KeyObject;
  private publicKey: crypto.KeyObject;
  private mlKemPublicKey: Uint8Array;
  private mlKemSecretKey: Uint8Array;
  private knightLayerEnabled = true;
  private deviceId: string;
  private fingerprint: string;
  private publicKeyBase64: string;
  private mlKemPublicKeyBase64: string;

  private wss: WebSocketServer | null = null;
  private ws: WebSocket | null = null;
  private relayHellos = new Map<WebSocket, string>();
  private peers = new Map<string, PeerRecord>();
  private messages: ChatRoomMessage[] = [];
  private status: ChatRoomState['status'] = 'disconnected';
  private roomUrl = '';
  private lastError?: string;
  private onStateChange?: (state: ChatRoomState) => void;

  constructor(onStateChange?: (state: ChatRoomState) => void) {
    this.onStateChange = onStateChange;
    const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
    this.publicKey = publicKey;
    this.privateKey = privateKey;

    const kem = ml_kem768.keygen();
    this.mlKemPublicKey = kem.publicKey;
    this.mlKemSecretKey = kem.secretKey;
    this.mlKemPublicKeyBase64 = Buffer.from(kem.publicKey).toString('base64');

    const pubDer = publicKey.export({ type: 'spki', format: 'der' });
    this.publicKeyBase64 = pubDer.toString('base64');

    const hash = crypto.createHash('sha256').update(pubDer).digest();
    this.deviceId = hash.subarray(0, 8).toString('hex');
    this.fingerprint = Array.from(hash.subarray(0, 12))
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(':');
  }

  setKnightLayerEnabled(enabled: boolean): void {
    this.knightLayerEnabled = enabled;
  }

  setListener(cb: (state: ChatRoomState) => void): void {
    this.onStateChange = cb;
  }

  getIdentity(): ChatIdentityStub {
    return {
      deviceId: this.deviceId,
      fingerprint: this.fingerprint,
      publicKeyBase64: this.publicKeyBase64,
      algorithm: this.knightLayerEnabled
        ? 'X25519 + ML-KEM-768 (HKDF-SHA256 Ratchet)'
        : 'X25519 + AES-256-GCM'
    };
  }

  getRoomState(): ChatRoomState {
    return {
      status: this.status,
      roomUrl: this.roomUrl,
      peerCount: this.peers.size,
      peerFingerprints: Array.from(this.peers.values()).map((p) => p.fingerprint),
      messages: this.messages,
      error: this.lastError
    };
  }

  private emit(): void {
    this.onStateChange?.(this.getRoomState());
  }

  private deriveSharedKey(peerPublicKey: crypto.KeyObject): { x25519Secret: Buffer; sharedKey: Buffer } {
    const x25519Secret = crypto.diffieHellman({
      privateKey: this.privateKey,
      publicKey: peerPublicKey
    });
    const sharedKey = crypto.createHash('sha256').update(x25519Secret).digest();
    return { x25519Secret, sharedKey };
  }

  private deriveHybridKey(x25519Secret: Buffer, kemSecret: Uint8Array): Buffer {
    const combined = Buffer.concat([x25519Secret, Buffer.from(kemSecret)]);
    try {
      const derived = crypto.hkdfSync(
        'sha256',
        combined,
        Buffer.from('KATTABOMMAN-PQ-SALT-v1', 'utf-8'),
        Buffer.from('KATTABOMMAN-PQ-HYBRID-v1', 'utf-8'),
        32
      );
      return Buffer.from(derived);
    } finally {
      combined.fill(0);
    }
  }

  private ratchetMessageKey(rootKey: Buffer, msgSalt?: Buffer): Buffer {
    if (!msgSalt || msgSalt.length === 0) return rootKey;
    const derived = crypto.hkdfSync(
      'sha256',
      rootKey,
      msgSalt,
      Buffer.from('KATTABOMMAN-MSG-RATCHET-v1', 'utf-8'),
      32
    );
    return Buffer.from(derived);
  }

  hostRoom(port = 0): Promise<ChatRoomState> {
    this.leaveRoom();
    this.lastError = undefined;

    return new Promise((resolve) => {
      const server = new WebSocketServer({ host: '0.0.0.0', port });
      this.wss = server;

      server.on('connection', (client) => {
        // Replay cached hello packets from already-connected peers so late joiners pair immediately
        for (const [other, helloRaw] of this.relayHellos.entries()) {
          if (other !== client && other.readyState === WebSocket.OPEN && client.readyState === WebSocket.OPEN) {
            client.send(helloRaw);
          }
        }
        client.on('message', (raw) => {
          const text = raw.toString();
          try {
            const parsed = JSON.parse(text) as { type?: string };
            if (parsed.type === 'hello') {
              this.relayHellos.set(client, text);
            }
          } catch {
            // Ignore non-JSON
          }
          // Pure blind relay: broadcast to all other connected sockets
          for (const other of server.clients) {
            if (other !== client && other.readyState === WebSocket.OPEN) {
              other.send(text);
            }
          }
        });
        client.on('close', () => {
          this.relayHellos.delete(client);
        });
      });

      server.on('listening', () => {
        const addr = server.address();
        const boundPort = typeof addr === 'object' && addr ? addr.port : 9443;
        const lanIp = getLanIp();
        this.roomUrl = `ws://${lanIp}:${boundPort}`;
        this.connectSocket(`ws://127.0.0.1:${boundPort}`, 'hosting').then(resolve);
      });

      server.on('error', (err) => {
        this.lastError = err.message;
        this.status = 'disconnected';
        this.emit();
        resolve(this.getRoomState());
      });
    });
  }

  joinRoom(url: string): Promise<ChatRoomState> {
    this.leaveRoom();
    this.lastError = undefined;
    let clean = url.trim();
    if (clean && !/^wss?:\/\//i.test(clean)) {
      clean = `ws://${clean}`;
    }
    this.roomUrl = clean;
    return this.connectSocket(this.roomUrl, 'connected');
  }

  private connectSocket(targetUrl: string, targetStatus: 'hosting' | 'connected'): Promise<ChatRoomState> {
    return new Promise((resolve) => {
      let settled = false;
      const done = (st: ChatRoomState) => {
        if (settled) return;
        settled = true;
        resolve(st);
      };
      try {
        const socket = new WebSocket(targetUrl, { handshakeTimeout: 6000 });
        this.ws = socket;

        socket.on('open', () => {
          this.status = targetStatus;
          this.sendHello();
          this.emit();
          done(this.getRoomState());
        });

        socket.on('message', (raw) => {
          this.handleWireMessage(raw.toString());
        });

        socket.on('close', () => {
          if (this.ws === socket) {
            this.status = 'disconnected';
            this.peers.clear();
            this.emit();
            done(this.getRoomState());
          }
        });

        socket.on('error', (err) => {
          this.lastError = err.message;
          this.status = 'disconnected';
          this.emit();
          done(this.getRoomState());
        });
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Invalid WebSocket URL';
        this.status = 'disconnected';
        this.emit();
        done(this.getRoomState());
      }
    });
  }

  private sendHello(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const packet: WirePacket = {
      type: 'hello',
      deviceId: this.deviceId,
      fingerprint: this.fingerprint,
      publicKeyBase64: this.publicKeyBase64,
      ...(this.knightLayerEnabled ? { mlKemPublicKeyBase64: this.mlKemPublicKeyBase64 } : {})
    };
    this.ws.send(JSON.stringify(packet));
  }

  private handleWireMessage(raw: string): void {
    try {
      const packet = JSON.parse(raw) as WirePacket;
      if (packet.type === 'hello') {
        if (packet.deviceId === this.deviceId) return;
        const alreadyKnown = this.peers.has(packet.deviceId);
        const pubDer = Buffer.from(packet.publicKeyBase64, 'base64');
        const peerPubKey = crypto.createPublicKey({ key: pubDer, type: 'spki', format: 'der' });
        const { x25519Secret, sharedKey } = this.deriveSharedKey(peerPubKey);
        const mlKemPub = packet.mlKemPublicKeyBase64
          ? new Uint8Array(Buffer.from(packet.mlKemPublicKeyBase64, 'base64'))
          : undefined;

        const peerRec: PeerRecord = {
          deviceId: packet.deviceId,
          fingerprint: packet.fingerprint,
          publicKey: peerPubKey,
          mlKemPublicKey: mlKemPub,
          x25519Secret,
          sharedKey,
          pqActive: false
        };

        if (this.knightLayerEnabled && mlKemPub && this.deviceId < packet.deviceId && this.ws?.readyState === WebSocket.OPEN) {
          const { cipherText, sharedSecret } = ml_kem768.encapsulate(mlKemPub);
          peerRec.sharedKey = this.deriveHybridKey(x25519Secret, sharedSecret);
          peerRec.pqActive = true;
          sharedSecret.fill(0);
          const kemPacket: WirePacket = {
            type: 'pq-kem',
            senderId: this.deviceId,
            targetId: packet.deviceId,
            kemCiphertextBase64: Buffer.from(cipherText).toString('base64')
          };
          this.ws.send(JSON.stringify(kemPacket));
        }

        this.peers.set(packet.deviceId, peerRec);

        if (!alreadyKnown) {
          this.sendHello();
        }
        this.emit();
        return;
      }

      if (packet.type === 'pq-kem' && packet.targetId === this.deviceId) {
        const peer = this.peers.get(packet.senderId);
        if (!peer) return;
        const cipherBytes = new Uint8Array(Buffer.from(packet.kemCiphertextBase64, 'base64'));
        const kemSecret = ml_kem768.decapsulate(cipherBytes, this.mlKemSecretKey);
        peer.sharedKey = this.deriveHybridKey(peer.x25519Secret, kemSecret);
        peer.pqActive = true;
        kemSecret.fill(0);
        this.emit();
        return;
      }

      if (packet.type === 'msg' && packet.targetId === this.deviceId) {
        const peer = this.peers.get(packet.senderId);
        if (!peer) return;

        const msgSalt = packet.msgSalt ? Buffer.from(packet.msgSalt, 'base64') : undefined;
        const msgKey = this.ratchetMessageKey(peer.sharedKey, msgSalt);
        try {
          const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            msgKey,
            Buffer.from(packet.iv, 'base64')
          );
          decipher.setAuthTag(Buffer.from(packet.authTag, 'base64'));
          const decrypted = Buffer.concat([
            decipher.update(Buffer.from(packet.ciphertext, 'base64')),
            decipher.final()
          ]).toString('utf8');

          this.messages.push({
            id: packet.id,
            senderId: packet.senderId,
            senderFingerprint: packet.senderFingerprint,
            text: decrypted,
            timestamp: packet.timestamp,
            isSelf: false,
            ciphertextPreview: packet.ciphertext.slice(0, 20) + '...'
          });
          if (this.messages.length > 200) this.messages = this.messages.slice(-200);
          this.emit();
        } finally {
          if (msgKey !== peer.sharedKey) msgKey.fill(0);
        }
      }
    } catch {
      // Ignore malformed or unauthenticated packets
    }
  }

  sendMessage(plaintext: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !plaintext.trim()) return false;
    const msgId = crypto.randomBytes(6).toString('hex');
    const now = Date.now();
    let previewCipher = '';

    for (const peer of this.peers.values()) {
      const iv = crypto.randomBytes(12);
      const msgSalt = this.knightLayerEnabled ? crypto.randomBytes(16) : undefined;
      const msgKey = this.ratchetMessageKey(peer.sharedKey, msgSalt);
      try {
        const cipher = crypto.createCipheriv('aes-256-gcm', msgKey, iv);
        const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
        const authTag = cipher.getAuthTag();
        if (!previewCipher) previewCipher = encrypted.toString('base64').slice(0, 20) + '...';

        const envelope: WirePacket = {
          type: 'msg',
          id: msgId,
          senderId: this.deviceId,
          senderFingerprint: this.fingerprint,
          targetId: peer.deviceId,
          iv: iv.toString('base64'),
          ...(msgSalt ? { msgSalt: msgSalt.toString('base64') } : {}),
          ciphertext: encrypted.toString('base64'),
          authTag: authTag.toString('base64'),
          timestamp: now
        };
        this.ws.send(JSON.stringify(envelope));
      } finally {
        if (msgKey !== peer.sharedKey) msgKey.fill(0);
      }
    }

    this.messages.push({
      id: msgId,
      senderId: this.deviceId,
      senderFingerprint: this.fingerprint,
      text: plaintext,
      timestamp: now,
      isSelf: true,
      ciphertextPreview: previewCipher || '(no peers connected yet)'
    });
    this.emit();
    return true;
  }

  leaveRoom(): void {
    try {
      this.ws?.close();
    } catch {
      // Ignore
    }
    this.ws = null;
    try {
      this.wss?.close();
    } catch {
      // Ignore
    }
    this.wss = null;
    this.relayHellos.clear();
    this.peers.clear();
    this.status = 'disconnected';
    this.roomUrl = '';
    this.emit();
  }

  runEncryptionRoundTrip(plaintext: string): ChatEncryptedDemoResult {
    const ephemeralPeer = crypto.generateKeyPairSync('x25519');
    const { x25519Secret: senderX, sharedKey: senderClassical } = this.deriveSharedKey(ephemeralPeer.publicKey);
    const receiverX = crypto.diffieHellman({
      privateKey: ephemeralPeer.privateKey,
      publicKey: this.publicKey
    });

    let senderRoot: Buffer = senderClassical;
    let receiverRoot: Buffer = crypto.createHash('sha256').update(receiverX).digest();

    if (this.knightLayerEnabled) {
      const { cipherText, sharedSecret: kemSender } = ml_kem768.encapsulate(this.mlKemPublicKey);
      const kemReceiver = ml_kem768.decapsulate(cipherText, this.mlKemSecretKey);
      senderRoot = this.deriveHybridKey(senderX, kemSender);
      receiverRoot = this.deriveHybridKey(receiverX, kemReceiver);
      kemSender.fill(0);
      kemReceiver.fill(0);
    }

    const msgSalt = this.knightLayerEnabled ? crypto.randomBytes(16) : undefined;
    const senderKey = this.ratchetMessageKey(senderRoot, msgSalt);
    const receiverKey = this.ratchetMessageKey(receiverRoot, msgSalt);

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', senderKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const decipher = crypto.createDecipheriv('aes-256-gcm', receiverKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');

    if (senderKey !== senderRoot) senderKey.fill(0);
    if (receiverKey !== receiverRoot) receiverKey.fill(0);

    return {
      ciphertextBase64: encrypted.toString('base64'),
      ivBase64: iv.toString('base64'),
      authTagBase64: authTag.toString('base64'),
      decryptedPreview: decrypted
    };
  }
}
