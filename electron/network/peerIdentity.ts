import * as os from 'os';
import _sodium from 'libsodium-wrappers-sumo';
import { KattabommanEngine } from '../kattabommanEngine';

export interface PeerIdentityProfile {
  peerId: string;
  displayName: string;
  identityPkBase64: string;
}

interface StoredPeerIdentity {
  peerId: string;
  displayName: string;
  publicKeyBase64: string;
  secretKeyBase64: string;
  createdAt: number;
}

const IDENTITY_BUCKET = 'identity';
const PEER_ID_DOMAIN = Buffer.from('KATTABOMMAN-PEER-ID-v1', 'utf-8');

export function derivePeerIdFromPk(publicKey: Uint8Array): string {
  const digest = _sodium.crypto_generichash(32, publicKey, PEER_ID_DOMAIN);
  const hex = Buffer.from(digest.subarray(0, 4)).toString('hex').toUpperCase();
  return `RTX-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export class PeerIdentityManager {
  private engine: KattabommanEngine;
  private cached: StoredPeerIdentity | null = null;

  constructor(engine: KattabommanEngine) {
    this.engine = engine;
  }

  async ensureIdentity(): Promise<PeerIdentityProfile> {
    await _sodium.ready;
    if (this.cached) {
      return {
        peerId: this.cached.peerId,
        displayName: this.cached.displayName,
        identityPkBase64: this.cached.publicKeyBase64
      };
    }

    const status = await this.engine.getStatus();
    if (!status.locked) {
      const loaded = await this.engine.load<StoredPeerIdentity>(IDENTITY_BUCKET);
      if (loaded?.publicKeyBase64 && loaded?.secretKeyBase64) {
        this.cached = loaded;
        return {
          peerId: loaded.peerId,
          displayName: loaded.displayName,
          identityPkBase64: loaded.publicKeyBase64
        };
      }
    }

    const kp = _sodium.crypto_sign_keypair();
    const peerId = derivePeerIdFromPk(kp.publicKey);
    const defaultName = os.userInfo().username || `RetinaX-${peerId.slice(-4)}`;
    const record: StoredPeerIdentity = {
      peerId,
      displayName: defaultName,
      publicKeyBase64: Buffer.from(kp.publicKey).toString('base64'),
      secretKeyBase64: Buffer.from(kp.privateKey).toString('base64'),
      createdAt: Date.now()
    };
    _sodium.memzero(kp.privateKey);

    this.cached = record;
    if (!status.locked) {
      await this.engine.save(IDENTITY_BUCKET, record);
    }

    return {
      peerId: record.peerId,
      displayName: record.displayName,
      identityPkBase64: record.publicKeyBase64
    };
  }

  async getProfile(): Promise<PeerIdentityProfile> {
    return this.ensureIdentity();
  }

  async setDisplayName(displayName: string): Promise<PeerIdentityProfile> {
    await this.ensureIdentity();
    const clean = displayName.trim().slice(0, 40) || this.cached!.displayName;
    this.cached = { ...this.cached!, displayName: clean };
    const status = await this.engine.getStatus();
    if (!status.locked) {
      await this.engine.save(IDENTITY_BUCKET, this.cached);
    }
    return {
      peerId: this.cached.peerId,
      displayName: this.cached.displayName,
      identityPkBase64: this.cached.publicKeyBase64
    };
  }

  async signPayload(payload: string): Promise<string> {
    await this.ensureIdentity();
    const sk = Buffer.from(this.cached!.secretKeyBase64, 'base64');
    try {
      const sig = _sodium.crypto_sign_detached(Buffer.from(payload, 'utf-8'), sk);
      return Buffer.from(sig).toString('base64');
    } finally {
      _sodium.memzero(sk);
    }
  }

  async verifyPayload(payload: string, signatureBase64: string, identityPkBase64: string): Promise<boolean> {
    await _sodium.ready;
    try {
      const sig = Buffer.from(signatureBase64, 'base64');
      const pk = Buffer.from(identityPkBase64, 'base64');
      if (sig.length !== _sodium.crypto_sign_BYTES || pk.length !== _sodium.crypto_sign_PUBLICKEYBYTES) {
        return false;
      }
      return _sodium.crypto_sign_verify_detached(sig, Buffer.from(payload, 'utf-8'), pk);
    } catch {
      return false;
    }
  }
}
