import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateStructuredOutputCases } from '../../scripts/evaluate-structured-output.js';

test('構造化出力の対応差でもローカル検証と再試行上限を維持する', async () => {
  const result = await evaluateStructuredOutputCases();
  const byMode = Object.fromEntries(result.cases.map((item) => [item.mode, item]));
  assert.equal(byMode.supported.accepted, true);
  assert.equal(byMode.partial.accepted, true);
  assert.equal(byMode.partial.retries, 1);
  assert.equal(byMode.partial.invalid_json_responses, 0);
  assert.ok(byMode.partial.validation_rejections > 0);
  assert.equal(byMode.unsupported.accepted, false);
  assert.equal(byMode.unsupported.retries, 1);
  assert.equal(byMode.unsupported.invalid_json_responses, 2);
  assert.ok(result.cases.every((item) => Number.isFinite(item.elapsed_ms)));
});
