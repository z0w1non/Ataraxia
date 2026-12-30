import test from 'node:test';
import assert from 'node:assert/strict';
import { selectCoreConsensus } from '../../scripts/core-consensus-experiment.js';

const plan = (...roles) => ({ workflow: { roles: roles.map(role => ({ role })) }, clarification_questions: [] });

test('独立案の順序と過不足を考慮して既存の案を選ぶ', () => {
  const a = plan('planner'), b = plan('executor', 'verifier'), c = plan('executor', 'verifier');
  assert.equal(selectCoreConsensus([a, b, c]), b);
  assert.equal(selectCoreConsensus([plan('verifier', 'executor'), b, c]), b);
});

test('欠測と確認質問を区別し、同点では先の案を保持する', () => {
  const a = plan(), b = { ...plan(), clarification_questions: [{ question: 'Which?' }] };
  assert.equal(selectCoreConsensus([null, a, b]), a);
  assert.equal(selectCoreConsensus([a, b, b]), b);
  assert.throws(() => selectCoreConsensus([null]), TypeError);
});
