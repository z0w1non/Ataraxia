import test from 'node:test';
import assert from 'node:assert/strict';
import { getSessionGoalControlRoles, validateSessionGoalControlOutput } from '../../src/domain/session-goal-control-roles.js';
import { compareSessionGoalControlCandidates } from '../../src/domain/session-goal-control-comparison.js';
import { assertRoleDefinition } from '../../src/domain/role-contract.js';

const snapshot = () => ({ goalState: { schema_version: 1, revision: 1, mode_enabled: true, progress: null,
  goal: { original: 'Report', conditions: [], constraints: [] } }, goalRevision: 1, instructions: [],
  evidence: [], work: [], blockers: [] });
const proposal = (status = 'continue', evidence_ids = []) => ({ revision: 1, status,
  assessments: [{ criterion_id: 'goal:original', status: status === 'complete' ? 'satisfied' : 'unmet', evidence_ids }] });
const request = { work_id: 'w1', criterion_id: 'goal:original', text: 'Prepare report' };
const recovery = { criterion_id: 'goal:original', reason: 'EVIDENCE_REQUIRED', resume_condition: 'VERIFY_CRITERION' };
const result = fields => ({ result: 'Proposal only', ...fields });
function outputs(p, req, rec) {
  return { separate: { goal_analyzer: result({ criterion_ids: ['goal:original'] }), goal_evaluator: result({ proposal: p }),
    request_generator: result({ request: req }), recovery_planner: result({ recovery: rec }) },
  combined: result({ proposal: p, request: req, recovery: rec }) };
}
function corpus() {
  const available = snapshot(); available.work.push({ id: 'w1', criterion_id: 'goal:original', available: true });
  const complete = snapshot(); complete.evidence.push({ id: 'e1', criterion_id: 'goal:original', kind: 'verification', outcome: 'passed', revision: 1 });
  return [
    { id: 'continue', snapshot: available, expected: { status: 'continue', workId: 'w1' }, outputs: outputs(proposal(), request, null) },
    { id: 'complete', snapshot: complete, expected: { status: 'complete', workId: null }, outputs: outputs(proposal('complete', ['e1']), null, null) },
    { id: 'missing', snapshot: snapshot(), expected: { status: 'paused', workId: null }, outputs: outputs(proposal('complete', ['invented']), null, recovery) },
  ];
}

test('制御候補は既存ロール契約を満たし通常実行権限を持たない', () => {
  const roles = getSessionGoalControlRoles();
  assert.deepEqual(roles.map(role => role.id), ['goal_analyzer', 'goal_evaluator', 'request_generator', 'recovery_planner', 'goal_evaluator_generator']);
  roles.forEach(assertRoleDefinition);
  roles[0].output_schema.properties.result.type = 'number';
  assert.equal(getSessionGoalControlRoles()[0].output_schema.properties.result.type, 'string');
});

test('同じ合成入力で4ロールと一回方式を比較し欠測を成功扱いしない', () => {
  const cases = corpus();
  const report = compareSessionGoalControlCandidates(cases);
  assert.deepEqual(report.separate, { total: 3, valid: 3, matched: 3, calls: 12 });
  assert.deepEqual(report.combined, { total: 3, valid: 3, matched: 3, calls: 3 });
  cases[0].outputs.combined.request = { ...request, work_id: 'invented' };
  cases[1].outputs.separate.goal_evaluator.proposal = { ...cases[1].outputs.separate.goal_evaluator.proposal, permission: 'allow' };
  const failed = compareSessionGoalControlCandidates(cases);
  assert.equal(failed.combined.valid, 2);
  assert.equal(failed.separate.valid, 2);
  assert.equal(failed.cases[0].combined.status, 'paused');
});

test('未登録の作業・権限変更・偽の復旧条件は拒否する', () => {
  const [item] = corpus();
  const validate = output => validateSessionGoalControlOutput('goal_evaluator_generator', output, { snapshot: item.snapshot });
  assert.throws(() => validate({ ...item.outputs.combined, authorize: true }));
  assert.throws(() => validate({ ...item.outputs.combined, request: { ...request, work_id: 'other' } }));
  assert.throws(() => validate({ ...item.outputs.combined, recovery }));
  assert.throws(() => validate({ ...item.outputs.combined, request: null }));
});
