import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Web検索が無効でも操作結果を表示し設定へ移動できる', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const handler = source.split("webSearchOpen.addEventListener('click'")[1].split('webSearchForm.addEventListener')[0];
  assert.match(handler, /webSearchDialog\.showModal\(\)/u);
  assert.match(handler, /webSearchSettingsOpen/u);
  const settingsHandler = source.split("webSearchSettingsOpen.addEventListener('click'")[1].split("webSearchOpen.addEventListener")[0];
  assert.match(settingsHandler, /setPrimaryView\('settings'\)/u);
  assert.match(settingsHandler, /selectSettingsPage\('web-search'/u);
});
