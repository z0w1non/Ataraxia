import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalEvidenceAdapter } from '../../src/application/session-goal-evidence-adapter.js';
import { createSessionGoalEvaluationApplication } from '../../src/application/session-goal-evaluation-application.js';
import { applySessionGoalChange } from '../../src/domain/session-goal.js';

const initial = () => ({ schema_version: 1, revision: 1, goal: { original: 'Report', conditions: [], constraints: [] }, mode_enabled: true, progress: null });
const receipt = ({ project, session, goalState }) => ({ project, session, goalRevision: goalState.revision, sourceVersion: 'verified-snapshot-1',
  instructions: [], work: [], blockers: [], evidence: [{ id: 'e1', criterion_id: 'goal:original', kind: 'verification', outcome: 'passed', revision: goalState.revision }] });
const proposal = { revision: 1, status: 'complete', assessments: [{ criterion_id: 'goal:original', status: 'satisfied', evidence_ids: ['e1'] }] };

function fixture(collector, verifier) {
  let state = initial(), queue = Promise.resolve();
  const getGoal = async () => structuredClone(state);
  const mutateSessionGoal = (_project, _session, mutate, options) => {
    assert.equal(options.workflow, true);
    const next = queue.then(() => { const result = mutate(structuredClone(state)); state = structuredClone(result.state); return structuredClone(state); });
    queue = next.catch(() => {}); return next;
  };
  const adapter = createSessionGoalEvidenceAdapter({ getGoal, mutateSessionGoal,
    hashText: value => createHash('sha256').update(value).digest('hex'), collectVerifiedEvidence: collector,
    verifyCollectedEvidence: verifier });
  const app = createSessionGoalEvaluationApplication({ getGoal, loadEvidence: adapter.loadEvidence,
    commitAssessment: adapter.commitAssessment, agentPermissions: { runAll: async (_requests, run) => run(new AbortController().signal) } });
  return { adapter, app, getGoal, change: change => { state = applySessionGoalChange(state, change, state.revision); } };
}

test('利用直前の証拠再検証は保存版と現物の両方を確認する', async () => {
  let valid = true;
  const f = fixture(async input => receipt(input), async receipt => receipt.sourceVersion === 'verified-snapshot-1' && valid);
  await f.adapter.refreshEvidence('p', 's', 1);
  const evidence = await f.adapter.loadEvidence('p', 's', 1);
  assert.equal(await f.adapter.verifyEvidence('p', 's', 1, evidence.version), true);
  valid = false;
  assert.equal(await f.adapter.verifyEvidence('p', 's', 1, evidence.version), false);
  assert.equal(await f.adapter.verifyEvidence('p', 's', 1, 'stale'), false);
  await assert.rejects(fixture(async input => receipt(input)).adapter.verifyEvidence('p', 's', 1, evidence.version),
    { code: 'SESSION_GOAL_EVIDENCE_VERIFIER_UNAVAILABLE' });
});

test('検証器未接続では証拠を作らずモデルの完了主張を停止する', async () => {
  const f = fixture();
  await assert.rejects(f.adapter.refreshEvidence('p', 's', 1), { code: 'SESSION_GOAL_EVIDENCE_VERIFIER_UNAVAILABLE' });
  const result = await f.app.record({ project: 'p', session: 's', requestId: 'r', proposal });
  assert.equal(result.status, 'paused');
  assert.equal(result.criteria[0].status, 'unresolved');
  assert.equal((await f.getGoal()).progress.goal_assessment.assessment.status, 'paused');
});

test('信頼済み検証結果と目標・証拠版を照合して進捗だけを原子的に保存する', async () => {
  const f = fixture(async input => receipt(input));
  await f.adapter.refreshEvidence('p', 's', 1);
  const evidence = await f.adapter.loadEvidence('p', 's', 1);
  const result = await f.app.record({ project: 'p', session: 's', requestId: 'r', proposal });
  assert.equal(result.status, 'complete');
  assert.equal((await f.getGoal()).progress.goal_assessment.evidence_version, evidence.version);
  await f.adapter.refreshEvidence('p', 's', 1);
  await assert.rejects(f.adapter.commitAssessment('p', 's', { goalRevision: 1, evidenceVersion: evidence.version, assessment: result }),
    { code: 'SESSION_GOAL_EVIDENCE_STALE' });
  const latest = await f.adapter.loadEvidence('p', 's', 1);
  await assert.rejects(f.adapter.commitAssessment('p', 's', { goalRevision: 1, evidenceVersion: latest.version,
    assessment: { ...result, remaining: ['goal:original'] } }), { code: 'SESSION_GOAL_EVIDENCE_INVALID' });
});

test('目標編集・無効化・取消と競合した検証結果は保存しない', async () => {
  for (const change of [{ action: 'edit', goal: { original: 'Changed', conditions: [], constraints: [] } }, { action: 'disable' }]) {
    let start, release;
    const started = new Promise(resolve => { start = resolve; });
    const waiting = new Promise(resolve => { release = resolve; });
    const f = fixture(async input => { start(); await waiting; return receipt(input); });
    const pending = f.adapter.refreshEvidence('p', 's', 1);
    await started; f.change(change); release();
    await assert.rejects(pending, { code: 'SESSION_GOAL_EVIDENCE_STALE' });
    assert.equal((await f.getGoal()).progress?.goal_evidence, undefined);
  }
  const controller = new AbortController();
  const f = fixture(async input => { controller.abort(); return receipt(input); });
  await assert.rejects(f.adapter.refreshEvidence('p', 's', 1, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal((await f.getGoal()).progress, null);
});

test('同時検証は先に保存された証拠版を上書きせず、別対象の証拠を拒否する', async () => {
  let release, started;
  const ready = new Promise(resolve => { started = resolve; });
  const waiting = new Promise(resolve => { release = resolve; });
  let calls = 0;
  const f = fixture(async input => { if (++calls === 1) { started(); await waiting; } return receipt(input); });
  const first = f.adapter.refreshEvidence('p', 's', 1);
  await ready; await f.adapter.refreshEvidence('p', 's', 1); release();
  await assert.rejects(first, { code: 'SESSION_GOAL_EVIDENCE_STALE' });
  const invalid = fixture(async input => ({ ...receipt(input), session: 'other' }));
  await assert.rejects(invalid.adapter.refreshEvidence('p', 's', 1), { code: 'SESSION_GOAL_EVIDENCE_INVALID' });
});

test('判定履歴は新しい順に上限を設け証拠更新後も保持する', async () => {
  const f = fixture(async input => receipt(input));
  await f.adapter.refreshEvidence('p', 's', 1);
  for (let i = 0; i < 12; i++) await f.app.record({ project: 'p', session: 's', requestId: 'r' + i, proposal });
  const history = (await f.getGoal()).progress.goal_assessment_history;
  assert.equal(history.length, 8);
  assert.equal(history[0].assessment.status, 'complete');
  assert.equal(history[0].assessment.criteria[0].evidence_ids[0], 'e1');
  await f.adapter.refreshEvidence('p', 's', 1);
  assert.deepEqual((await f.getGoal()).progress.goal_assessment_history, history);
});
