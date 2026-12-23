import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWorkflowRecoveryEvidence, validateWorkflowRecoveryEvidence } from '../../src/domain/workflow-recovery-evidence.js';

test('確定した変更とその後の検証状態だけを復旧情報に含める', () => {
  const history = [
    { role: 'core', status: 'complete' },
    { role: 'executor', status: 'complete', effect_state: 'committed', file_operations: [{ path: 'a.md', action: 'create' }] },
    { role: 'verifier', status: 'failed', result: { verified: false, findings: ['secret'] } },
  ];
  assert.deepEqual(summarizeWorkflowRecoveryEvidence(history), {
    operations: [{ path: 'a.md', action: 'create' }], omitted: 0, verification: 'unconfirmed',
  });
  history.push({ role: 'verifier', status: 'complete', result: { verified: true } });
  assert.equal(summarizeWorkflowRecoveryEvidence(history).verification, 'verified');
  history.push({ role: 'executor', status: 'complete', effect_state: 'committed',
    file_operations: [{ path: 'b.md', action: 'modify' }] });
  assert.equal(summarizeWorkflowRecoveryEvidence(history).verification, 'unconfirmed');
});

test('不明な履歴や危険なパスと過剰な情報を復旧情報へ混入させない', () => {
  assert.equal(summarizeWorkflowRecoveryEvidence(undefined), null);
  const result = summarizeWorkflowRecoveryEvidence([
    { role: 'executor', status: 'complete', effect_state: 'pending', file_operations: [{ path: 'x', action: 'create' }] },
    { role: 'executor', status: 'complete', effect_state: 'committed', file_operations: [
      { path: '../outside', action: 'create' }, { path: 'C:/outside', action: 'modify' },
      ...Array.from({ length: 25 }, (_, i) => ({ path: 'file' + i, action: 'modify' })),
    ] },
  ]);
  assert.equal(result.operations.length, 20);
  assert.equal(result.omitted, 5);
  assert.equal(validateWorkflowRecoveryEvidence(result), true);
  assert.equal(validateWorkflowRecoveryEvidence({ ...result, extra: 'secret' }), false);
  assert.equal(validateWorkflowRecoveryEvidence({ ...result, operations: [{ path: '../x', action: 'create' }] }), false);
});

test('同じ依頼の再計画をまたいだ確定操作も記録する', () => {
  const result = summarizeWorkflowRecoveryEvidence([
    { role: 'core', status: 'complete' },
    { role: 'executor', status: 'complete', effect_state: 'committed', file_operations: [{ path: 'a.md', action: 'create' }] },
    { role: 'core', status: 'complete' },
    { role: 'executor', status: 'complete', effect_state: 'committed', file_operations: [{ path: 'b.md', action: 'modify' }] },
  ]);
  assert.deepEqual(result.operations, [{ path: 'a.md', action: 'create' }, { path: 'b.md', action: 'modify' }]);
  assert.equal(result.verification, 'unconfirmed');
});

test('復旧情報の承認識別子は検証済みの形式だけを許可する', () => {
  const evidence = { operations: [], omitted: 0, verification: 'unconfirmed', approval_command_id: 'git_status' };
  assert.equal(validateWorkflowRecoveryEvidence(evidence), true);
  assert.equal(validateWorkflowRecoveryEvidence({ ...evidence, approval_command_id: 'secret argument' }), false);
});

test('承認前の変更概要は安全な構造だけを復旧情報に保存する', () => {
  const review = { files: [{ path: 'a.txt', action: 'modify', removedLines: 1, addedLines: 2,
    beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) }], commandIds: ['git_status'] };
  const evidence = { operations: [], omitted: 0, verification: 'unconfirmed', approval_command_id: 'git_status', change_review: review };
  assert.equal(validateWorkflowRecoveryEvidence(evidence), true);
  assert.equal(validateWorkflowRecoveryEvidence({ ...evidence, change_review: { ...review, commandIds: ['bad id'] } }), false);
  assert.equal(validateWorkflowRecoveryEvidence({ ...evidence, change_review: { ...review, arguments: ['secret'] } }), false);
});
