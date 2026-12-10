import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionWorkflowApplication } from '../../src/application/session-workflow-application.js';
import { createRoleExecutionApplication } from '../../src/application/role-execution-application.js';

function taskFixture() {
  const baseSchema = { type: 'object', required: ['result', 'role_text'], properties: {
    result: { type: 'string' }, role_text: { type: 'string' },
  } };
  const coreSchema = structuredClone(baseSchema);
  coreSchema.required.push('workflow');
  coreSchema.properties.workflow = { type: 'object', properties: { roles: { type: 'array', items: {
    type: 'object', required: ['role', 'display_name'], properties: {
      role: { type: 'string' }, display_name: { type: 'string' },
    },
  } } } };
  const reporterSchema = structuredClone(baseSchema);
  reporterSchema.required.push('response_text');
  reporterSchema.properties.response_text = { type: 'string' };
  return {
    name: 'session-a', goal: '', context: '', constraints: [], roles: [
      { id: 'core', purpose: 'Plan', input_schema: { type: 'object', properties: {} }, output_schema: coreSchema },
      { id: 'researcher', display_name: '調査', purpose: 'Research', input_schema: { type: 'object', properties: { goal: { type: 'string' } } }, output_schema: baseSchema },
      { id: 'reporter', display_name: '報告者', purpose: 'Report', input_schema: { type: 'object', properties: { goal: { type: 'string' } } }, output_schema: reporterSchema },
    ],
    workflow: { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
      stages: [{ id: 'Core', role: 'core', default_next: 'Core', transitions: [{ next: 'Core' }], allowed_next_stages: ['Core'] }] },
  };
}

function setup(executeRole, options = {}) {
  let data = { task: taskFixture(), state: { cycle: 0, phase: 'Core', history: [], results: {} } };
  const saves = [];
  const sessionExecutionStore = {
    async getExecutionData(projectName, sessionId) {
      assert.equal(projectName, 'Research');
      assert.equal(sessionId, 'session-a');
      return structuredClone(data);
    },
    async saveExecutionData(projectName, sessionId, next) {
      saves.push({ projectName, sessionId, data: structuredClone(next) });
      data = structuredClone(next);
    },
  };
  const run = createSessionWorkflowApplication({
    sessionExecutionStore,
    executeRole,
    maxWorkflowRoles: 4,
    createRequestId: () => 'b'.repeat(32),
    now: () => new Date('2026-12-06T00:00:00Z'),
    ...options,
  });
  return { run, saves, getData: () => structuredClone(data) };
}

test('loads and persists task/state through the Session store across a full Core-to-Reporter run', async () => {
  const observed = [];
  const { run, saves, getData } = setup(async ({ role, onPromptInspectionEvent }) => {
    observed.push(onPromptInspectionEvent);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    if (role.id === 'reporter') return { result: 'summary', role_text: '回答', response_text: '最終回答' };
    return { result: 'research', role_text: '調査結果' };
  });
  const onPromptInspectionEvent = () => {};
  const result = await run({ projectName: 'Research', sessionId: 'session-a', request: '質問', onPromptInspectionEvent });
  assert.equal(result.response_text, '最終回答');
  assert.equal(result.state.phase, 'Complete');
  assert.ok(saves.length >= 8);
  assert.ok(saves.every((save) => save.data.task.goal === '質問'));
  assert.equal(getData().state.phase, 'Complete');
  assert.ok(observed.every((observer) => observer === onPromptInspectionEvent));
  assert.deepEqual(getData().state.results['Q1_Report'].response_text, '最終回答');
});

test('persists a bounded Session step and resumes without rerunning completed roles', async () => {
  const calls = [];
  const { run, getData } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'reporter'
      ? { result: 'summary', role_text: '報告', response_text: '完了' }
      : { result: 'research', role_text: '調査結果' };
  });
  const first = await run({ projectName: 'Research', sessionId: 'session-a', request: '質問', maxSteps: 1 });
  assert.equal(first.complete, false);
  assert.equal(getData().state.phase, 'Q1_Role01');
  const resumed = await run({ projectName: 'Research', sessionId: 'session-a', request: '質問', resume: true, maxSteps: 2 });
  assert.equal(resumed.complete, true);
  assert.equal(resumed.response_text, '完了');
  assert.deepEqual(calls, ['core', 'researcher', 'reporter']);
});

test('forwards Reporter continuation to execution while preserving the persisted goal and prior results', async () => {
  const calls = [];
  const { run, getData } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'reporter'
      ? { result: 'continued summary', role_text: '報告を継続', response_text: '続きの回答' }
      : { result: 'research', role_text: '調査結果' };
  });
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'original request' });
  calls.length = 0;
  const priorResults = structuredClone(getData().state.results);
  const continuation = await run({ projectName: 'Research', sessionId: 'session-a', request: '補足してください。', continueReporter: true });
  assert.equal(continuation.response_text, '続きの回答');
  assert.deepEqual(calls, ['reporter']);
  assert.equal(getData().task.goal, 'original request');
  assert.equal(getData().state.results.Q1_Role01.result, priorResults.Q1_Role01.result);
  assert.equal(getData().state.results.Q1_Report.response_text, '続きの回答');
});

test('creates a transient macro context from project, session, request, and the injected clock', async () => {
  const observed = [];
  const clock = new Date('2026-12-06T00:00:00Z');
  const pad = (value) => String(value).padStart(2, '0');
  const offset = -clock.getTimezoneOffset();
  const expectedDate = `${clock.getFullYear()}-${pad(clock.getMonth() + 1)}-${pad(clock.getDate())}`;
  const expectedTime = `${pad(clock.getHours())}:${pad(clock.getMinutes())}:${pad(clock.getSeconds())} ${offset < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  const { run } = setup(async ({ role, config }) => {
    observed.push(config.prompt_macro_context);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'reporter' ? { result: 'summary', role_text: '回答', response_text: '完了' }
      : { result: 'research', role_text: '調査結果' };
  }, { getSessionTitle: async () => 'Session Beta' });
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'Review this change.' });
  assert.equal(observed.length, 3);
  assert.ok(observed.every((context) => context.project === 'Research'
    && context.session === 'Session Beta' && context.request === 'Review this change.'
    && context.date === expectedDate && context.time === expectedTime));
});

test('expands workflow macro values into real Completion messages without calling an external model', async () => {
  const sent = [];
  const executeRole = createRoleExecutionApplication({
    resolveSystemPrompt: async () => 'Role prompt for {{project}} / {{session}} / {{request}}.',
    sendCompletion: async (_config, completion) => {
      sent.push(structuredClone(completion));
      const roleId = completion.response_format.json_schema.name.replace(/_response$/u, '');
      const value = roleId === 'core'
        ? { result: 'plan', role_text: 'planned', workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } }
        : roleId === 'reporter' ? { result: 'summary', role_text: 'reported', response_text: '完了' }
          : { result: 'research', role_text: 'researched' };
      return { choices: [{ message: { content: JSON.stringify(value) } }] };
    },
  });
  const component = { id: 'research-macro', name: 'Research', content: 'Use {{date}} for {{request}}.', order: 0, enabled: true, roles: ['researcher'] };
  const { run } = setup(executeRole, {
    getSessionTitle: async () => 'Session Beta',
    getPromptComponents: async () => [component],
    getAgentProfilePrompt: async () => 'Profile {{project}} at {{time}}.',
  });
  const result = await run({ projectName: 'Research', sessionId: 'session-a', request: 'Review this change.',
    config: { agent_common_prompt: 'Shared {{project}}/{{session}}/{{request}}.' } });
  assert.equal(result.response_text, '完了');
  assert.equal(sent.length, 3);
  assert.ok(sent.every(({ messages }) => messages[0].content.includes('Role prompt for Research / Session Beta / Review this change.')));
  assert.ok(sent.every(({ messages }) => messages[0].content.includes('Shared Research/Session Beta/Review this change.')));
  assert.ok(sent.every(({ messages }) => messages[0].content.includes('Profile Research at ')));
  assert.ok(sent.every(({ messages }) => !messages[0].content.includes('{{')));
  assert.match(sent[1].messages[0].content, /## Research\nUse \d{4}-\d{2}-\d{2} for Review this change\./u);
});

test('loads project and session prompt components into the workflow role execution configuration', async () => {
  const observed = [];
  const component = { id: 'research-rules', name: 'Research rules', content: 'Cite sources.', order: 1,
    enabled: true, roles: ['researcher'] };
  const { run } = setup(async ({ role, config }) => {
    observed.push({ role: role.id, components: config.prompt_components });
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    if (role.id === 'reporter') return { result: 'summary', role_text: '回答', response_text: '最終回答' };
    return { result: 'research', role_text: '調査結果' };
  }, { getPromptComponents: async (projectName, sessionId) => {
    assert.deepEqual([projectName, sessionId], ['Research', 'session-a']);
    return [component];
  } });
  await run({ projectName: 'Research', sessionId: 'session-a', request: '質問' });
  assert.deepEqual(observed.map(({ role, components }) => [role, components]), [
    ['core', [component]], ['researcher', [component]], ['reporter', [component]],
  ]);
});

test('adds a resolved session agent profile to each workflow execution configuration', async () => {
  const observed = [];
  const { run } = setup(async ({ role, config }) => {
    observed.push([role.id, config.agent_profile_prompt]);
    if (role.id === 'core') return { result: 'ok', role_text: 'planned', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'reporter' ? { result: 'ok', role_text: 'done', response_text: 'done' } : { result: 'ok', role_text: 'research' };
  }, { getAgentProfilePrompt: async () => '[作業プロフィール: Writer]\nUse concise language.' });
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'Test profile', config: {} });
  assert.deepEqual(observed.map(([, profile]) => profile), Array(3).fill('[作業プロフィール: Writer]\nUse concise language.'));
});

test('applies the saved session preset to every role using a cloned config while preserving shared defaults', async () => {
  const observed = [];
  const sharedConfig = { override: { context_size: 4096, max_tokens: 2048 } };
  const snapshot = { id: 'preset-a', name: 'Session', request_parameters: { context_size: 8192, max_tokens: 512 } };
  const { run } = setup(async ({ role, config }) => {
    observed.push([role.id, structuredClone(config.override)]);
    if (role.id === 'core') return { result: 'ok', role_text: 'planned', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'reporter' ? { result: 'ok', role_text: 'done', response_text: 'done' } : { result: 'ok', role_text: 'research' };
  }, { getModelParameterPresetSelection: async () => snapshot,
    validateModelParameters: (value) => structuredClone(value) });
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'test', config: sharedConfig });
  assert.deepEqual(observed, [['core', snapshot.request_parameters], ['researcher', snapshot.request_parameters],
    ['reporter', snapshot.request_parameters]]);
  assert.deepEqual(sharedConfig.override, { context_size: 4096, max_tokens: 2048 });
});

test('keeps Session execution single-flight across independent calls to the wrapper', async () => {
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const { run } = setup(async () => { await barrier; throw new Error('interrupted'); });
  const first = run({ projectName: 'Research', sessionId: 'session-a', request: 'first' });
  await assert.rejects(run({ projectName: 'Research', sessionId: 'session-a', request: 'second' }), /already running/i);
  release();
  await assert.rejects(first, /interrupted/);
});

test('reads and saves task command approvals with current policy fingerprints', async () => {
  const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 };
  const { run, getData } = setup(async () => { throw new Error('Role should not run.'); }, { commandSettings: { allowed_commands: [rule] } });
  assert.deepEqual(await run.getCommandApprovals({ projectName: 'Research', sessionId: 'session-a' }), {
    commands: [rule], approved_ids: [], approval_stale: false,
  });
  const saved = await run.updateCommandApprovals({ projectName: 'Research', sessionId: 'session-a', commandIds: ['git_status'] });
  const expectedFingerprint = createHash('sha256').update(JSON.stringify(rule)).digest('hex');
  assert.deepEqual(saved, { approved_ids: ['git_status'] });
  assert.deepEqual(getData().task.approved_command_ids, ['git_status']);
  assert.equal(getData().task.approved_command_policy_hashes.git_status, expectedFingerprint);
});

test('prevents command approval changes while that Session workflow is active', async () => {
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const { run } = setup(async () => { await barrier; throw new Error('stop'); }, { commandSettings: { allowed_commands: [] } });
  const first = run({ projectName: 'Research', sessionId: 'session-a', request: 'active' });
  await assert.rejects(run.updateCommandApprovals({ projectName: 'Research', sessionId: 'session-a', commandIds: [] }), { code: 'WORKFLOW_ALREADY_RUNNING' });
  release();
  await assert.rejects(first, /stop/);
});

test('rejects incomplete session or workflow dependencies', () => {
  assert.throws(() => createSessionWorkflowApplication({}), /execution store/i);
  assert.throws(() => createSessionWorkflowApplication({
    sessionExecutionStore: { getExecutionData: async () => ({}), saveExecutionData: async () => {} },
  }), /executeRole/i);
});
