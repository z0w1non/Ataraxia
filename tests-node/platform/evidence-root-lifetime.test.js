import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('並行する証跡保存のため共有ルートを各runnerと清掃処理が削除しない', async () => {
  for (const file of ['run-test-and-prune.js', 'run-smoke-and-prune.js', 'prune-evidence.js']) {
    const source = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\brmdir\s*\(\s*evidenceDirectory\s*\)/u, file);
    assert.doesNotMatch(source, /\brm\s*\(\s*evidenceDirectory\s*[,)]/u, file);
  }
});
