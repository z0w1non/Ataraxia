import test from 'node:test';
import { createSessionGoalDefaultPlan } from '../../src/application/session-goal-default-plan.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalWorkspaceCollector } from '../../src/application/session-goal-workspace-collector.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';

test('既定計画は利用者の目標と条件だけを作業にし根拠や制約の作業を作らない', () => {
  const plan = createSessionGoalDefaultPlan({ project: 'P', session: 'S', revision: 2,
    goal: { original: 'Goal', conditions: ['A', 'B'], constraints: ['Do not publish'] } });
  assert.deepEqual(plan.work.map(item => item.criterion_id), ['goal:original', 'condition:0', 'condition:1']);
  assert.ok(plan.work.every(item => item.available));
  assert.deepEqual(plan.bindings, []);
  assert.throws(() => createSessionGoalDefaultPlan({ project: 'P', session: 'S', revision: -1, goal: {} }));
});

const sha = text => createHash('sha256').update(text).digest('hex');
const goal = () => ({ schema_version: 1, revision: 2, mode_enabled: true, progress: null,
  goal: { original: 'Produce report', conditions: ['Run test'], constraints: [] } });
const artifact = { id: 'a', criterionId: 'goal:original', kind: 'artifact', path: 'report.md', sha256: sha('report') };
const command = { id: 'c', criterionId: 'condition:0', kind: 'verification', scope: 'recorded-command', historyIndex: 0,
  timestamp: '2026-12-25T00:00:00Z', phase: 'execute', cycle: 1, commandId: 'test', command: 'test-runner --check' };
function fixture(options = {}) {
  let state = goal(), content = 'report', calls = 0, id = 0;
  const execution = { task: {}, state: { history: [{ role: 'executor', status: 'complete', effect_state: 'committed',
    timestamp: command.timestamp, phase: command.phase, cycle: 1,
    commands_run: [{ command_id: 'test', command: command.command, exit_code: 0, timed_out: false }],
    result: { verified: true } }] } };
  const permissions = createAgentPermissionApplication({ loadPolicies: async () => [{ rules: [
    { operation: 'session.read', decision: 'allow' }, { operation: 'agent.autonomous', decision: 'allow' },
    { operation: 'file.read', decision: options.deny ? 'deny' : 'allow' },
  ] }], now: () => 100, createId: () => 'grant', hashText: sha, audit: async () => {} });
  const collector = createSessionGoalWorkspaceCollector({ getGoal: async () => structuredClone(state),
    getExecutionData: async () => structuredClone(execution), resolveWorkspace: async () => 'workspace',
    loadBindings: async ({ project, session, revision }) => ({ project, session, revision, bindings: options.bindings ?? [artifact, command],
      ...options.plan }),
    workspaceChanges: { async readExplicitWorkspaceAttachments(_root, { paths, expectedSourceHashes }) {
      calls++; options.onRead?.({ calls, permissions });
      if (sha(content) !== expectedSourceHashes[paths[0]]) throw Object.assign(new Error('changed'), { code: 'WORKSPACE_REFERENCE_CHANGED' });
      return [{ path: paths[0], source_sha256: sha(content) }];
    } }, agentPermissions: permissions, hashText: sha, createRequestId: () => `request-${++id}` });
  return { collector, context: { project: 'p', session: 's', goalState: goal() }, execution,
    setContent: value => { content = value; }, disable: () => { state = { ...state, mode_enabled: false }; } };
}

test('承認済みの基準対応と実ファイル・確定済みコマンドだけを証拠にする', async () => {
  const f = fixture();
  const receipt = await f.collector.collect(f.context);
  assert.deepEqual(receipt.evidence.map(e => [e.criterion_id, e.kind, e.outcome]), [
    ['goal:original', 'artifact', 'passed'], ['condition:0', 'verification', 'passed'],
  ]);
  assert.equal(await f.collector.verifyCurrent(receipt, f.context), true);
  f.setContent('changed');
  assert.equal(await f.collector.verifyCurrent(receipt, f.context), false);
  assert.equal((await f.collector.collect(f.context)).evidence[0].outcome, 'unknown');
});

test('only trusted plans supply additional instructions, work and blockers', async () => {
  const plan = { instructions: [{ id: 'u1', source: 'user', text: 'Check layout' }],
    work: [{ id: 'w1', criterion_id: 'instruction:u1', available: true }], blockers: [] };
  const f = fixture({ bindings: [], plan });
  const receipt = await f.collector.collect(f.context);
  assert.deepEqual(receipt.instructions, plan.instructions);
  assert.deepEqual(receipt.work, plan.work);
  await assert.rejects(fixture({ bindings: [], plan: { ...plan, instructions: [{ ...plan.instructions[0], source: 'model' }] } })
    .collector.collect(f.context));
});

test('モデルの検証申告や未確定の実行結果を成功証拠にしない', async () => {
  const f = fixture({ bindings: [command] });
  f.execution.state.history[0].effect_state = 'pending';
  assert.equal((await f.collector.collect(f.context)).evidence[0].outcome, 'unknown');
  f.execution.state.history[0].effect_state = 'committed';
  f.execution.state.history[0].commands_run[0].exit_code = 1;
  assert.equal((await f.collector.collect(f.context)).evidence[0].outcome, 'failed');
  await assert.rejects(fixture({ bindings: [{ ...command, scope: 'current-workspace' }] }).collector.collect(f.context),
    { code: 'GOAL_WORKSPACE_EVIDENCE_INVALID' });
  const empty = fixture({ bindings: [] });
  assert.deepEqual((await empty.collector.collect(empty.context)).evidence, []);
});

test('権限拒否・失効・目標変更・対象変更を成功として扱わない', async () => {
  const denied = fixture({ deny: true });
  await assert.rejects(denied.collector.collect(denied.context), { code: 'AGENT_PERMISSION_DENIED' });
  const revoked = fixture({ onRead: ({ permissions }) => permissions.invalidate() });
  await assert.rejects(revoked.collector.collect(revoked.context), { code: 'AGENT_PERMISSION_REVOKED' });
  const disabled = fixture(); disabled.disable();
  await assert.rejects(disabled.collector.collect(disabled.context), { code: 'GOAL_WORKSPACE_EVIDENCE_STALE' });
  const invalid = fixture({ bindings: [{ ...artifact, path: '../report.md' }] });
  await assert.rejects(invalid.collector.collect(invalid.context), { code: 'GOAL_WORKSPACE_EVIDENCE_INVALID' });
});
