import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';
import { createAgentPermissionStore, createDefaultAgentPermissionSettings } from '../../src/application/agent-permission-store.js';
import { createWorkspaceExecutionApplication } from '../../src/application/workspace-execution-application.js';

const hashText = (value) => createHash('sha256').update(value).digest('hex');
const context = { projectName: 'p', sessionId: 's', workflowRunId: 'r' };

test('settings persist independently and reject stale or malformed changes', async () => {
  let saved, changes = 0;
  const store = createAgentPermissionStore({ read: async () => saved, write: async (value) => { saved = value; }, onChange: () => changes++ });
  const original = await store.get();
  const updated = createDefaultAgentPermissionSettings();
  updated.projects.p = { rules: [{ operation: 'file.edit', decision: 'deny' }] };
  await store.save(updated, original);
  assert.equal(changes, 1);
  assert.equal((await store.layers({ project: 'p', session: 's' }))[1].rules[0].decision, 'deny');
  assert.equal((await store.layers({ project: 'other', session: 's' }))[1], undefined);
  await assert.rejects(store.save(original, original), { code: 'AGENT_PERMISSION_STALE' });
  await assert.rejects(store.save({ ...updated, application: { rules: [{ operation: 'unknown', decision: 'allow' }] } }, updated),
    { code: 'AGENT_PERMISSION_SETTINGS_INVALID' });
});

test('workspace filters unreadable files and rejects writes before committing', async () => {
  const policies = [{ rules: [
    { operation: 'file.search', decision: 'allow' },
    { operation: 'file.read', decision: 'allow' },
    { operation: 'file.read', decision: 'deny', pathPrefix: 'private' },
    { operation: 'file.edit', decision: 'deny' },
  ] }];
  const agentPermissions = createAgentPermissionApplication({ loadPolicies: async () => policies, now: () => 100,
    createId: () => 'id', hashText, audit: async () => {} });
  let committed = false;
  const workspaceChanges = {
    async readWorkspaceFiles(_root, { filterReadablePaths }) {
      const allowed = await filterReadablePaths(['src/a.js', 'private/secret.js']);
      return allowed.map((path) => ({ path }));
    },
    async prepareChanges() { assert.fail('unexpected preparation'); },
    async commitChanges() { committed = true; return { files_changed: [] }; },
  };
  const app = createWorkspaceExecutionApplication({ resolveWorkspace: async () => '/workspace', workspaceChanges,
    processRunner: { run: async () => assert.fail('unexpected process') }, testCommandRegex: () => false, agentPermissions });
  const input = await app.prepareRoleInput({ ...context, task: {}, stage: { role: 'core' }, input: {} });
  assert.deepEqual(input.workspace_files, [{ path: 'src/a.js' }]);
  await assert.rejects(app.commitStageResult({ task: {}, validation: { workspaceRoot: '/workspace', commands: [],
    permissionContext: { project: 'p', session: 's', requestId: 'r' },
    plan: [{ relativePath: 'src/a.js', beforeExists: true, afterExists: true }] } }), { code: 'AGENT_PERMISSION_DENIED' });
  assert.equal(committed, false);
});

test('an approved command cannot start a denied process or commit workspace changes', async () => {
  const agentPermissions = createAgentPermissionApplication({ loadPolicies: async () => [{ rules: [
    { operation: 'command.run', decision: 'allow' }, { operation: 'process.start', decision: 'deny' },
  ] }], now: () => 100, createId: () => 'id', hashText, audit: async () => {} });
  const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 };
  let recovered = false;
  const app = createWorkspaceExecutionApplication({ resolveWorkspace: async () => '/workspace',
    workspaceChanges: {
      async readWorkspaceFiles() { return []; },
      async prepareChanges() { return []; },
      async commitChanges() { assert.fail('workspace committed before authorization'); },
      async recoverChanges() { recovered = true; },
    },
    commandSettings: { allowed_commands: [rule] }, testCommandRegex: async () => true, hashText, agentPermissions,
    processRunner: { async run() { assert.fail('denied process started'); } } });
  const task = { approved_command_ids: [rule.id], approved_command_policy_hashes: { [rule.id]: hashText(JSON.stringify(rule)) } };
  await assert.rejects(app.commitStageResult({ task, validation: { workspaceRoot: '/workspace', plan: [],
    commands: [{ command_id: rule.id, arguments: ['status'] }],
    permissionContext: { project: 'p', session: 's', requestId: 'r' } } }), { code: 'AGENT_PERMISSION_DENIED' });
  assert.equal(recovered, false);
});

test('unconfined workspace processes require unrestricted file and external permissions', async () => {
  const defaults = createDefaultAgentPermissionSettings();
  const request = { operation: 'process.start', project: 'p', session: 's', requestId: 'r',
    target: { id: 'git_status', owner: 'workspace' } };
  let policies = [defaults.application];
  const app = createAgentPermissionApplication({ loadPolicies: async () => policies, now: () => 100,
    createId: () => 'id', hashText, audit: async () => {} });
  await assert.rejects(app.run(request, async () => assert.fail()), { code: 'AGENT_PERMISSION_ISOLATION_REQUIRED' });
  const unrestricted = ['file.read', 'file.search', 'file.create', 'file.edit', 'file.move', 'file.delete',
    'network.fetch', 'network.send', 'api.call', 'mcp.invoke', 'process.start', 'process.stop']
    .map((operation) => ({ operation, decision: 'allow' }));
  policies = [{ rules: unrestricted }];
  assert.equal(await app.run(request, async () => 'started'), 'started');
  policies.push({ rules: [{ operation: 'file.edit', decision: 'deny', pathPrefix: 'private' }] });
  await assert.rejects(app.run(request, async () => assert.fail()), { code: 'AGENT_PERMISSION_ISOLATION_REQUIRED' });
});
