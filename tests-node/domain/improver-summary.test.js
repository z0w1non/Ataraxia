import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeImproverPendingSummary } from '../../src/domain/improver-summary.js';

test('Improverの変更案は未適用と明示し、計画と変更内容を保持する', () => {
  const output = { changes: ['Update formula.'], next_plan: 'Executor applies it.', role_text: 'Applied.', result: 'Completed.' };
  const ja = normalizeImproverPendingSummary(output, 'Japanese');
  assert.match(ja.role_text, /未適用/u);
  assert.match(ja.result, /適用されていません/u);
  assert.deepEqual(ja.changes, output.changes);
  assert.equal(ja.next_plan, output.next_plan);
  assert.match(normalizeImproverPendingSummary(output, 'English').role_text, /not applied/u);
  const empty = { ...output, changes: [] };
  assert.deepEqual(normalizeImproverPendingSummary(empty), empty);
  assert.equal(output.role_text, 'Applied.');
});
