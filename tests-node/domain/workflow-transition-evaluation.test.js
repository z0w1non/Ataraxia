import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluateWorkflowTransitions } from '../../scripts/evaluate-workflow-transitions.js';

test('合成比較は明示・曖昧・不正・欠測を別々に集計する', async () => {
  const cases = JSON.parse(await readFile(new URL('../fixtures/workflow-transition-cases.json', import.meta.url), 'utf8'));
  const report = evaluateWorkflowTransitions(cases);
  assert.deepEqual(report.deterministic, { evaluated: 6, correct: 4, rejected: 3, simulated_calls: 0 });
  assert.deepEqual(report.router, { evaluated: 5, correct: 4, rejected: 1, simulated_calls: 5, missing: 1, invalid_proposals: 1 });
  assert.equal(report.cases.find((item) => item.id === 'explicit-research').router.target, 'Complete');
});

test('遷移比較は決定的判断とRouter提案を同じ許可先で検査し欠測を分ける', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'Replan',
    stages: [{ id: 'Review' }, { id: 'Research' }] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete', 'Research', 'AwaitUser'],
    transitions: [{ field: 'approved', equals: true, next: 'Complete' },
      { field: 'needs_research', equals: true, next: 'Research' }] };
  const cases = [
    { id: 'explicit', workflow, stage, result: { approved: true }, expected: 'Complete', routerProposal: 'Complete' },
    { id: 'ambiguous', workflow, stage, result: { reason: '追加調査が必要' }, expected: 'Research', routerProposal: 'Research' },
    { id: 'denied', workflow, stage, result: {}, expected: null, routerProposal: 'Execute' },
    { id: 'missing', workflow, stage, result: { approved: true }, expected: 'Complete' },
  ];
  const report = evaluateWorkflowTransitions(cases);
  assert.deepEqual(report.deterministic, { evaluated: 4, correct: 3, rejected: 2, simulated_calls: 0 });
  assert.deepEqual(report.router, { evaluated: 3, correct: 3, rejected: 1, simulated_calls: 3, missing: 1, invalid_proposals: 1 });
  assert.equal(report.cases[1].deterministic.target, null);
  assert.equal(report.cases[2].router.target, null);
  assert.equal(report.cases[3].router, null);
});

test('遷移比較は不正な定義と期待値の重複を拒否する', () => {
  const item = { id: 'a', workflow: { terminal_state: 'Complete', stages: [] },
    stage: { id: 'Review', allowed_next_stages: ['Unknown'], transitions: [{ next: 'Unknown' }] },
    result: {}, expected: null, routerProposal: null };
  assert.throws(() => evaluateWorkflowTransitions([item]), /unknown stage/u);
  item.stage = { id: 'Review', allowed_next_stages: ['Complete'], transitions: [{ next: 'Complete' }] };
  assert.throws(() => evaluateWorkflowTransitions([item, item]), /duplicate/u);
});
