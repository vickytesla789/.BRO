import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import _sodium from 'libsodium-wrappers-sumo';

const MAGIC_BYTES = Buffer.from([0x52, 0x54, 0x58, 0x01]); // "RTX\x01"
const HEADER_SIZE = 60; // 4 (magic) + 32 (fileSalt) + 24 (nonce)
const SIZE_BUCKETS = [
  4 * 1024,        // 4 KB
  64 * 1024,       // 64 KB
  256 * 1024,      // 256 KB
  1024 * 1024,     // 1 MB
  4 * 1024 * 1024  // 4 MB
];

const ARGON2_OPSLIMIT = 3;
const ARGON2_MEMLIMIT = 64 * 1024 * 1024; // 64 MB

export interface KeySealer {
  seal(raw: Buffer): string;
  unseal(encoded: string): Buffer;
}

export interface VaultMeta {
  osSeedEncrypted: string;
  hasPin: boolean;
  pinSaltHex?: string;
  pinCheckHex?: string;
  autoLockMinutes: number;
}

export interface VaultStatus {
  version: string;
  initialized: boolean;
  locked: boolean;
  hasPin: boolean;
  autoLockMinutes: number;
}

export class RetinaXSecurityEngine {
  private vaultDir: string;
  private metaPath: string;
  private sealer: KeySealer;
  private sodiumReady = false;
  private masterKey: Uint8Array | null = null;
  private lastActivityAt = Date.now();
  private idleTimer: NodeJS.Timeout | null = null;
  private onLockCallback?: () => void;

  constructor(vaultDir: string, sealer: KeySealer) {
    this.vaultDir = vaultDir;
    this.metaPath = path.join(vaultDir, 'vault-meta.json');
    this.sealer = sealer;
  }

  async init(): Promise<void> {
    if (!this.sodiumReady) {
      await _sodium.ready;
      this.sodiumReady = true;
    }
    fs.mkdirSync(this.vaultDir, { recursive: true });
    if (!fs.existsSync(this.metaPath)) {
      const seed = _sodium.randombytes_buf(32);
      try {
        const meta: VaultMeta = {
          osSeedEncrypted: this.sealer.seal(Buffer.from(seed)),
          hasPin: false,
          autoLockMinutes: 15
        };
        fs.writeFileSync(this.metaPath, JSON.stringify(meta, null, 2), 'utf-8');
      } finally {
        _sodium.memzero(seed);
      }
    }
  }

  private readMeta(): VaultMeta | null {
    try {
      if (!fs.existsSync(this.metaPath)) return null;
      return JSON.parse(fs.readFileSync(this.metaPath, 'utf-8')) as VaultMeta;
    } catch {
      return null;
    }
  }

  private writeMeta(meta: VaultMeta): void {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    fs.writeFileSync(this.metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  }

  getStatus(): VaultStatus {
    const meta = this.readMeta();
    return {
      version: '1.0 (RTX\\x01)',
      initialized: Boolean(meta),
      locked: this.masterKey === null,
      hasPin: Boolean(meta?.hasPin),
      autoLockMinutes: meta?.autoLockMinutes ?? 15
    };
  }

  touchActivity(): void {
    this.lastActivityAt = Date.now();
  }

  startIdleMonitor(onLocked: () => void): void {
    this.onLockCallback = onLocked;
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = setInterval(() => {
      const meta = this.readMeta();
      const mins = meta?.autoLockMinutes ?? 15;
      if (mins > 0 && this.masterKey && Date.now() - this.lastActivityAt >= mins * 60_000) {
        this.lock();
      }
    }, 15_000);
    this.idleTimer.unref();
  }

  stopIdleMonitor(): void {
    if (this.idleTimer) {
      clearInterval(this.idleTimer);
      this.idleTimer = null;
    }
  }

  setAutoLockMinutes(minutes: number): void {
    const meta = this.readMeta();
    if (!meta) return;
    meta.autoLockMinutes = Math.max(0, Math.min(240, Math.round(minutes)));
    this.writeMeta(meta);
    this.touchActivity();
  }

  private deriveMasterKey(osSeed: Uint8Array, pin?: string, pinSalt?: Uint8Array): Uint8Array {
    if (!pin || !pinSalt) {
      return _sodium.crypto_generichash(32, osSeed, null);
    }
    const pinKey = _sodium.crypto_pwhash(
      32,
      pin,
      pinSalt,
      ARGON2_OPSLIMIT,
      ARGON2_MEMLIMIT,
      _sodium.crypto_pwhash_ALG_ARGON2ID13
    );
    try {
      return _sodium.crypto_generichash(32, osSeed, pinKey);
    } finally {
      _sodium.memzero(pinKey);
    }
  }

  private computePinCheck(masterKey: Uint8Array): string {
    const tag = _sodium.crypto_generichash(32, Buffer.from('RETINAX_PIN_CHECK_V1', 'utf-8'), masterKey);
    const hex = Buffer.from(tag).toString('hex');
    _sodium.memzero(tag);
    return hex;
  }

  async unlock(pin?: string): Promise<{ ok: boolean; error?: string }> {
    await this.init();
    const meta = this.readMeta();
    if (!meta) return { ok: false, error: 'Vault metadata missing.' };

    let osSeed: Buffer | null = null;
    try {
      osSeed = this.sealer.unseal(meta.osSeedEncrypted);
      if (osSeed.length !== 32) {
        return { ok: false, error: 'OS master seed corrupted.' };
      }

      if (meta.hasPin) {
        if (!pin || !pin.trim()) {
          return { ok: false, error: 'Master PIN is required.' };
        }
        if (!meta.pinSaltHex || !meta.pinCheckHex) {
          return { ok: false, error: 'PIN metadata corrupted.' };
        }
        const pinSalt = Buffer.from(meta.pinSaltHex, 'hex');
        const candidateKey = this.deriveMasterKey(osSeed, pin.trim(), pinSalt);
        const candidateCheck = this.computePinCheck(candidateKey);
        if (candidateCheck !== meta.pinCheckHex) {
          _sodium.memzero(candidateKey);
          return { ok: false, error: 'Incorrect Master PIN.' };
        }
        if (this.masterKey) _sodium.memzero(this.masterKey);
        this.masterKey = candidateKey;
      } else {
        if (this.masterKey) _sodium.memzero(this.masterKey);
        this.masterKey = this.deriveMasterKey(osSeed);
      }
      this.touchActivity();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message || 'Failed to unlock vault.' };
    } finally {
      if (osSeed) _sodium.memzero(osSeed);
    }
  }

  lock(): void {
    if (this.masterKey) {
      _sodium.memzero(this.masterKey);
      this.masterKey = null;
    }
    this.onLockCallback?.();
  }

  private sanitizeBucketName(bucketName: string): string {
    const trimmed = bucketName.trim();
    const base = path.basename(trimmed);
    if (trimmed !== base || !/^[a-zA-Z0-9_-]{1,64}$/.test(base)) {
      throw new Error(`Invalid vault bucket name: "${bucketName}"`);
    }
    return base;
  }

  private getBucketPath(bucketName: string): string {
    const safe = this.sanitizeBucketName(bucketName);
    return path.join(this.vaultDir, `${safe}.rtxvault`);
  }

  private chooseBucketSize(neededBytes: number): number {
    for (const bucket of SIZE_BUCKETS) {
      if (neededBytes <= bucket) return bucket;
    }
    const fourMb = 4 * 1024 * 1024;
    return Math.ceil(neededBytes / fourMb) * fourMb;
  }

  private encryptWithKey<T>(key: Uint8Array, data: T): Buffer {
    const jsonBuf = Buffer.from(JSON.stringify(data), 'utf-8');
    const gzBuf = zlib.gzipSync(jsonBuf);
    const totalPlainNeeded = 4 + gzBuf.length;
    const bucketSize = this.chooseBucketSize(totalPlainNeeded);

    const paddedPlain = Buffer.allocUnsafe(bucketSize);
    // Fill padding region with random noise to conceal payload length
    const noiseLen = bucketSize - totalPlainNeeded;
    if (noiseLen > 0) {
      const noise = _sodium.randombytes_buf(noiseLen);
      Buffer.from(noise).copy(paddedPlain, totalPlainNeeded);
      _sodium.memzero(noise);
    }
    paddedPlain.writeUInt32BE(gzBuf.length, 0);
    gzBuf.copy(paddedPlain, 4);

    const fileSalt = _sodium.randombytes_buf(32);
    const nonce = _sodium.randombytes_buf(24);
    const header = Buffer.concat([MAGIC_BYTES, Buffer.from(fileSalt), Buffer.from(nonce)]);
    const fileKey = _sodium.crypto_generichash(32, fileSalt, key);

    try {
      const ciphertext = _sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        paddedPlain,
        header,
        null,
        nonce,
        fileKey
      );
      return Buffer.concat([header, Buffer.from(ciphertext)]);
    } finally {
      _sodium.memzero(fileKey);
      _sodium.memzero(paddedPlain);
      _sodium.memzero(gzBuf);
      _sodium.memzero(jsonBuf);
    }
  }

  private decryptWithKey<T>(key: Uint8Array, fileBuf: Buffer): T {
    if (fileBuf.length < HEADER_SIZE + 16) {
      throw new Error('Invalid .rtxvault container: file too short.');
    }
    if (!fileBuf.subarray(0, 4).equals(MAGIC_BYTES)) {
      throw new Error('Invalid .rtxvault container: bad magic signature.');
    }

    const header = fileBuf.subarray(0, HEADER_SIZE);
    const fileSalt = fileBuf.subarray(4, 36);
    const nonce = fileBuf.subarray(36, 60);
    const ciphertext = fileBuf.subarray(60);
    const fileKey = _sodium.crypto_generichash(32, fileSalt, key);

    let paddedPlain: Uint8Array | null = null;
    try {
      paddedPlain = _sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        ciphertext,
        header,
        nonce,
        fileKey
      );
      const plainBuf = Buffer.from(paddedPlain);
      const gzLen = plainBuf.readUInt32BE(0);
      if (gzLen <= 0 || 4 + gzLen > plainBuf.length) {
        throw new Error('Invalid .rtxvault payload length.');
      }
      const gzBuf = plainBuf.subarray(4, 4 + gzLen);
      const jsonBuf = zlib.gunzipSync(gzBuf);
      try {
        return JSON.parse(jsonBuf.toString('utf-8')) as T;
      } finally {
        _sodium.memzero(jsonBuf);
      }
    } finally {
      _sodium.memzero(fileKey);
      if (paddedPlain) _sodium.memzero(paddedPlain);
    }
  }

  async save<T>(bucketName: string, data: T): Promise<void> {
    await this.init();
    if (!this.masterKey) {
      throw new Error('KATTABOMMAN Security Engine is locked.');
    }
    this.touchActivity();
    const outBuf = this.encryptWithKey(this.masterKey, data);
    const targetPath = this.getBucketPath(bucketName);
    const tmpPath = `${targetPath}.tmp`;
    fs.writeFileSync(tmpPath, outBuf);
    fs.renameSync(tmpPath, targetPath);
  }

  async load<T>(bucketName: string): Promise<T | null> {
    await this.init();
    if (!this.masterKey) {
      throw new Error('KATTABOMMAN Security Engine is locked.');
    }
    this.touchActivity();
    const targetPath = this.getBucketPath(bucketName);
    if (!fs.existsSync(targetPath)) return null;
    const fileBuf = fs.readFileSync(targetPath);
    return this.decryptWithKey<T>(this.masterKey, fileBuf);
  }

  async setPin(newPin: string, currentPin?: string): Promise<{ ok: boolean; error?: string }> {
    await this.init();
    const meta = this.readMeta();
    if (!meta) return { ok: false, error: 'Vault not initialized.' };

    if (meta.hasPin) {
      const check = await this.unlock(currentPin);
      if (!check.ok) return check;
    } else if (!this.masterKey) {
      const check = await this.unlock();
      if (!check.ok) return check;
    }

    const oldKey = this.masterKey!;
    let osSeed: Buffer | null = null;
    try {
      osSeed = this.sealer.unseal(meta.osSeedEncrypted);
      const cleanNew = newPin.trim();
      let nextKey: Uint8Array;
      let nextMeta: VaultMeta;

      if (!cleanNew) {
        nextKey = this.deriveMasterKey(osSeed);
        nextMeta = {
          ...meta,
          hasPin: false,
          pinSaltHex: undefined,
          pinCheckHex: undefined
        };
      } else {
        const pinSalt = _sodium.randombytes_buf(16);
        nextKey = this.deriveMasterKey(osSeed, cleanNew, pinSalt);
        nextMeta = {
          ...meta,
          hasPin: true,
          pinSaltHex: Buffer.from(pinSalt).toString('hex'),
          pinCheckHex: this.computePinCheck(nextKey)
        };
      }

      // Re-encrypt all existing .rtxvault files with the new master key
      const files = fs.readdirSync(this.vaultDir).filter((f) => f.endsWith('.rtxvault'));
      for (const file of files) {
        const fullPath = path.join(this.vaultDir, file);
        const decrypted = this.decryptWithKey<unknown>(oldKey, fs.readFileSync(fullPath));
        const reEncrypted = this.encryptWithKey(nextKey, decrypted);
        fs.writeFileSync(fullPath, reEncrypted);
      }

      this.writeMeta(nextMeta);
      _sodium.memzero(oldKey);
      this.masterKey = nextKey;
      this.touchActivity();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message || 'Failed to update Master PIN.' };
    } finally {
      if (osSeed) _sodium.memzero(osSeed);
    }
  }
}
