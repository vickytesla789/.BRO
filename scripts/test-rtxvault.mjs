import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { RetinaXSecurityEngine } = require('../dist-electron/electron/securityEngine.js');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'retinax-vault-test-'));

const mockSealer = {
  seal: (raw) => raw.toString('base64'),
  unseal: (encoded) => Buffer.from(encoded, 'base64')
};

async function runTests() {
  const engine = new RetinaXSecurityEngine(tmpDir, mockSealer);
  await engine.init();

  const unlockRes = await engine.unlock();
  assert.equal(unlockRes.ok, true, 'Initial OS-seed unlock should succeed');

  const secretPayload = {
    title: 'CONFIDENTIAL_RESEARCH_NOTE',
    quote: 'SUPER_SECRET_PLAINTEXT_TOKEN_987654321',
    url: 'https://internal.example.com/secret'
  };

  await engine.save('research-vault', secretPayload);
  const vaultFile = path.join(tmpDir, 'research-vault.rtxvault');
  assert.equal(fs.existsSync(vaultFile), true, '.rtxvault file should exist');

  const rawBytes = fs.readFileSync(vaultFile);

  // 1. Verify magic bytes 0x52 0x54 0x58 0x01
  assert.deepEqual(Array.from(rawBytes.subarray(0, 4)), [0x52, 0x54, 0x58, 0x01], 'Magic bytes must be RTX\\x01');

  // 2. Verify padded bucket size (60 header + 4096 padded + 16 Poly1305 tag = 4172 bytes)
  assert.equal(rawBytes.length, 60 + 4096 + 16, 'File must be padded to 4 KB bucket');

  // 3. Verify raw plaintext never appears in binary file
  const rawAscii = rawBytes.toString('latin1');
  assert.equal(rawAscii.includes('SUPER_SECRET_PLAINTEXT_TOKEN_987654321'), false, 'Plaintext quote must not appear in .rtxvault');
  assert.equal(rawAscii.includes('CONFIDENTIAL_RESEARCH_NOTE'), false, 'Plaintext title must not appear in .rtxvault');

  // 4. Verify valid decryption
  const loaded = await engine.load('research-vault');
  assert.deepEqual(loaded, secretPayload, 'Decrypted payload must match original');

  // 5. Tamper with 1 header byte (AAD check)
  const headerTampered = Buffer.from(rawBytes);
  headerTampered[10] ^= 0xff;
  fs.writeFileSync(vaultFile, headerTampered);
  await assert.rejects(() => engine.load('research-vault'), 'Modifying a header byte must fail decryption');

  // 6. Tamper with 1 ciphertext byte (Poly1305 tag check)
  const cipherTampered = Buffer.from(rawBytes);
  cipherTampered[80] ^= 0x01;
  fs.writeFileSync(vaultFile, cipherTampered);
  await assert.rejects(() => engine.load('research-vault'), 'Modifying a ciphertext byte must fail decryption');

  // Restore valid file and test path traversal rejection
  fs.writeFileSync(vaultFile, rawBytes);
  await assert.rejects(() => engine.save('../escape', { a: 1 }), /Invalid vault bucket name/);

  // 7. Test Argon2id Master PIN hardening + re-encryption
  const pinRes = await engine.setPin('My$ecretPIN42');
  assert.equal(pinRes.ok, true, 'Setting Master PIN should succeed');
  engine.lock();
  assert.equal(engine.getStatus().locked, true, 'Engine must be locked after lock()');

  const badUnlock = await engine.unlock('WrongPIN');
  assert.equal(badUnlock.ok, false, 'Wrong PIN must fail');

  const goodUnlock = await engine.unlock('My$ecretPIN42');
  assert.equal(goodUnlock.ok, true, 'Correct PIN must unlock');
  const afterPinLoad = await engine.load('research-vault');
  assert.deepEqual(afterPinLoad, secretPayload, 'Data must remain readable after PIN re-encryption');

  engine.lock();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL .rtxvault SECURITY ENGINE TESTS PASSED');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
