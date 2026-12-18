import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { KattabommanEngine } = require('../dist-electron/electron/kattabommanEngine.js');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kattabomman-test-'));

const mockSealer = {
  sealAsync: async (raw) => raw.toString('base64'),
  unsealAsync: async (encoded) => Buffer.from(encoded, 'base64')
};

async function runTests() {
  const engine = new KattabommanEngine(tmpDir, mockSealer);
  await engine.init();

  const unlockRes = await engine.unlock();
  assert.equal(unlockRes.ok, true, 'Initial OS-seed + hardware fingerprint unlock should succeed');

  const payload = {
    vault: 'KATTABOMMAN',
    secret: 'MACHINE_LOCKED_SECRET_XYZ_123456',
    bookmarks: ['https://example.com']
  };

  await engine.save('bookmarks', payload);
  const vaultFile = path.join(tmpDir, 'bookmarks.rtxvault');
  assert.equal(fs.existsSync(vaultFile), true, '.rtxvault file should exist');

  const rawBytes = fs.readFileSync(vaultFile);

  // 1. Verify KTBM magic bytes (0x4B 0x54 0x42 0x4D) and 92-byte header + 4KB padded bucket (Knight Layer stream)
  assert.deepEqual(Array.from(rawBytes.subarray(0, 4)), [0x4b, 0x54, 0x42, 0x4d], 'Magic bytes must be KTBM');
  assert.equal(rawBytes.length >= 92 + 4096 + 16, true, 'File must be padded to at least 4 KB bucket with 92-byte KTBM header');

  // 2. Verify raw plaintext never appears in file
  assert.equal(rawBytes.toString('latin1').includes('MACHINE_LOCKED_SECRET_XYZ_123456'), false);

  // 3. Verify normal decryption succeeds on originating machine
  const loaded = await engine.load('bookmarks');
  assert.deepEqual(loaded, payload, 'Normal decryption on originating machine must succeed');

  // 4. Mutate 1 byte of stored deviceFingerprintTag (bytes 4-35) -> must throw exact "FINGERPRINT MISMATCH"
  const movedToAnotherPc = Buffer.from(rawBytes);
  movedToAnotherPc[12] ^= 0xff;
  fs.writeFileSync(vaultFile, movedToAnotherPc);
  await assert.rejects(
    () => engine.load('bookmarks'),
    (err) => err instanceof Error && err.message === 'FINGERPRINT MISMATCH',
    'Mutated hardware fingerprint tag must throw exact error "FINGERPRINT MISMATCH"'
  );

  // 5. Mutate magic bytes (0-3) -> must throw "INVALID KATTABOMMAN FORMAT"
  const badMagic = Buffer.from(rawBytes);
  badMagic[0] = 0x00;
  fs.writeFileSync(vaultFile, badMagic);
  await assert.rejects(
    () => engine.load('bookmarks'),
    (err) => err instanceof Error && err.message === 'INVALID KATTABOMMAN FORMAT'
  );

  // 6. Mutate ciphertext byte -> must fail Poly1305 verification
  const badCipher = Buffer.from(rawBytes);
  badCipher[120] ^= 0x01;
  fs.writeFileSync(vaultFile, badCipher);
  await assert.rejects(() => engine.load('bookmarks'));

  engine.lock();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL KATTABOMMAN HARDWARE-BOUND TESTS PASSED');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
