import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWorkflowPreflight } from '../../src/domain/workflow-preflight.js';

test('実行前確認は不足と未確認を区別し許可を付与しない', () => {
  const result = evaluateWorkflowPreflight([
    { id: 'connection', kind: 'connection', required: true, status: 'unknown' },
    { id: 'tool', kind: 'tool', required: true, status: 'unavailable' },
    { id: 'permission', kind: 'permission', required: true, status: 'available' },
    { id: 'capacity', kind: 'capacity', required: false, status: 'unknown' },
  ]);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.missing, ['tool']);
  assert.deepEqual(result.unconfirmed, ['connection']);
  assert.equal(result.runtime_recheck_required, true);
  assert.equal(evaluateWorkflowPreflight([{ id: 'disk', kind: 'capacity', required: true, status: 'unknown' }]).status, 'unconfirmed');
  assert.equal(evaluateWorkflowPreflight([{ id: 'disk', kind: 'capacity', required: true, status: 'available' }]).status, 'ready');
});

test('実行前確認は不正な項目と重複を拒否し診断に追加情報を含めない', () => {
  const check = { id: 'tool', kind: 'tool', required: true, status: 'available', private_text: 'secret' };
  assert.doesNotMatch(JSON.stringify(evaluateWorkflowPreflight([check])), /secret/u);
  assert.throws(() => evaluateWorkflowPreflight([check, check]), TypeError);
  assert.throws(() => evaluateWorkflowPreflight([{ ...check, status: 'approved' }]), TypeError);
  assert.throws(() => evaluateWorkflowPreflight([{ ...check, kind: 'other' }]), TypeError);
  assert.throws(() => evaluateWorkflowPreflight([]), TypeError);
});
