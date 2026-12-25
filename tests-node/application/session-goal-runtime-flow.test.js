import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalWorkspaceCollector } from '../../src/application/session-goal-workspace-collector.js';
import { createSessionGoalEvidenceAdapter } from '../../src/application/session-goal-evidence-adapter.js';
import { createSessionGoalEvaluationApplication } from '../../src/application/session-goal-evaluation-application.js';
import { createSessionGoalControlApplication } from '../../src/application/session-goal-control-application.js';
import { createSessionGoalContinuationApplication } from '../../src/application/session-goal-continuation-application.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';

test('実際の証拠収集・評価・停止制御を通して検証済み成果で自動依頼を終了する', async () => {
  const sha = value => createHash('sha256').update(value).digest('hex');
  let goal = { schema_version: 1, revision: 1, mode_enabled: true, progress: null,
    goal: { original: 'Write report', conditions: [], constraints: [] } };
  let content = '', sequence = 0, dispatched = 0;
  const getGoal = async () => structuredClone(goal);
  const mutate = async (_p, _s, change) => {
    const result = change(structuredClone(goal));
    goal = result.state;
    return structuredClone(goal);
  };
  const permissions = createAgentPermissionApplication({ now: () => 100, createId: () => `grant-${++sequence}`,
    hashText: sha, audit: async () => {}, loadPolicies: async () => [{ rules: [
      ...['session.read', 'agent.autonomous', 'file.read', 'goal.request.send'].map(operation => ({ operation, decision: 'allow' })),
    ] }] });
  const control = createSessionGoalControlApplication({
    getSession: async () => ({ goal: await getGoal(), control: goal.progress?.goal_control ?? null }),
    mutateSession: async (_p, _s, change) => {
      const result = change({ goal: structuredClone(goal), control: structuredClone(goal.progress?.goal_control ?? null) });
      goal.progress = { ...goal.progress, goal_control: result.control };
      return structuredClone(result.control);
    }, agentPermissions: permissions, now: () => 100, hashText: sha, checkRequestBudget: async () => true,
    schedule: () => () => {},
  });
  const initial = await control.get('p', 's');
  await control.resume('p', 's', { goalRevision: 1, controlRevision: initial.revision });
  const collector = createSessionGoalWorkspaceCollector({ getGoal, getExecutionData: async () => ({ task: {}, state: { history: [] } }),
    loadBindings: async ({ project, session, revision }) => ({ project, session, revision,
      bindings: [{ id: 'report', criterionId: 'goal:original', kind: 'artifact', path: 'report.md', sha256: sha('report') }],
      work: [{ id: 'write', criterion_id: 'goal:original', available: true }] }),
    resolveWorkspace: async () => 'workspace', hashText: sha, createRequestId: () => `collect-${++sequence}`,
    workspaceChanges: { readExplicitWorkspaceAttachments: async () => content === 'report'
      ? [{ path: 'report.md', source_sha256: sha(content) }] : [] }, agentPermissions: permissions });
  const evidence = createSessionGoalEvidenceAdapter({ getGoal, mutateSessionGoal: mutate, hashText: sha,
    collectVerifiedEvidence: collector.collect, verifyCollectedEvidence: collector.verifyCurrent });
  const evaluation = createSessionGoalEvaluationApplication({ getGoal, loadEvidence: evidence.loadEvidence,
    agentPermissions: permissions, commitAssessment: evidence.commitAssessment });
  const app = createSessionGoalContinuationApplication({ getGoal, getHead: async () => 'head',
    refreshEvidence: evidence.refreshEvidence, loadEvidence: evidence.loadEvidence, verifyEvidence: evidence.verifyEvidence,
    recordAssessment: evaluation.record, control, createId: () => `run-${++sequence}`,
    proposeRole: async ({ roleId }) => {
      const state = await getGoal();
      const bundle = await evidence.loadEvidence('p', 's', 1);
      const passed = bundle.evidence.find(item => item.outcome === 'passed');
      const proposal = roleId === 'goal_evaluator'
        ? { result: 'assess', proposal: { revision: 1, status: passed ? 'complete' : 'continue',
          assessments: passed ? [{ criterion_id: 'goal:original', status: 'satisfied', evidence_ids: [passed.id] }] : [] } }
        : { result: 'request', request: { work_id: 'write', criterion_id: 'goal:original', text: 'write report' } };
      return { roleId, goalRevision: state.revision, evidenceVersion: bundle.version, proposal };
    }, runConversation: async () => { dispatched++; content = 'report'; return { complete: true }; } });
  assert.equal((await app.run({ project: 'p', session: 's' })).status, 'complete');
  assert.equal(dispatched, 1);
  assert.equal((await control.get('p', 's')).reason, 'completed');
  assert.equal(goal.progress.goal_assessment.assessment.status, 'complete');
  await control.dispose();
});
