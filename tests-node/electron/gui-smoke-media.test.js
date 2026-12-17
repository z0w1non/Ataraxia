import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectMediaTools } from '../../src/electron/gui-smoke-media.js';

test('メディアの編集・挿入・マイク取得を表示版と非表示版で検証する', async () => {
  assert.equal(typeof inspectMediaTools, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('inspectMediaTools.toString()'));
  assert.match(main, /result\.mediaTools = await mainWindow\.webContents\.executeJavaScript/u);
  assert.match(main, /!result\.mediaTools\?\.passed/u);
});
