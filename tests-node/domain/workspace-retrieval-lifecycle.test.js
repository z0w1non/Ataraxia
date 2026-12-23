import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluateWorkspaceRetrievalCases, evaluateWorkspaceRetrievalSources } from '../../scripts/evaluate-workspace-retrieval-lifecycle.js';

test('関連取得は変更・削除・拒否で古い根拠を返さず取得量と欠落を測る', async () => {
  const result = await evaluateWorkspaceRetrievalCases();
  assert.equal(result.cases.length, 4);
  assert.ok(result.cases.every((item) => item.stale_results === 0 && item.denied_results === 0));
  assert.equal(result.cases[0].missing_required, 0);
  assert.ok(result.cases[0].retrieved_bytes < result.cases[0].baseline_bytes);
  assert.ok(result.cases.every((item) => item.measured_tokens === null));
});

test('関連取得の実トークン計測は全取得と整形済み取得を別々に数える', async () => {
  const inputs = [];
  const result = await evaluateWorkspaceRetrievalCases({ countTokens: async (text) => {
    inputs.push(text);
    return text.length;
  } });
  assert.equal(inputs.length, 8);
  for (const [index, item] of result.cases.entries()) {
    assert.equal(item.measured_tokens, inputs[index * 2].length);
    assert.equal(item.baseline_measured_tokens, inputs[index * 2 + 1].length);
  }
  await assert.rejects(evaluateWorkspaceRetrievalCases({ countTokens: async () => null }));
});

test('製品ソースの限定集合で必要な出典と取得量を比較し本文を返さない', async () => {
  const result = await evaluateWorkspaceRetrievalSources({ countTokens: async (text) => text.length,
    readSource: (name) => readFile(new URL('../../' + name, import.meta.url), 'utf8') });
  assert.equal(result.cases.length, 3);
  for (const item of result.cases) {
    assert.equal(item.missing_required, 0);
    assert.equal(item.stale_results, 0);
    assert.ok(item.measured_tokens < item.baseline_measured_tokens);
    assert.equal(Object.hasOwn(item, 'content'), false);
  }
});
