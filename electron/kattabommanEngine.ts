import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import { existsSync } from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import _sodium from 'libsodium-wrappers-sumo';
import { getDeviceFingerprint, getFingerprintTag } from './hardwareFingerprint';

const MAGIC_KTBM = Buffer.from([0x4b, 0x54, 0x42, 0x4d]); // "KTBM"
const KNIGHT_STREAM_MAGIC = Buffer.from([0x4b, 0x4e, 0x30, 0x33]); // "KN03"
const HEADER_SIZE = 92; // 4 (magic) + 32 (fpTag) + 32 (fileSalt) + 24 (nonce)
const CHUNK_SIZE = 16 * 1024; // 16 KB streaming chunks
const SIZE_BUCKETS = [
  4 * 1024,   // 4 KB
  64 * 1024,  // 64 KB
  1024 * 1024 // 1 MB
];

const ARGON2_OPSLIMIT = 3;
const ARGON2_MEMLIMIT = 64 * 1024 * 1024; // 64 MB

export interface AsyncKeySealer {
  sealAsync(raw: Buffer): Promise<string>;
  unsealAsync(encoded: string): Promise<Buffer>;
}

export interface KattabommanMeta {
  osSeedEncrypted: string;
  hasPin: boolean;
  pinSaltHex?: string;
  pinCheckHex?: string;
  autoLockMinutes: number;
  knightLayerEnabled?: boolean;
}

export interface KattabommanStatus {
  version: string;
  format: 'KTBM';
  initialized: boolean;
  locked: boolean;
  hasPin: boolean;
  autoLockMinutes: number;
  knightLayerEnabled: boolean;
}

export class KattabommanEngine {
  private vaultDir: string;
  private metaPath: string;
  private sealer: AsyncKeySealer;
  private sodiumReady = false;
  private masterKey: Uint8Array | null = null;
  private cachedFingerprint: Uint8Array | null = null;
  private cachedFingerprintTag: Uint8Array | null = null;
  private lastActivityAt = Date.now();
  private idleTimer: NodeJS.Timeout | null = null;
  private onLockCallback?: () => void;

  constructor(vaultDir: string, sealer: AsyncKeySealer) {
    this.vaultDir = vaultDir;
    this.metaPath = path.join(vaultDir, 'kattabomman-meta.json');
    this.sealer = sealer;
  }

  private async ensureReady(): Promise<void> {
    if (!this.sodiumReady) {
      await _sodium.ready;
      this.sodiumReady = true;
    }
    if (!this.cachedFingerprint || !this.cachedFingerprintTag) {
      this.cachedFingerprint = await getDeviceFingerprint();
      this.cachedFingerprintTag = getFingerprintTag(this.cachedFingerprint);
    }
  }

  async init(): Promise<void> {
    await this.ensureReady();
    await fs.mkdir(this.vaultDir, { recursive: true });
    if (!existsSync(this.metaPath)) {
      const seed = _sodium.randombytes_buf(32);
      try {
        const meta: KattabommanMeta = {
          osSeedEncrypted: await this.sealer.sealAsync(Buffer.from(seed)),
          hasPin: false,
          autoLockMinutes: 15,
          knightLayerEnabled: true
        };
        await fs.writeFile(this.metaPath, JSON.stringify(meta, null, 2), 'utf-8');
      } finally {
        _sodium.memzero(seed);
      }
    }
  }

  private async readMeta(): Promise<KattabommanMeta | null> {
    try {
      if (!existsSync(this.metaPath)) return null;
      const raw = await fs.readFile(this.metaPath, 'utf-8');
      return JSON.parse(raw) as KattabommanMeta;
    } catch {
      return null;
    }
  }

  private async writeMeta(meta: KattabommanMeta): Promise<void> {
    await fs.mkdir(this.vaultDir, { recursive: true });
    await fs.writeFile(this.metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  }

  async getStatus(): Promise<KattabommanStatus> {
    const meta = await this.readMeta();
    return {
      version: '3.0 (KTBM-KNIGHT)',
      format: 'KTBM',
      initialized: Boolean(meta),
      locked: this.masterKey === null,
      hasPin: Boolean(meta?.hasPin),
      autoLockMinutes: meta?.autoLockMinutes ?? 15,
      knightLayerEnabled: meta?.knightLayerEnabled !== false
    };
  }

  async setKnightLayer(enabled: boolean): Promise<void> {
    await this.init();
    const meta = await this.readMeta();
    if (!meta) return;
    meta.knightLayerEnabled = enabled;
    await this.writeMeta(meta);
    this.touchActivity();
  }

  touchActivity(): void {
    this.lastActivityAt = Date.now();
  }

  startIdleMonitor(onLocked: () => void): void {
    this.onLockCallback = onLocked;
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = setInterval(async () => {
      const meta = await this.readMeta();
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

  async setAutoLockMinutes(minutes: number): Promise<void> {
    const meta = await this.readMeta();
    if (!meta) return;
    meta.autoLockMinutes = Math.max(0, Math.min(240, Math.round(minutes)));
    await this.writeMeta(meta);
    this.touchActivity();
  }

  private deriveMachineMasterKey(
    osSeed: Uint8Array,
    deviceFp: Uint8Array,
    pinBytes?: Uint8Array,
    pinSalt?: Uint8Array
  ): Uint8Array {
    const combined = Buffer.concat([Buffer.from(osSeed), Buffer.from(deviceFp)]);
    try {
      if (!pinBytes || pinBytes.length === 0 || !pinSalt) {
        return _sodium.crypto_generichash(32, combined, null);
      }
      const pinKey = _sodium.crypto_pwhash(
        32,
        pinBytes,
        pinSalt,
        ARGON2_OPSLIMIT,
        ARGON2_MEMLIMIT,
        _sodium.crypto_pwhash_ALG_ARGON2ID13
      );
      try {
        return _sodium.crypto_generichash(32, combined, pinKey);
      } finally {
        _sodium.memzero(pinKey);
      }
    } finally {
      _sodium.memzero(combined);
    }
  }

  private toPinBytes(pin?: Uint8Array | string): Uint8Array | undefined {
    if (!pin) return undefined;
    if (pin instanceof Uint8Array) return pin;
    const trimmed = pin.trim();
    if (!trimmed) return undefined;
    return new Uint8Array(Buffer.from(trimmed, 'utf-8'));
  }

  private computePinCheck(masterKey: Uint8Array): string {
    const tag = _sodium.crypto_generichash(32, Buffer.from('KATTABOMMAN_PIN_V2', 'utf-8'), masterKey);
    const hex = Buffer.from(tag).toString('hex');
    _sodium.memzero(tag);
    return hex;
  }

  async unlock(pin?: Uint8Array | string): Promise<{ ok: boolean; error?: string }> {
    await this.init();
    const meta = await this.readMeta();
    if (!meta) return { ok: false, error: 'Kattabomman vault metadata missing.' };

    const pinBytes = this.toPinBytes(pin);
    let rawOsKey: Buffer | null = null;
    try {
      rawOsKey = await this.sealer.unsealAsync(meta.osSeedEncrypted);
      if (rawOsKey.length !== 32) {
        return { ok: false, error: 'OS master seed corrupted.' };
      }

      if (meta.hasPin) {
        if (!pinBytes || pinBytes.length === 0) {
          return { ok: false, error: 'Master PIN is required.' };
        }
        if (!meta.pinSaltHex || !meta.pinCheckHex) {
          return { ok: false, error: 'PIN metadata corrupted.' };
        }
        const pinSalt = Buffer.from(meta.pinSaltHex, 'hex');
        const candidateKey = this.deriveMachineMasterKey(
          rawOsKey,
          this.cachedFingerprint!,
          pinBytes,
          pinSalt
        );
        const candidateCheck = this.computePinCheck(candidateKey);
        if (candidateCheck !== meta.pinCheckHex) {
          _sodium.memzero(candidateKey);
          return { ok: false, error: 'Incorrect Master PIN.' };
        }
        if (this.masterKey) _sodium.memzero(this.masterKey);
        this.masterKey = candidateKey;
      } else {
        if (this.masterKey) _sodium.memzero(this.masterKey);
        this.masterKey = this.deriveMachineMasterKey(rawOsKey, this.cachedFingerprint!);
      }

      this.touchActivity();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message || 'Failed to unlock Kattabomman.' };
    } finally {
      if (pinBytes) _sodium.memzero(pinBytes);
      if (rawOsKey) _sodium.memzero(rawOsKey);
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

  getBucketPath(bucketName: string): string {
    const safe = this.sanitizeBucketName(bucketName);
    return path.join(this.vaultDir, `${safe}.rtxvault`);
  }

  private chooseBucketSize(neededBytes: number): number {
    for (const bucket of SIZE_BUCKETS) {
      if (neededBytes <= bucket) return bucket;
    }
    const oneMb = 1024 * 1024;
    return Math.ceil(neededBytes / oneMb) * oneMb;
  }

  private hkdfSha256(ikm: Uint8Array, salt: Uint8Array, info: string): Uint8Array {
    const derived = crypto.hkdfSync(
      'sha256',
      Buffer.from(ikm),
      Buffer.from(salt),
      Buffer.from(info, 'utf-8'),
      32
    );
    return new Uint8Array(derived);
  }

  private deriveChunkNonce(baseNonce: Uint8Array, chunkIndex: number): Uint8Array {
    const nonce = new Uint8Array(baseNonce);
    const view = new DataView(nonce.buffer, nonce.byteOffset, nonce.byteLength);
    const low = view.getUint32(20, false);
    view.setUint32(20, (low ^ chunkIndex) >>> 0, false);
    return nonce;
  }

  private encryptWithKey<T>(key: Uint8Array, data: T, useKnightLayer = true): Buffer {
    const jsonBuf = Buffer.from(JSON.stringify(data), 'utf-8');
    const gzBuf = zlib.gzipSync(jsonBuf);
    const totalPlainNeeded = 4 + gzBuf.length;
    const bucketSize = this.chooseBucketSize(totalPlainNeeded);

    const paddedPlain = Buffer.allocUnsafe(bucketSize);
    const noiseLen = bucketSize - totalPlainNeeded;
    if (noiseLen > 0) {
      const noise = _sodium.randombytes_buf(noiseLen);
      Buffer.from(noise).copy(paddedPlain, totalPlainNeeded);
      _sodium.memzero(noise);
    }
    paddedPlain.writeUInt32BE(gzBuf.length, 0);
    gzBuf.copy(paddedPlain, 4);

    const fpTag = Buffer.from(this.cachedFingerprintTag!);
    const fileSalt = _sodium.randombytes_buf(32);
    const nonce = _sodium.randombytes_buf(24);
    const header = Buffer.concat([MAGIC_KTBM, fpTag, Buffer.from(fileSalt), Buffer.from(nonce)]);

    if (!useKnightLayer) {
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

    // KATTABOMMAN KNIGHT LAYER: HKDF-SHA256 per-file ratcheted key + 16 KB Chunked Streaming XChaCha20-Poly1305
    const fileKey = this.hkdfSha256(key, fileSalt, 'KATTABOMMAN-KNIGHT-FILE-v3');
    try {
      const chunkCount = Math.ceil(paddedPlain.length / CHUNK_SIZE);
      const streamHeader = Buffer.allocUnsafe(8);
      KNIGHT_STREAM_MAGIC.copy(streamHeader, 0);
      streamHeader.writeUInt32BE(chunkCount, 4);
      const parts: Buffer[] = [header, streamHeader];

      for (let i = 0; i < chunkCount; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(paddedPlain.length, start + CHUNK_SIZE);
        const chunkPlain = Uint8Array.from(paddedPlain.subarray(start, end));
        const chunkKey = this.hkdfSha256(fileKey, fileSalt, `KATTABOMMAN-KNIGHT-CHUNK-${i}`);
        const chunkNonce = this.deriveChunkNonce(nonce, i);
        const aad = Buffer.concat([
          header,
          Buffer.from([i & 0xff, (i >> 8) & 0xff, (i >> 16) & 0xff, i === chunkCount - 1 ? 1 : 0])
        ]);

        try {
          const cipherChunk = _sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
            chunkPlain,
            aad,
            null,
            chunkNonce,
            chunkKey
          );
          const lenBuf = Buffer.allocUnsafe(4);
          lenBuf.writeUInt32BE(cipherChunk.length, 0);
          parts.push(lenBuf, Buffer.from(cipherChunk));
        } finally {
          _sodium.memzero(chunkPlain);
          _sodium.memzero(chunkKey);
          _sodium.memzero(chunkNonce);
        }
      }
      return Buffer.concat(parts);
    } finally {
      _sodium.memzero(fileKey);
      _sodium.memzero(paddedPlain);
      _sodium.memzero(gzBuf);
      _sodium.memzero(jsonBuf);
    }
  }

  private decryptWithKey<T>(key: Uint8Array, fileBuf: Buffer): T {
    if (fileBuf.length < HEADER_SIZE + 16 || !fileBuf.subarray(0, 4).equals(MAGIC_KTBM)) {
      throw new Error('INVALID KATTABOMMAN FORMAT');
    }

    const storedTag = fileBuf.subarray(4, 36);
    if (!_sodium.memcmp(storedTag, this.cachedFingerprintTag!)) {
      throw new Error('FINGERPRINT MISMATCH');
    }

    const header = fileBuf.subarray(0, HEADER_SIZE);
    const fileSalt = fileBuf.subarray(36, 68);
    const nonce = fileBuf.subarray(68, 92);
    const body = fileBuf.subarray(92);

    // Check if payload uses Knight Layer Chunked Streaming ("KN03")
    if (body.length >= 8 && body.subarray(0, 4).equals(KNIGHT_STREAM_MAGIC)) {
      const chunkCount = body.readUInt32BE(4);
      const fileKey = this.hkdfSha256(key, fileSalt, 'KATTABOMMAN-KNIGHT-FILE-v3');
      const plainChunks: Buffer[] = [];
      let offset = 8;

      try {
        for (let i = 0; i < chunkCount; i++) {
          if (offset + 4 > body.length) throw new Error('INVALID KATTABOMMAN FORMAT');
          const cLen = body.readUInt32BE(offset);
          offset += 4;
          if (offset + cLen > body.length) throw new Error('INVALID KATTABOMMAN FORMAT');
          const cipherChunk = body.subarray(offset, offset + cLen);
          offset += cLen;

          const chunkKey = this.hkdfSha256(fileKey, fileSalt, `KATTABOMMAN-KNIGHT-CHUNK-${i}`);
          const chunkNonce = this.deriveChunkNonce(nonce, i);
          const aad = Buffer.concat([
            header,
            Buffer.from([i & 0xff, (i >> 8) & 0xff, (i >> 16) & 0xff, i === chunkCount - 1 ? 1 : 0])
          ]);

          try {
            const dec = _sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
              null,
              cipherChunk,
              aad,
              chunkNonce,
              chunkKey
            );
            plainChunks.push(Buffer.from(dec));
          } finally {
            _sodium.memzero(chunkKey);
            _sodium.memzero(chunkNonce);
          }
        }

        const plainBuf = Buffer.concat(plainChunks);
        try {
          const gzLen = plainBuf.readUInt32BE(0);
          if (gzLen <= 0 || 4 + gzLen > plainBuf.length) {
            throw new Error('INVALID KATTABOMMAN FORMAT');
          }
          const gzBuf = plainBuf.subarray(4, 4 + gzLen);
          const jsonBuf = zlib.gunzipSync(gzBuf);
          try {
            return JSON.parse(jsonBuf.toString('utf-8')) as T;
          } finally {
            _sodium.memzero(jsonBuf);
          }
        } finally {
          _sodium.memzero(plainBuf);
          for (const c of plainChunks) _sodium.memzero(c);
        }
      } finally {
        _sodium.memzero(fileKey);
      }
    }

    // Legacy single-shot KTBM decryption when Knight Layer was OFF
    const fileKey = _sodium.crypto_generichash(32, fileSalt, key);
    let decryptedPadded: Uint8Array | null = null;
    let plainBuf: Buffer | null = null;
    try {
      decryptedPadded = _sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        body,
        header,
        nonce,
        fileKey
      );
      plainBuf = Buffer.from(decryptedPadded);
      const gzLen = plainBuf.readUInt32BE(0);
      if (gzLen <= 0 || 4 + gzLen > plainBuf.length) {
        throw new Error('INVALID KATTABOMMAN FORMAT');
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
      if (plainBuf) _sodium.memzero(plainBuf);
      if (decryptedPadded) _sodium.memzero(decryptedPadded);
    }
  }

  async save<T>(bucketOrPath: string, data: T, isAbsolutePath = false): Promise<void> {
    await this.init();
    if (!this.masterKey) {
      throw new Error('Kattabomman Security Engine is locked.');
    }
    this.touchActivity();
    const meta = await this.readMeta();
    const useKnight = meta?.knightLayerEnabled !== false;
    const outBuf = this.encryptWithKey(this.masterKey, data, useKnight);
    const targetPath = isAbsolutePath ? bucketOrPath : this.getBucketPath(bucketOrPath);
    const tmpPath = `${targetPath}.tmp`;
    await fs.writeFile(tmpPath, outBuf);
    await fs.rename(tmpPath, targetPath);
  }

  async load<T>(bucketOrPath: string, isAbsolutePath = false): Promise<T | null> {
    await this.init();
    if (!this.masterKey) {
      throw new Error('Kattabomman Security Engine is locked.');
    }
    this.touchActivity();
    const targetPath = isAbsolutePath ? bucketOrPath : this.getBucketPath(bucketOrPath);
    if (!existsSync(targetPath)) return null;
    const fileBuf = await fs.readFile(targetPath);
    return this.decryptWithKey<T>(this.masterKey, fileBuf);
  }

  async setPin(
    newPin: Uint8Array | string,
    currentPin?: Uint8Array | string
  ): Promise<{ ok: boolean; error?: string }> {
    await this.init();
    const meta = await this.readMeta();
    if (!meta) return { ok: false, error: 'Vault not initialized.' };

    const newPinBytes = this.toPinBytes(newPin);
    const currentPinBytes = this.toPinBytes(currentPin);
    let rawOsKey: Buffer | null = null;

    try {
      if (meta.hasPin) {
        const check = await this.unlock(currentPinBytes);
        if (!check.ok) return check;
      } else if (!this.masterKey) {
        const check = await this.unlock();
        if (!check.ok) return check;
      }

      const oldKey = this.masterKey!;
      rawOsKey = await this.sealer.unsealAsync(meta.osSeedEncrypted);
      let nextKey: Uint8Array;
      let nextMeta: KattabommanMeta;

      if (!newPinBytes || newPinBytes.length === 0) {
        nextKey = this.deriveMachineMasterKey(rawOsKey, this.cachedFingerprint!);
        nextMeta = {
          ...meta,
          hasPin: false,
          pinSaltHex: undefined,
          pinCheckHex: undefined
        };
      } else {
        const pinSalt = _sodium.randombytes_buf(16);
        nextKey = this.deriveMachineMasterKey(rawOsKey, this.cachedFingerprint!, newPinBytes, pinSalt);
        nextMeta = {
          ...meta,
          hasPin: true,
          pinSaltHex: Buffer.from(pinSalt).toString('hex'),
          pinCheckHex: this.computePinCheck(nextKey)
        };
      }

      const entries = await fs.readdir(this.vaultDir);
      for (const file of entries.filter((f) => f.endsWith('.rtxvault'))) {
        const fullPath = path.join(this.vaultDir, file);
        const fileBytes = await fs.readFile(fullPath);
        const decrypted = this.decryptWithKey<unknown>(oldKey, fileBytes);
        const reEncrypted = this.encryptWithKey(nextKey, decrypted);
        await fs.writeFile(fullPath, reEncrypted);
      }

      await this.writeMeta(nextMeta);
      _sodium.memzero(oldKey);
      this.masterKey = nextKey;
      this.touchActivity();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message || 'Failed to update Master PIN.' };
    } finally {
      if (newPinBytes) _sodium.memzero(newPinBytes);
      if (currentPinBytes) _sodium.memzero(currentPinBytes);
      if (rawOsKey) _sodium.memzero(rawOsKey);
    }
  }
}
