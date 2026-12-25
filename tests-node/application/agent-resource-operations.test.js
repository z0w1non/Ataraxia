import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAgentResourceOperations } from '../../src/application/agent-resource-operations.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';

const context = { project: 'Current', session: 'session-current', requestId: 'request-1' };
const action = (operation, id, tool) => ({ operation, target: operation === 'session.create' ? { title: id }
  : operation === 'project.create' ? { name: id } : { id, ...(tool ? { tool } : {}) } });
function fixture(allowedActions, run = async (_request, execute) => execute(new AbortController().signal)) {
  const calls = [], requests = [];
  const service = name => (...args) => { calls.push([name, ...args]); return name; };
  const adapter = createAgentResourceOperations({ context, allowedActions,
    permissions: { run: (request, execute, options) => { requests.push(request); return run(request, execute, options); } },
    projects: { createProject: service('project.create'), deleteProject: service('project.delete') },
    sessions: { createSession: service('session.create'), deleteSession: service('session.delete') },
    conversations: { getConversation: service('session.read') },
    modelSettings: { selectConnectionProfile: service('model.change') },
    mcpServers: { setServerEnabled: service('tool.change') },
  });
  return { adapter, calls, requests };
}

test('許可された固定対象だけを直前の権限判定経由で既存サービスへ渡す', async () => {
  const actions = [action('session.read', 'session-other'), action('session.create', 'New title'),
    action('session.delete', 'session-other'), action('project.create', 'NewProject'), action('project.delete', 'OldProject'),
    action('model.change', 'preset-a'), action('tool.change', 'server-a', 'disable-server')];
  const { adapter, calls, requests } = fixture(actions);
  for (const proposal of actions) await adapter.execute(proposal);
  assert.deepEqual(calls, [
    ['session.read', 'Current', 'session-other'], ['session.create', 'Current', 'New title'],
    ['session.delete', 'Current', 'session-other'], ['project.create', 'NewProject'], ['project.delete', 'OldProject'],
    ['model.change', 'preset-a'], ['tool.change', 'server-a', false],
  ]);
  assert.deepEqual(requests, actions.map(proposal => ({ ...context, ...proposal,
    target: proposal.operation === 'tool.change' ? { ...proposal.target, server: proposal.target.id, owner: 'application' }
      : proposal.operation === 'model.change' ? { ...proposal.target, owner: 'application' }
      : proposal.operation === 'session.create' ? { id: proposal.target.title, owner: 'project' }
      : proposal.operation === 'project.create' ? { id: proposal.target.name, owner: 'application' } : proposal.target })));
});

test('作成対象はセッションのタイトルとプロジェクト名として明示し生成IDと混同しない', async () => {
  const createSession = action('session.create', 'Review title');
  const createProject = action('project.create', 'NewProject');
  const { adapter, calls, requests } = fixture([createSession, createProject]);
  await assert.rejects(adapter.execute({ operation: 'session.create', target: { id: 'session-chosen' } }),
    { code: 'AGENT_RESOURCE_DENIED' });
  await assert.rejects(adapter.execute({ operation: 'project.create', target: { id: 'NewProject' } }),
    { code: 'AGENT_RESOURCE_DENIED' });
  await adapter.execute(createSession); await adapter.execute(createProject);
  assert.deepEqual(calls, [['session.create', 'Current', 'Review title'], ['project.create', 'NewProject']]);
  assert.deepEqual(requests.map(item => item.target), [
    { id: 'Review title', owner: 'project' }, { id: 'NewProject', owner: 'application' },
  ]);
});

test('拒否・対象差替え・自己昇格・未接続はサービスを呼ばない', async () => {
  const read = action('session.read', 'session-other');
  const denied = fixture([read], async () => { throw Object.assign(new Error('denied'), { code: 'AGENT_PERMISSION_DENIED' }); });
  await assert.rejects(denied.adapter.execute(read), { code: 'AGENT_PERMISSION_DENIED' });
  assert.deepEqual(denied.calls, []);
  const { adapter, calls, requests } = fixture([read]);
  for (const proposal of [action('session.read', 'session-third'), action('permissions.change', 'full'),
    { ...read, project: 'Other' }, { ...read, target: { id: 'session-other', owner: 'admin' } },
    action('session.delete', 'session-current')]) await assert.rejects(adapter.execute(proposal), { code: 'AGENT_RESOURCE_DENIED' });
  assert.deepEqual(calls, []);
  assert.deepEqual(requests, []);
  assert.throws(() => fixture([action('permissions.change', 'full')]), { code: 'AGENT_RESOURCE_DENIED' });
  assert.throws(() => fixture([action('session.delete', 'session-current')]), { code: 'AGENT_RESOURCE_DENIED' });
  assert.throws(() => fixture([action('project.delete', 'current')]), { code: 'AGENT_RESOURCE_DENIED' });
});

test('実際の権限判定はサーバー別拒否と失効した承認を適用する', async () => {
  const proposal = action('tool.change', 'server-a', 'enable-server');
  const events = [], calls = [];
  let decision = 'deny';
  const permissions = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: [{ operation: 'tool.change', decision, server: 'server-a' }] }],
    now: () => 100, createId: () => 'grant', audit: async event => events.push(event),
    hashText: value => createHash('sha256').update(value).digest('hex'),
  });
  const adapter = createAgentResourceOperations({ context, allowedActions: [proposal], permissions,
    mcpServers: { setServerEnabled: (...args) => calls.push(args) } });
  await assert.rejects(adapter.execute(proposal), { code: 'AGENT_PERMISSION_DENIED' });
  decision = 'confirm';
  await assert.rejects(adapter.execute(proposal), { code: 'AGENT_PERMISSION_CONFIRM' });
  const pending = permissions.listApprovals().pending[0];
  await permissions.approvePending(pending.id, { scope: 'once', expiresAt: 200 });
  permissions.invalidate();
  await assert.rejects(adapter.execute(proposal), { code: 'AGENT_PERMISSION_CONFIRM' });
  assert.deepEqual(calls, []);
  assert.ok(events.some(event => event.phase === 'denied'));
});

test('中断・未接続・結果報告失敗後の再実行で変更を重複させない', async () => {
  const proposal = action('project.create', 'NewProject');
  const { adapter, calls } = fixture([proposal]);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(adapter.execute(proposal, { signal: controller.signal }));
  assert.deepEqual(calls, []);
  let writes = 0;
  const failing = createAgentResourceOperations({ context, allowedActions: [proposal],
    permissions: { run: async (_request, execute) => execute(new AbortController().signal) },
    projects: { createProject: async () => { writes++; throw new Error('reporting failed'); } } });
  await assert.rejects(failing.execute(proposal), /reporting failed/u);
  await assert.rejects(failing.execute(proposal), { code: 'AGENT_RESOURCE_DENIED' });
  assert.equal(writes, 1);
  const missing = createAgentResourceOperations({ context, allowedActions: [proposal],
    permissions: { run: async (_request, execute) => execute(new AbortController().signal) } });
  await assert.rejects(missing.execute(proposal), { code: 'AGENT_RESOURCE_DENIED' });
});
