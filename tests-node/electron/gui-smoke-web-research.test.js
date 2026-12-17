import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectWebResearch } from '../../src/electron/gui-smoke-web-research.js';

test('Web検索の保存・取消・明示挿入を表示版と非表示版で共有する', async () => {
  assert.equal(typeof inspectWebResearch, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('inspectWebResearch.toString()'));
  assert.match(main, /result\.webResearch = await mainWindow\.webContents\.executeJavaScript/u);
  assert.match(main, /!result\.webResearch\?\.passed/u);
});
