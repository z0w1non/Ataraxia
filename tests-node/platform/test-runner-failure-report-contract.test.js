import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Node 22 runnerは失敗test名を証拠整理前に短く報告する', async () => {
  const source = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  assert.match(source, /summarizeTapFailures/u);
  assert.match(source, /NODE_SUITE_FAILURES/u);
  assert.match(source, /NODE_SUITE_FAILURES[\s\S]*?prune-evidence\.js/u);
  assert.doesNotMatch(source, /capture\(stream, chunks, destination\)[\s\S]{0,300}destination\.write\(chunk\)/u,
    '大量の個別TAP結果を端末へ流さず、完全な出力は一時証拠に保管してください');
});

test('Electron同梱Node runnerは失敗batch名を報告し、生TAP本文を端末へ流さない', async () => {
  const source = await readFile(new URL('../run-electron-node-suite.js', import.meta.url), 'utf8');
  assert.match(source, /summarizeTapFailures/u);
  assert.match(source, /ELECTRON_NODE_BATCH_FAILURES/u);
  assert.doesNotMatch(source, /process\.stderr\.write\(output\)/u);
});
