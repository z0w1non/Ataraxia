import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectModelProfileManagement } from '../../src/electron/gui-smoke-model-profiles.js';

test('接続プロファイル操作は表示版と非表示版で共有し失敗を拒否する', async () => {
  assert.equal(typeof inspectModelProfileManagement, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok([...main.matchAll(/inspectModelProfileManagement\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.modelProfileManagement\?\.passed/u);
});
