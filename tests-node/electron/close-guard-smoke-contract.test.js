import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('終了保護の実Electron検査は取消と破棄の両方を起動検証の必須証拠にする', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const helper = await readFile(new URL('../../src/electron/gui-smoke-close-guard.js', import.meta.url), 'utf8');
  assert.match(main, /coldStartCloseGuardVerified/u);
  assert.match(helper, /installWindowCloseGuard/u);
  assert.match(helper, /will-prevent-unload/u);
  assert.match(helper, /cancelled/u);
  assert.match(helper, /discarded/u);
});
