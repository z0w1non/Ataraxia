import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createSessionExecutionStore } from '../../src/application/session-execution-store.js';
import { createSessionWorkflowApplication } from '../../src/application/session-workflow-application.js';

function setup(overrides = {}) {
  const root = '/projects';
  const files = new Map([
    ['/projects/Research/sessions/session-a/session.json', {
      artifact_type: 'session', id: 'session-a', task_file: 'session-a.task.json',
    }],
    ['/projects/Research/sessions/session-a/session-a.task.json', {
      name: 'session-a', goal: '', workflow: { stages: [{ id: 'Core', role: 'core' }] }, roles: [],
    }],
  ]);
  const fileSystem = {
    async listDirectories(directory) {
      if (directory === root) return [{ name: 'Research', isDirectory: true, isSymbolicLink: false }];
      if (directory === '/projects/Research/sessions') return [{ name: 'session-a', isDirectory: true, isSymbolicLink: false }];
      return [];
    },
    async readJson(filePath) {
      if (!files.has(filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return structuredClone(files.get(filePath));
    },
    async writeJsonAtomically(filePath, value) { files.set(filePath, structuredClone(value)); },
    ...overrides.fileSystem,
  };
  const pathBasenames = [];
  const paths = {
    pathApi: { basename(value) { pathBasenames.push(value); return path.posix.basename(value); } },
    resolveProjectPath: (base, name) => `${base}/${name}`,
    resolveSessionRoot: (project) => `${project}/sessions`,
    resolveSessionPath: (sessions, id) => `${sessions}/${id}`,
    resolveSessionFilePath: (session, name) => `${session}/${name}`,
    isWithinDirectory: (base, child) => child.startsWith(`${base}/`) && child.length > base.length + 1,
    ...overrides.paths,
  };
  return { store: createSessionExecutionStore({ root, fileSystem, paths }), files, fileSystem, paths, pathBasenames };
}

test('確認待ちと回答はセッション保存を往復し未回答時にロールを起動しない', async () => {
  const { store, files } = setup();
  const taskPath = '/projects/Research/sessions/session-a/session-a.task.json';
  const reporter = { id: 'reporter', display_name: '報告', purpose: 'Report',
    input_schema: { type: 'object', properties: {} }, output_schema: { type: 'object',
      required: ['result', 'role_text', 'response_text'], properties: {
        result: { type: 'string' }, role_text: { type: 'string' }, response_text: { type: 'string' },
      } } };
  files.set(taskPath, { name: 'session-a', goal: '', request_media_paths: [], roles: [reporter], workflow: {
    terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    stages: [{ id: 'DirectReport', role: 'reporter', default_next: 'Complete', transitions: [{ next: 'Complete' }] }],
  } });
  const calls = [];
  const run = createSessionWorkflowApplication({ sessionExecutionStore: store, maxWorkflowRoles: 4,
    createRequestId: () => 'b'.repeat(32), now: () => new Date(), executeRole: async ({ role, input }) => {
      calls.push(role.id);
      assert.deepEqual(input.clarification_answers, [{ id: 'target', value: '合成対象' }]);
      return { result: 'done', role_text: '報告', response_text: '合成回答' };
    } });
  const base = { projectName: 'Research', sessionId: 'session-a', request: '回答してください',
    config: { core_workflow_enabled: false } };
  await run({ ...base, clarification: { request_id: 'question-1', questions: [{ id: 'target', question: '対象は何ですか' }] } });
  assert.equal((await store.getExecutionData('Research', 'session-a')).state.clarification.status, 'waiting');
  assert.deepEqual(calls, []);
  const result = await run({ ...base, resume: true, clarificationResponse: {
    request_id: 'question-1', answers: [{ id: 'target', value: '合成対象' }],
  } });
  assert.equal(result.complete, true);
  assert.equal((await store.getExecutionData('Research', 'session-a')).state.clarification.status, 'answered');
  assert.deepEqual(calls, ['reporter']);
});

test('旧セッションはCore実行前に移行され、保存後の再読込でも開始形を維持する', async () => {
  const { store, files } = setup();
  const roleDefinitions = ['core', 'reporter', 'planner'].map((id) => ({ id, display_name: id,
    purpose: id, system_prompt: `${id}.json`, input_schema: { type: 'object', properties: {} },
    output_schema: { type: 'object', required: ['result'], properties: { result: { type: 'string' } } } }));
  roleDefinitions[0].output_schema.properties.workflow = { type: 'object', properties: { roles: { type: 'array', items: {
    type: 'object', properties: { role: { type: 'string' }, display_name: { type: 'string' } },
  } } } };
  const taskPath = '/projects/Research/sessions/session-a/session-a.task.json';
  files.set(taskPath, { name: 'session-a', goal: '', roles: [roleDefinitions[2]], workflow: {
    terminal_state: 'Complete', initial_stage: 'Plan', stages: [{ id: 'Plan', role: 'planner',
      default_next: 'Complete', transitions: [{ next: 'Complete' }] }],
  } });
  const seen = [];
  const run = createSessionWorkflowApplication({ sessionExecutionStore: store, sessionTaskRoleDefinitions: roleDefinitions,
    prepareLegacyRoleMedia: async () => [],
    maxWorkflowRoles: 4, createRequestId: () => 'b'.repeat(32), now: () => new Date(),
    executeRole: async ({ role }) => {
      seen.push(role.id);
      assert.equal(files.get(taskPath).workflow.stages[0].id, 'Core');
      return { result: 'plan', role_text: '計画', workflow: { roles: [{ role: 'planner', display_name: '計画' }] } };
    },
  });
  await run({ projectName: 'Research', sessionId: 'session-a', request: '計画を作成してください', maxSteps: 1 });
  const reloaded = await store.getExecutionData('Research', 'session-a');
  assert.deepEqual(seen, ['core']);
  assert.equal(reloaded.task.workflow.stages[0].id, 'Core');
  assert.ok(reloaded.task.roles.some((role) => role.id === 'reporter'));
  assert.equal(Object.hasOwn(reloaded.task.workflow, 'initial_stage'), false);
  assert.equal(reloaded.task.goal, '計画を作成してください');
});

test('loads session task and an initial Core state when state.json is absent', async () => {
  const { store, pathBasenames } = setup();
  const loaded = await store.getExecutionData('Research', 'session-a');
  assert.equal(loaded.task.name, 'session-a');
  assert.deepEqual(loaded.state, { cycle: 0, phase: 'Core', history: [], results: {} });
  assert.deepEqual(pathBasenames, ['session-a.task.json']);
});

test('reads and atomically saves task and state only beneath the resolved session', async () => {
  const { store, files } = setup();
  const task = { name: 'session-a', goal: 'new goal', workflow: { stages: [{ id: 'Core', role: 'core' }] }, roles: [] };
  const state = { cycle: 1, phase: 'Core', history: [], results: {} };
  await store.saveExecutionData('Research', 'session-a', { task, state });
  assert.deepEqual(files.get('/projects/Research/sessions/session-a/session-a.task.json'), task);
  assert.deepEqual(files.get('/projects/Research/sessions/session-a/state.json'), state);
  assert.deepEqual(await store.getExecutionData('Research', 'session-a'), { task, state });
});

test('rejects traversal and unsafe metadata before task or state writes', async () => {
  const { store, files } = setup();
  await assert.rejects(store.getExecutionData('Research', '../other'), /session ID/i);
  const sessionPath = '/projects/Research/sessions/session-a/session.json';
  files.set(sessionPath, { artifact_type: 'session', id: 'session-a', task_file: '../outside.task.json' });
  await assert.rejects(store.getExecutionData('Research', 'session-a'), /task_file/i);
  assert.equal(files.has('/projects/Research/sessions/../outside.task.json'), false);
});

test('rejects missing sessions, mismatched task IDs, and invalid state before writes', async () => {
  const { store, files } = setup();
  await assert.rejects(store.getExecutionData('Research', 'session-b'), /does not exist/i);
  const data = await store.getExecutionData('Research', 'session-a');
  await assert.rejects(store.saveExecutionData('Research', 'session-a', {
    task: { ...data.task, name: 'other' }, state: data.state,
  }), /task name/i);
  await assert.rejects(store.saveExecutionData('Research', 'session-a', {
    task: data.task, state: { ...data.state, phase: '' },
  }), /state/i);
  assert.equal(files.has('/projects/Research/sessions/session-a/state.json'), false);
});
