import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWorkspacePartialChanges } from '../../scripts/evaluate-workspace-partial-change.js';

test('部分差分と全置換は同じ成果を作り競合・不正・途中失敗では変更を残さない', async () => {
  const result = await evaluateWorkspacePartialChanges();
  assert.equal(result.same_result, true);
  assert.ok(result.partial.operation_bytes < result.full.operation_bytes);
  assert.equal(result.conflict_rejected, true);
  assert.equal(result.invalid_rejected, true);
  assert.equal(result.rollback_restored, true);
  assert.equal(result.measured_generated_tokens, null);
});
