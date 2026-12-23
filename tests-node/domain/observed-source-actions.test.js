import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateObservedSourceActions, observedSources } from '../../scripts/evaluate-observed-source-actions.js';

test('観測結果で追加読取を選び書込みは承認へ戻す', async () => {
  const result = await evaluateObservedSourceActions({ readSource: async (path) => ({
    [observedSources[0]]: 'approval_required', [observedSources[1]]: 'disallowed_changes',
    [observedSources[2]]: 'external_reference',
  })[path] });
  assert.equal(result.equal, true);
  assert.equal(result.adaptive.status, 'approval_required');
  assert.equal(result.adaptive.source_count, 2);
  assert.equal(result.baseline.reads, 3);
  assert.equal(result.adaptive.reads, 2);
  assert.ok(result.adaptive.bytes < result.baseline.bytes);
});
