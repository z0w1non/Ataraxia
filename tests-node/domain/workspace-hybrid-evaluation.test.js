import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { evaluateHybridWorkspaceRetrieval } from '../../src/domain/workspace-hybrid-evaluation.js';

const hashText = (text) => createHash('sha256').update(text).digest('hex');
test('合成埋め込みで語彙不一致の資料も統合検索と引用評価に到達する', async () => {
  const files = [
    { path: 'a.md', content: 'Database checkpoint recovery' },
    { path: 'b.md', content: 'Weather forecast rain' },
  ].map((file) => ({ ...file, sha256: hashText(file.content), content_available: true }));
  const result = await evaluateHybridWorkspaceRetrieval({
    cases: [{ id: 'semantic', query: 'restore state', relevant_paths: ['a.md'] }], files, k: 2, hashText,
    embed: async (texts) => texts.map((text) => text.includes('Weather') ? [0, 1] : [1, 0]),
  });
  assert.equal(result.mean_recall, 1);
  assert.equal(result.mean_reciprocal_rank, 1);
  assert.equal(result.citation_accuracy, 1);
  assert.deepEqual(result.cases[0].ranked_paths, ['a.md']);
});

test('埋め込み失敗は成功した評価に変換しない', async () => {
  await assert.rejects(evaluateHybridWorkspaceRetrieval({
    cases: [{ id: 'one', query: 'query', relevant_paths: ['a.md'] }],
    files: [{ path: 'a.md', content: 'text', sha256: hashText('text'), content_available: true }],
    k: 1, hashText, embed: async () => { throw new Error('offline'); },
  }), /offline/u);
});

test('統合検索の高い意味閾値でもキーワード一致の誤取得を無回答失敗として数える', async () => {
  const content = 'Archive backups retained thirty days';
  const options = {
    cases: [{ id: 'none', query: 'archive mountain geology', relevant_paths: [] }],
    files: [{ path: 'backup.md', content, sha256: hashText(content), content_available: true }],
    k: 2, hashText, minimumSimilarity: 0.99,
    embed: async (texts) => texts.map((_, index) => index === 0 ? [1, 0] : [0, 1]),
  };
  const result = await evaluateHybridWorkspaceRetrieval(options);
  assert.deepEqual(result.cases[0].ranked_paths, ['backup.md']);
  assert.deepEqual(result.no_answer_accuracy, { correct: 0, total: 1, accuracy: 0 });
  const strict = await evaluateHybridWorkspaceRetrieval({ ...options, semanticRequired: true });
  assert.deepEqual(strict.cases[0].ranked_paths, []);
  assert.deepEqual(strict.no_answer_accuracy, { correct: 1, total: 1, accuracy: 1 });
});
