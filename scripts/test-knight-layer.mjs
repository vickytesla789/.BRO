import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { KattabommanEngine } = require('../dist-electron/electron/kattabommanEngine.js');
const { EncryptedChatStub } = require('../dist-electron/electron/chatStub.js');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'knight-layer-test-'));
const mockSealer = {
  sealAsync: async (raw) => raw.toString('base64'),
  unsealAsync: async (encoded) => Buffer.from(encoded, 'base64')
};

async function runKnightLayerTests() {
  // 1. Post-Quantum Hybrid Key Exchange (X25519 + ML-KEM-768) + HKDF Ratchet in EncryptedChatStub
  const chat = new EncryptedChatStub();
  chat.setKnightLayerEnabled(true);
  const ident = chat.getIdentity();
  assert.equal(ident.algorithm.includes('ML-KEM-768'), true, 'Algorithm must include ML-KEM-768 when Knight Layer is ON');
  const demo = chat.runEncryptionRoundTrip('Post-Quantum Hybrid Test Message');
  assert.equal(demo.decryptedPreview, 'Post-Quantum Hybrid Test Message', 'PQ Hybrid chat round-trip must decrypt cleanly');

  // 2. Knight Layer 4-layer Vault Encryption (Argon2id + HKDF-SHA256 + 16KB Chunked XChaCha20-Poly1305 + 4KB/64KB/1MB Padding)
  const engine = new KattabommanEngine(tmpDir, mockSealer);
  await engine.init();
  await engine.unlock();
  assert.equal((await engine.getStatus()).knightLayerEnabled, true, 'Knight Layer must default to ON');

  // Save a payload > 20 KB (incompressible random-like hex) to force multiple 16 KB chunks inside the 64 KB bucket!
  const bigSecret = Array.from({ length: 1200 }, (_, i) => `item-${i}-${((i * 2654435761) >>> 0).toString(16)}`).join('|');
  await engine.save('large-bucket', { bigSecret });
  const vaultFile = path.join(tmpDir, 'large-bucket.rtxvault');
  const fileBytes = fs.readFileSync(vaultFile);

  // Verify KN03 chunked streaming magic at offset 92 and >1 chunk
  assert.equal(fileBytes.subarray(92, 96).toString('ascii'), 'KN03', 'Knight Layer must write KN03 chunked stream');
  const chunkCount = fileBytes.readUInt32BE(96);
  assert.equal(chunkCount >= 2, true, `64 KB bucket must span multiple 16 KB chunks (got ${chunkCount})`);

  const loadedBig = await engine.load('large-bucket');
  assert.equal(loadedBig.bigSecret, bigSecret, 'Multi-chunk Knight Layer payload must decrypt identically');

  // 3. Toggle Knight Layer OFF -> single-shot KTBM still works & decrypts cleanly
  await engine.setKnightLayer(false);
  assert.equal((await engine.getStatus()).knightLayerEnabled, false);
  await engine.save('legacy-bucket', { hello: 'knight-off' });
  const legacyBytes = fs.readFileSync(path.join(tmpDir, 'legacy-bucket.rtxvault'));
  assert.notEqual(legacyBytes.subarray(92, 96).toString('ascii'), 'KN03', 'Knight Layer OFF uses standard single-shot KTBM');
  assert.deepEqual(await engine.load('legacy-bucket'), { hello: 'knight-off' });

  // Toggle back ON and verify old & new buckets remain readable
  await engine.setKnightLayer(true);
  assert.deepEqual(await engine.load('legacy-bucket'), { hello: 'knight-off' });
  assert.equal((await engine.load('large-bucket')).bigSecret, bigSecret);

  engine.lock();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL KATTABOMMAN KNIGHT LAYER TESTS PASSED');
}

runKnightLayerTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
