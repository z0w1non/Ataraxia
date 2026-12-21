import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWorkspaceRetrievalCases } from '../../scripts/evaluate-workspace-retrieval-lifecycle.js';

test('関連取得は変更・削除・拒否で古い根拠を返さず取得量と欠落を測る', async () => {
  const result = await evaluateWorkspaceRetrievalCases();
  assert.equal(result.cases.length, 4);
  assert.ok(result.cases.every((item) => item.stale_results === 0 && item.denied_results === 0));
  assert.equal(result.cases[0].missing_required, 0);
  assert.ok(result.cases[0].retrieved_bytes < result.cases[0].baseline_bytes);
  assert.ok(result.cases.every((item) => item.measured_tokens === null));
});
