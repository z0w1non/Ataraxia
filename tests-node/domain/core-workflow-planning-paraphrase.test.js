import test from 'node:test';
import assert from 'node:assert/strict';
import { getExpectedCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';

const roles = ['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver'];

test('準備の依存関係を踏まえた順序の提示を計画として扱う', () => {
  for (const goal of [
    'The keys arrive after the inspection. Arrange the necessary preparations in a feasible sequence.',
    'The venue opens in six weeks. Give me a practical sequence for the preparations.',
    '鍵の受け取り後に端末を設置できます。必要な準備を実行可能な順序に並べてください。',
  ]) {
    assert.deepEqual(getExpectedCoreWorkflowRoles(goal, roles), ['planner'], goal);
  }
});

test('順序の記述だけでは計画の依頼にしない', () => {
  assert.deepEqual(getExpectedCoreWorkflowRoles('The preparations follow a feasible sequence.', roles), []);
});
