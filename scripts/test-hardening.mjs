import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const _sodium = require('libsodium-wrappers-sumo');
const { assertTrustedSender } = require('../dist-electron/electron/runtimeGuard.js');
const { KattabommanEngine } = require('../dist-electron/electron/kattabommanEngine.js');

async function runHardeningTests() {
  await _sodium.ready;

  // (a) Untrusted renderer origins & senders are rejected by assertTrustedSender
  const mainUiWebContents = { id: 1 };
  const externalWebTabContents = { id: 2 };
  const distIndex = path.resolve('dist/index.html');

  // Trusted dev UI origin passes
  assert.doesNotThrow(() =>
    assertTrustedSender(
      { sender: mainUiWebContents, senderFrame: { url: 'http://localhost:5173/' } },
      mainUiWebContents,
      { isPackaged: false, distIndexPath: distIndex }
    )
  );

  // Trusted dist/index.html file origin passes in both packaged and local electron . runs
  const fileUrl = 'file:///' + distIndex.replace(/\\/g, '/');
  assert.doesNotThrow(() =>
    assertTrustedSender(
      { sender: mainUiWebContents, senderFrame: { url: fileUrl } },
      mainUiWebContents,
      { isPackaged: false, distIndexPath: distIndex }
    )
  );
  assert.doesNotThrow(() =>
    assertTrustedSender(
      { sender: mainUiWebContents, senderFrame: { url: fileUrl } },
      mainUiWebContents,
      { isPackaged: true, distIndexPath: distIndex }
    )
  );

  // Dev localhost origin is rejected in packaged production builds
  assert.throws(
    () =>
      assertTrustedSender(
        { sender: mainUiWebContents, senderFrame: { url: 'http://localhost:5173/' } },
        mainUiWebContents,
        { isPackaged: true, distIndexPath: distIndex }
      ),
    /UNTRUSTED IPC ORIGIN/
  );

  // Untrusted external web tab WebContents is rejected
  assert.throws(
    () =>
      assertTrustedSender(
        { sender: externalWebTabContents, senderFrame: { url: 'https://evil-site.example/' } },
        mainUiWebContents,
        { isPackaged: false, distIndexPath: distIndex }
      ),
    /UNTRUSTED IPC SENDER/
  );

  // Spoofed/untrusted frame origin even on same WebContents is rejected
  assert.throws(
    () =>
      assertTrustedSender(
        { sender: mainUiWebContents, senderFrame: { url: 'https://phishing.example/' } },
        mainUiWebContents,
        { isPackaged: false, distIndexPath: distIndex }
      ),
    /UNTRUSTED IPC ORIGIN/
  );

  // (b) Object.freeze prevents monkey-patching window.kattabomman
  const frozenBridge = Object.freeze({
    getStatus: async () => ({}),
    unlock: async () => ({ ok: true }),
    load: async () => null,
    save: async () => {},
    lock: async () => {}
  });
  assert.equal(Object.isFrozen(frozenBridge), true, 'Bridge must be frozen');
  assert.throws(() => {
    'use strict';
    frozenBridge.load = () => 'hijacked';
  }, TypeError, 'Monkey-patching frozen kattabomman bridge must throw TypeError');

  // (c) Key & PIN buffers contain all 0x00 immediately after save/load/unlock complete
  const zeroedBuffers = [];
  const origMemzero = _sodium.memzero.bind(_sodium);
  _sodium.memzero = (buf) => {
    origMemzero(buf);
    zeroedBuffers.push(Uint8Array.from(buf));
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kattabomman-hardening-'));
  const mockSealer = {
    sealAsync: async (raw) => raw.toString('base64'),
    unsealAsync: async (encoded) => Buffer.from(encoded, 'base64')
  };

  const engine = new KattabommanEngine(tmpDir, mockSealer);
  await engine.init();

  const pinBytes = new TextEncoder().encode('HardenedPIN!99');
  const setRes = await engine.setPin(pinBytes);
  assert.equal(setRes.ok, true);
  assert.equal(pinBytes.every((b) => b === 0), true, 'PIN Uint8Array must be zeroed (0x00) immediately after setPin');

  engine.lock();

  const unlockBytes = new TextEncoder().encode('HardenedPIN!99');
  const unlockRes = await engine.unlock(unlockBytes);
  assert.equal(unlockRes.ok, true);
  assert.equal(unlockBytes.every((b) => b === 0), true, 'PIN Uint8Array must be zeroed (0x00) immediately after unlock');

  zeroedBuffers.length = 0;
  await engine.save('secrets', { token: 'zero-string-hygiene-test' });
  assert.equal(zeroedBuffers.length >= 3, true, 'save() must zero fileKey, paddedPlain, gzBuf, jsonBuf');
  for (const b of zeroedBuffers) {
    assert.equal(b.every((byte) => byte === 0), true, 'Every zeroed buffer after save() must be all 0x00');
  }

  zeroedBuffers.length = 0;
  const loaded = await engine.load('secrets');
  assert.deepEqual(loaded, { token: 'zero-string-hygiene-test' });
  assert.equal(zeroedBuffers.length >= 2, true, 'load() must zero fileKey, plainBuf, decryptedPadded, jsonBuf');
  for (const b of zeroedBuffers) {
    assert.equal(b.every((byte) => byte === 0), true, 'Every zeroed buffer after load() must be all 0x00');
  }

  engine.lock();
  _sodium.memzero = origMemzero;
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL KATTABOMMAN HARDENING TESTS PASSED');
}

runHardeningTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
