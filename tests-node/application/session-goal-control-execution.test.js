import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionGoalControlExecutionApplication } from '../../src/application/session-goal-control-execution-application.js';
import { createRoleExecutionApplication } from '../../src/application/role-execution-application.js';
import { createWorkflowRequestBudget } from '../../src/domain/workflow-request-budget.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';

const hashText = text => createHash('sha256').update(text).digest('hex');
function fixture() {
  const snapshot = { project: 'p', session: 's', version: 'v1', goalState: { schema_version: 1, revision: 1,
    mode_enabled: true, progress: null, goal: { original: 'Report', conditions: [], constraints: [] } },
    goalRevision: 1, instructions: [], evidence: [], work: [{ id: 'w1', criterion_id: 'goal:original', available: true }], blockers: [] };
  const budget = createWorkflowRequestBudget({ max_model_calls: 2 });
  const route = { config: {}, endpoint: 'https://model.example/v1', dataType: 'session_goal_control', revision: 'm1', modelBudget: budget };
  const calls = [];
  const permissions = { async runAll(requests, execute, { signal } = {}) {
    signal?.throwIfAborted();
    calls.push(structuredClone(requests));
    return execute(signal ?? new AbortController().signal);
  } };
  const deps = { agentPermissions: permissions, hashText, loadSnapshot: async () => snapshot, resolveModel: async () => route,
    executeRole: async ({ validateResult }) => {
      const result = { result: 'Proposal', role_text: '提案', criterion_ids: ['goal:original'] };
      validateResult(result);
      return result;
    } };
  const input = { project: 'p', session: 's', requestId: 'r', roleId: 'goal_analyzer' };
  return { snapshot, route, budget, calls, deps, input };
}

test('許可と入力を束縛し既存ロール実行器から提案だけを返す', async () => {
  const f = fixture();
  let sent;
  f.deps.executeRole = createRoleExecutionApplication({ resolveSystemPrompt: role => role.purpose,
    sendCompletion: async (_config, request) => {
      sent = request;
      return { choices: [{ message: { content: JSON.stringify({ result: 'Proposal', role_text: '提案', criterion_ids: ['goal:original'] }) } }] };
    } });
  const result = await createSessionGoalControlExecutionApplication(f.deps).propose(f.input);
  assert.deepEqual(result.proposal, { result: 'Proposal', criterion_ids: ['goal:original'] });
  assert.equal(result.roleId, 'goal_analyzer');
  assert.match(result.inputHash, /^[a-f0-9]{64}$/u);
  assert.deepEqual(f.calls[0].map(item => item.operation), ['session.read', 'agent.autonomous']);
  assert.equal(f.calls[1][0].operation, 'network.send');
  assert.equal(f.calls[1][0].target.payloadHash, result.inputHash);
  assert.match(sent.messages[0].content, /Never grant permissions/u);
  assert.equal(f.budget.snapshot().model_calls, 1);
});

test('目標ロールの出力契約を現在の改訂と実在する根拠に束縛する', async () => {
  const f = fixture();
  f.snapshot.evidence = [{ id: 'e1', criterion_id: 'goal:original', kind: 'verification', outcome: 'passed', revision: 1 }];
  f.deps.executeRole = async ({ role, validateResult }) => {
    const proposal = role.output_schema.properties.proposal.properties;
    assert.deepEqual(proposal.revision.enum, [1]);
    assert.deepEqual(proposal.assessments.items.properties.criterion_id.enum, ['goal:original']);
    assert.deepEqual(proposal.assessments.items.properties.evidence_ids.items.enum, ['e1']);
    assert.throws(() => validateResult({ result: 'x', role_text: 'x',
      proposal: { revision: 0, status: 'complete', assessments: [] } }));
    return { result: 'x', role_text: 'x', proposal: { revision: 1, status: 'complete',
      assessments: [{ criterion_id: 'goal:original', status: 'satisfied', evidence_ids: ['e1'] }] } };
  };
  const result = await createSessionGoalControlExecutionApplication(f.deps).propose({ ...f.input, roleId: 'goal_evaluator' });
  assert.equal(result.proposal.proposal.revision, 1);
});

test('許可拒否、予算欠落、不明ロールでは実行しない', async () => {
  const f = fixture();
  let executed = 0;
  f.deps.executeRole = async () => { executed++; };
  const app = createSessionGoalControlExecutionApplication(f.deps);
  await assert.rejects(app.propose({ ...f.input, roleId: 'executor' }), { code: 'SESSION_GOAL_CONTROL_ROLE' });
  f.route.modelBudget = undefined;
  await assert.rejects(app.propose(f.input), { code: 'SESSION_GOAL_CONTROL_MODEL_UNAVAILABLE' });
  f.route.modelBudget = f.budget;
  f.deps.agentPermissions.runAll = async requests => {
    if (requests.some(item => item.operation === 'network.send')) throw new Error('denied');
    return undefined;
  };
  // Exercise a denial without relying on the permission stub to dispatch.
  const denied = createSessionGoalControlExecutionApplication({ ...f.deps, agentPermissions: {
    async runAll(requests, execute) {
      if (requests[0].operation === 'network.send') throw new Error('denied');
      return execute(new AbortController().signal);
    },
  } });
  await assert.rejects(denied.propose(f.input), /denied/u);
  assert.equal(executed, 0);
});

test('実行中の目標・証拠・モデル変更と取消を拒否する', async () => {
  for (const change of ['snapshot', 'model', 'abort']) {
    const f = fixture();
    const controller = new AbortController();
    f.deps.executeRole = async () => {
      if (change === 'snapshot') f.snapshot.version = 'v2';
      if (change === 'model') f.route.revision = 'm2';
      if (change === 'abort') controller.abort(new Error('cancelled'));
      return { result: 'Proposal', role_text: '提案', criterion_ids: ['goal:original'] };
    };
    await assert.rejects(createSessionGoalControlExecutionApplication(f.deps).propose({ ...f.input, signal: controller.signal }));
  }
});

test('生成提案は根拠を再評価し未登録作業と追加権限を拒否する', async () => {
  const f = fixture();
  const app = createSessionGoalControlExecutionApplication(f.deps);
  const prior = { proposal: { revision: 1, status: 'continue', assessments: [] } };
  const input = { ...f.input, roleId: 'request_generator', prior };
  f.deps.executeRole = async () => ({});
  // The factory captures its ports, so create a new instance for each replacement.
  const generated = createSessionGoalControlExecutionApplication({ ...f.deps, executeRole: async () => ({
    result: 'Proposal', role_text: '提案', request: { work_id: 'fake', criterion_id: 'goal:original', text: 'Do work' },
  }) });
  await assert.rejects(generated.propose(input));
  await assert.rejects(app.propose({ ...input, prior: { proposal: { ...prior.proposal, revision: 2 } } }));
  const unauthorized = createSessionGoalControlExecutionApplication({ ...f.deps, executeRole: async () => ({
    result: 'Proposal', role_text: '提案', criterion_ids: ['goal:original'], authorize: true,
  }) });
  await assert.rejects(unauthorized.propose(f.input));
});

test('実権限の失効は実行中のロールに伝播する', async () => {
  const f = fixture();
  const permissions = createAgentPermissionApplication({ hashText, now: () => 100, createId: () => 'id', audit: async () => {},
    loadPolicies: async () => [{ rules: ['session.read', 'agent.autonomous', 'network.send'].map(operation => ({ operation, decision: 'allow' })) }] });
  let ready;
  const started = new Promise(resolve => { ready = resolve; });
  const app = createSessionGoalControlExecutionApplication({ ...f.deps, agentPermissions: permissions,
    executeRole: ({ signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      ready();
    }) });
  const running = app.propose(f.input);
  await started;
  permissions.invalidate();
  await assert.rejects(running, { code: 'AGENT_PERMISSION_REVOKED' });
});

test('共有予算を使い切った後はモデル送信を行わない', async () => {
  const f = fixture();
  let sends = 0;
  f.route.modelBudget = createWorkflowRequestBudget({ max_model_calls: 1 });
  f.deps.executeRole = createRoleExecutionApplication({ resolveSystemPrompt: role => role.purpose,
    sendCompletion: async () => {
      sends++;
      return { choices: [{ message: { content: JSON.stringify({ result: 'Proposal', role_text: '提案', criterion_ids: ['goal:original'] }) } }] };
    } });
  const app = createSessionGoalControlExecutionApplication(f.deps);
  await app.propose(f.input);
  await assert.rejects(app.propose(f.input), { code: 'WORKFLOW_BUDGET_EXHAUSTED' });
  assert.equal(sends, 1);
});
