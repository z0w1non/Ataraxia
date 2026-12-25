import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('プロジェクト領域と空の会話領域に利用案内を表示しない', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /id="first-use-guide-(?:open|panel)"/u);
});
