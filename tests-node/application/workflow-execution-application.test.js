import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoleExecutionApplication } from '../../src/application/role-execution-application.js';
import { createWorkflowExecutionApplication } from '../../src/application/workflow-execution-application.js';

function outputSchema(properties = {}) {
  return { type: 'object', required: ['result', 'role_text', ...Object.keys(properties)],
    properties: { result: { type: 'string' }, role_text: { type: 'string', minLength: 1 }, ...properties },
    additionalProperties: false };
}

function fixture() {
  return {
    name: 'session-a', goal: '', context: 'session context', constraints: ['be precise'],
    roles: [
      { id: 'core', purpose: 'Choose roles', input_schema: { type: 'object', properties: {} },
        output_schema: outputSchema({ workflow: { type: 'object', required: ['roles'], properties: {
          roles: { type: 'array', minItems: 1, items: { type: 'object', required: ['role', 'display_name'],
            properties: { role: { type: 'string' }, display_name: { type: 'string' } }, additionalProperties: false } },
        }, additionalProperties: false } }) },
      { id: 'researcher', display_name: '調査', purpose: 'Research',
        input_schema: { type: 'object', properties: { goal: { type: 'string' }, results: { type: 'object' }, phase_data: { type: 'object' } } }, output_schema: outputSchema() },
      { id: 'planner', display_name: '計画', purpose: 'Plan',
        input_schema: { type: 'object', properties: { goal: { type: 'string' }, results: { type: 'object' }, phase_data: { type: 'object' } } }, output_schema: outputSchema() },
      { id: 'security_reviewer', display_name: '監査', purpose: 'Review',
        input_schema: { type: 'object', properties: { goal: { type: 'string' }, results: { type: 'object' }, phase_data: { type: 'object' } } }, output_schema: outputSchema() },
      { id: 'executor', display_name: '実行', purpose: 'Execute', input_schema: { type: 'object',
        required: ['required_artifact_headings', 'required_artifact_paths', 'required_artifact_max_lines'],
        properties: { required_artifact_headings: { type: 'array', items: { type: 'string' } },
          required_artifact_paths: { type: 'array', items: { type: 'string' } },
          required_artifact_max_lines: { type: 'integer', minimum: 0 },
          allowed_commands: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' },
            executable: { type: 'string' }, arguments_regex: { type: 'string' } } } } } }, output_schema: outputSchema({
            commands: { type: 'array', items: { type: 'object', required: ['command_id', 'arguments'], properties: {
              command_id: { type: 'string' }, arguments: { type: 'array', items: { type: 'string' } },
            }, additionalProperties: false } },
          }) },
      { id: 'context_compressor', purpose: 'Compress accumulated results',
        input_schema: { type: 'object', properties: { goal: { type: 'string' }, context: { type: 'string' },
          constraints: { type: 'array' }, latest_stage: { type: 'string' }, results: { type: 'object' },
          target_tokens: { type: 'integer' }, user_output_language: { type: 'string' }, internal_language: { type: 'string' } } },
        output_schema: outputSchema({ compressed_context: { type: 'string' } }) },
      { id: 'reporter', display_name: '報告者', purpose: 'Report',
        input_schema: { type: 'object', properties: { goal: { type: 'string' }, results: { type: 'object' }, phase_data: { type: 'object' } } },
        output_schema: outputSchema({ response_text: { type: 'string', minLength: 1 } }) },
    ],
    workflow: { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
      max_core_replans_per_query: 2, stages: [{ id: 'Core', role: 'core', default_next: 'Core',
        transitions: [{ next: 'Core' }], allowed_next_stages: ['Core'] }] },
  };
}

function setup(executeRole, overrides = {}) {
  const taskSaves = [];
  const stateSaves = [];
  const commitCalls = [];
  const app = createWorkflowExecutionApplication({
    executeRole,
    saveTask: async (task) => taskSaves.push(structuredClone(task)),
    saveState: async (state) => stateSaves.push(structuredClone(state)),
    maxWorkflowRoles: 4,
    createRequestId: () => 'a'.repeat(32),
    now: () => new Date('2026-12-06T00:00:00Z'),
    validateStageResult: async () => undefined,
    commitStageResult: async (value) => { commitCalls.push(value.stage.id); return { files_changed: [], commands_run: [] }; },
    ...overrides,
  });
  return { app, taskSaves, stateSaves, commitCalls };
}

test('executes Core, ordered work roles, and Reporter while persisting each state transition', async () => {
  const calls = [];
  const diagnostics = [];
  const onPromptInspectionEvent = () => {};
  const { app, taskSaves, stateSaves, commitCalls } = setup(async ({ role, input, phase, onPromptInspectionEvent, outputSchema: dynamicSchema }) => {
    calls.push({ role: role.id, input: structuredClone(input), phase, onPromptInspectionEvent, outputSchema: structuredClone(dynamicSchema) });
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' }, { role: 'executor', display_name: '実行' },
    ] } };
    if (role.id === 'reporter') return { result: 'summary', role_text: '完了', response_text: '回答です' };
    return { result: role.id, role_text: `${role.id} 完了` };
  }, { writeDiagnostic: (event, data) => diagnostics.push({ event, ...data }) });
  const task = fixture();
  const original = structuredClone(task);
  const result = await app({
    sessionId: 'session-a', task, state: { cycle: 0, phase: 'Core', history: [], results: {} },
    request: '調査して実行してください', config: { user_output_language: 'Japanese' },
    onPromptInspectionEvent, workflowRunId: 'run-core-001',
  });
  assert.deepEqual(calls.map((call) => call.role), ['core', 'researcher', 'executor', 'reporter']);
  assert.equal(calls[0].input.goal, '調査して実行してください');
  assert.deepEqual(calls[1].input.constraints, ['be precise']);
  assert.ok(calls[2].input.results['Q1_Role01']);
  assert.deepEqual(calls[2].input.required_artifact_headings, []);
  assert.deepEqual(calls[2].input.required_artifact_paths, []);
  assert.equal(calls[2].input.required_artifact_max_lines, 0);
  assert.equal(calls[2].outputSchema.properties.commands.maxItems, 0);
  assert.equal(calls[3].input.phase_data.result.result, 'executor');
  assert.deepEqual(commitCalls, ['Q1_Role02']);
  assert.ok(calls.every((call) => call.onPromptInspectionEvent === onPromptInspectionEvent));
  assert.deepEqual(calls.map((call) => call.phase), ['Core', 'Q1_Role01', 'Q1_Role02', 'Q1_Report']);
  assert.deepEqual(calls[0].outputSchema.properties.workflow.properties.roles.maxItems, 4);
  assert.equal(result.response_text, '回答です');
  assert.equal(result.state.phase, 'Complete');
  assert.equal(result.state.core_request_id, result.task.workflow.core_request_id);
  assert.deepEqual(result.state.history.map((entry) => entry.role), ['core', 'researcher', 'executor', 'reporter']);
  assert.equal(result.state.history.every((entry) => entry.status === 'complete'), true);
  assert.ok(taskSaves.length >= 2);
  assert.ok(stateSaves.length >= 8);
  assert.deepEqual(diagnostics.find((event) => event.event === 'core_workflow_install_started').planned_roles,
    ['researcher', 'executor']);
  assert.deepEqual(diagnostics.find((event) => event.event === 'core_workflow_installed').stage_ids,
    ['Core', 'Q1_Role01', 'Q1_Role02', 'Q1_Report']);
  assert.deepEqual(task, original);
});

test('empty workspace collections remain arrays at every role schema boundary', async () => {
  const observed = [];
  const { app } = setup(async ({ role, input }) => {
    observed.push({ role: role.id, workspaceFiles: input.workspace_files, workspaceMedia: input.workspace_media });
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' }, { role: 'executor', display_name: '実行' },
    ] } };
    if (role.id === 'reporter') return { result: 'summary', role_text: '完了', response_text: '回答です' };
    return { result: role.id, role_text: `${role.id} 完了` };
  });

  await app({ sessionId: 'session-a', task: fixture(), state: { cycle: 0, phase: 'Core', history: [], results: {} },
    request: '調査して実行してください', config: { user_output_language: 'Japanese' } });

  assert.ok(observed.length > 0);
  for (const input of observed) {
    assert.deepEqual(input.workspaceFiles, [], `${input.role}のworkspace_filesは空配列でなければなりません`);
    assert.deepEqual(input.workspaceMedia, [], `${input.role}のworkspace_mediaは空配列でなければなりません`);
  }
});

test('restricts Executor generation schema to the exact task-approved command identifiers', async () => {
  const allowed = [{ id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 15 },
    { id: 'git_diff_check', executable: 'git', arguments_regex: '^diff --check$', timeout_seconds: 15 }];
  const requests = [];
  let validationCount = 0;
  const executeRole = createRoleExecutionApplication({ resolveSystemPrompt: async ({ id }) => `Prompt ${id}`,
    sendCompletion: async (_config, request) => {
      requests.push(structuredClone(request));
      if (request.response_format.json_schema.name === 'core_response') return { choices: [{ message: { content: JSON.stringify({
        result: 'plan', role_text: '計画', workflow: { roles: [{ role: 'executor', display_name: '実行' }] },
      }) } }] };
      if (request.response_format.json_schema.name === 'executor_response') {
        const priorExecutorCalls = requests.filter((entry) => entry.response_format.json_schema.name === 'executor_response').length;
        const commandId = priorExecutorCalls === 1 ? 'not_approved' : 'git_status';
        return { choices: [{ message: { content: JSON.stringify({ result: 'done', role_text: '実行',
          commands: [{ command_id: commandId, arguments: ['status'] }] }) } }] };
      }
      return { choices: [{ message: { content: JSON.stringify({ result: 'done', role_text: '完了', response_text: '回答' }) } }] };
    } });
  const { app } = setup(executeRole, { getAllowedCommands: async () => allowed,
    validateStageResult: async () => { validationCount += 1; } });
  await app({ sessionId: 'session-a', task: fixture(), request: 'Implement and verify the change.',
    config: { user_output_language: 'Japanese', json_retry_limit: 1 } });
  const executorRequests = requests.filter((entry) => entry.response_format.json_schema.name === 'executor_response');
  assert.equal(executorRequests.length, 2);
  assert.equal(executorRequests[0].response_format.json_schema.schema.properties.commands.maxItems, 2);
  assert.deepEqual(executorRequests[0].response_format.json_schema.schema.properties.commands.items.properties.command_id.enum,
    ['git_status', 'git_diff_check']);
  assert.deepEqual(executorRequests[1].response_format.json_schema.schema.properties.commands.items.properties.command_id.enum,
    ['git_status', 'git_diff_check']);
  assert.match(executorRequests[1].messages.at(-1).content, /git_status[\s\S]*git_diff_check/u);
  assert.equal(validationCount, 2, 'only the schema-valid retry may reach executor validation and commit validation');
});

test('reloads the configured workflow role maximum for each Core plan validation', async () => {
  let configuredMaximum = 1;
  let reads = 0;
  const calls = [];
  const { app } = setup(async ({ role, outputSchema: schema }) => {
    calls.push({ role: role.id, schemaMaximum: schema?.properties?.workflow?.properties?.roles?.maxItems });
    if (role.id === 'core') return { result: 'plan', role_text: 'plan', workflow: { roles: [
      { role: 'planner', display_name: '計画' }, { role: 'security_reviewer', display_name: '監査' },
    ] } };
    if (role.id === 'reporter') return { result: 'summary', role_text: 'done', response_text: '回答' };
    return { result: role.id, role_text: 'done' };
  }, { getMaxWorkflowRoles: async () => { reads += 1; return configuredMaximum; } });

  await assert.rejects(app({ sessionId: 'session-a', task: fixture(),
    state: { cycle: 0, phase: 'Core', history: [], results: {} },
    request: 'Plan a phased passkey rollout and review its security before implementation.' }),
  /workflow\.roles|configured maximum of 1/u);
  assert.deepEqual(calls, [{ role: 'core', schemaMaximum: 1 }]);
  configuredMaximum = 2;
  const result = await app({ sessionId: 'session-a', task: fixture(),
    state: { cycle: 0, phase: 'Core', history: [], results: {} },
    request: 'Plan a phased passkey rollout and review its security before implementation.' });
  assert.equal(result.complete, true);
  assert.equal(calls[1].schemaMaximum, 2);
  assert.deepEqual(calls.map(({ role }) => role), ['core', 'core', 'planner', 'security_reviewer', 'reporter']);
  assert.equal(reads, 2);
});

test('stops after requested stages and resumes without repeating a committed Executor stage', async () => {
  const calls = [];
  const { app, commitCalls } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
      { role: 'executor', display_name: '実行' },
    ] } };
    return role.id === 'reporter'
      ? { result: 'summary', role_text: '報告', response_text: '完了' }
      : { result: role.id, role_text: '処理結果' };
  });
  const first = await app({ sessionId: 'session-a', task: fixture(), state: { cycle: 0, phase: 'Core', history: [], results: {} },
    request: '依頼', maxSteps: 1 });
  assert.equal(first.complete, false);
  assert.equal(first.steps_completed, 1);
  assert.equal(first.response_text, undefined);
  assert.equal(first.state.phase, 'Q1_Role01');
  assert.deepEqual(calls, ['core']);

  const afterResearch = await app({ sessionId: 'session-a', task: first.task, state: first.state,
    request: '依頼', resume: true, maxSteps: 1 });
  assert.equal(afterResearch.complete, false);
  assert.equal(afterResearch.state.phase, 'Q1_Role02');
  const afterExecutor = await app({ sessionId: 'session-a', task: afterResearch.task, state: afterResearch.state,
    request: '依頼', resume: true, maxSteps: 1 });
  assert.equal(afterExecutor.complete, false);
  assert.equal(afterExecutor.steps_completed, 1);
  assert.equal(afterExecutor.state.phase, 'Q1_Report');
  assert.deepEqual(commitCalls, ['Q1_Role02']);
  const resumed = await app({ sessionId: 'session-a', task: afterExecutor.task, state: afterExecutor.state,
    request: '依頼', resume: true, maxSteps: 1 });
  assert.equal(resumed.complete, true);
  assert.equal(resumed.steps_completed, 1);
  assert.equal(resumed.response_text, '完了');
  assert.deepEqual(calls, ['core', 'researcher', 'executor', 'reporter']);
  assert.deepEqual(commitCalls, ['Q1_Role02']);
});

test('rejects invalid workflow step limits and terminal-state resume before persistence', async () => {
  const { app, taskSaves, stateSaves } = setup(async () => { throw new Error('role must not execute'); });
  const task = fixture();
  const state = { cycle: 0, phase: 'Core', history: [], results: {} };
  await assert.rejects(app({ sessionId: 'session-a', task, state, request: '依頼', maxSteps: 0 }), /maxSteps/u);
  await assert.rejects(app({ sessionId: 'session-a', task, state: { ...state, phase: 'Complete' }, request: '依頼', resume: true }),
    { code: 'WORKFLOW_RESUME_UNAVAILABLE' });
  assert.equal(taskSaves.length, 0);
  assert.equal(stateSaves.length, 0);
});

test('continues a completed session by rerunning Reporter alone and preserves prior work results', async () => {
  const calls = [];
  const diagnostics = [];
  const { app, stateSaves } = setup(async ({ role, input }) => {
    calls.push({ role: role.id, input: structuredClone(input) });
    return { result: 'updated', role_text: '回答更新', response_text: '続きの回答' };
  }, { writeDiagnostic: (event, data) => diagnostics.push({ event, ...data }) });
  const task = fixture();
  task.goal = '元の依頼';
  task.workflow.stages = [
    { id: 'Q1_Role01', role: 'researcher', default_next: 'Q1_Report', transitions: [{ next: 'Q1_Report' }], allowed_next_stages: ['Q1_Report'] },
    { id: 'Q1_Report', role: 'reporter', default_next: 'Complete', transitions: [{ next: 'Complete' }], allowed_next_stages: ['Complete'] },
  ];
  const state = { cycle: 0, phase: 'Complete', history: [
    { timestamp: '2026-12-06T00:00:00.000Z', cycle: 0, phase: 'Q1_Role01', role: 'researcher', status: 'complete', result: { result: 'research', role_text: '調査済み' } },
    { timestamp: '2026-12-06T00:00:00.000Z', cycle: 0, phase: 'Q1_Report', role: 'reporter', status: 'complete', result: { result: 'summary', role_text: '回答済み', response_text: '以前の回答' } },
  ], results: { Q1_Role01: { result: 'research' }, Q1_Report: { result: 'summary', response_text: '以前の回答' } } };
  const result = await app({ sessionId: 'session-a', task, state, request: '回答の続きを作成してください。',
    continueReporter: true, workflowRunId: 'run-reporter-001' });
  assert.deepEqual(calls.map(({ role }) => role), ['reporter']);
  assert.equal(calls[0].input.goal, '元の依頼');
  assert.equal(result.response_text, '続きの回答');
  assert.equal(result.state.phase, 'Complete');
  assert.equal(result.state.results.Q1_Role01.result, 'research');
  assert.deepEqual(result.state.history.map(({ role }) => role), ['researcher', 'reporter', 'reporter']);
  assert.ok(stateSaves.some((saved) => saved.phase === 'Q1_Report'));
  assert.deepEqual(diagnostics[1], { event: 'reporter_continuation_started', workflow_run_id: 'run-reporter-001',
    phase: 'Q1_Report', cycle: 0 });
});

test('rejects invalid Reporter continuation before task or state persistence and role execution', async () => {
  let roleCalls = 0;
  const { app, taskSaves, stateSaves } = setup(async () => { roleCalls += 1; });
  const invalidState = { cycle: 0, phase: 'Core', history: [], results: {} };
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), state: invalidState,
    request: '回答の続きを作成してください。', continueReporter: true }), { code: 'REPORTER_CONTINUATION_UNAVAILABLE' });
  assert.equal(roleCalls, 0);
  assert.equal(taskSaves.length, 0);
  assert.equal(stateSaves.length, 0);
});

test('passes deterministic available role hints to Core and leaves unknown requests unconstrained', async () => {
  const calls = [];
  const { app } = setup(async ({ role, input }) => {
    calls.push({ role: role.id, input: structuredClone(input) });
    if (role.id === 'core') return { result: 'planned', role_text: '変更', workflow: { roles: [
      { role: 'executor', display_name: '実行' },
    ] } };
    if (role.id === 'reporter') return { result: 'reported', role_text: '完了', response_text: '保存しました。' };
    return { result: 'done', role_text: '変更完了' };
  });
  const task = fixture();
  task.goal = 'Please update the configuration file to use the new timeout.';
  await app({ sessionId: 'session-a', task, state: { cycle: 0, phase: 'Core', history: [], results: {} }, request: task.goal });
  assert.deepEqual(calls[0].input.required_workflow_roles, ['executor']);

  const unknown = fixture();
  unknown.goal = 'Please help with this.';
  const unknownCalls = [];
  const unknownApp = setup(async ({ role, input }) => {
    unknownCalls.push({ role: role.id, input: structuredClone(input) });
    if (role.id === 'core') return { result: 'planned', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    if (role.id === 'reporter') return { result: 'reported', role_text: '完了', response_text: '確認しました。' };
    return { result: 'done', role_text: '完了' };
  }).app;
  await unknownApp({ sessionId: 'session-b', task: unknown, state: { cycle: 0, phase: 'Core', history: [], results: {} }, request: unknown.goal });
  assert.deepEqual(unknownCalls[0].input.required_workflow_roles, []);
});

test('rejects a Core plan that conflicts with requested role order before running work roles', async () => {
  const calls = [];
  const { app, taskSaves } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: 'plan', workflow: { roles: [
      { role: 'verifier', display_name: '確認' }, { role: 'executor', display_name: '実行' },
    ] } };
    return { result: role.id, role_text: 'done', response_text: 'unexpected' };
  });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(),
    request: 'Create answer.txt with exactly 4, then verify its contents.' }), /executor.*verifier/u);
  assert.deepEqual(calls, ['core']);
  assert.equal(taskSaves.length, 1);
});

test('records sanitized workflow lifecycle events for diagnosis without query or exception text', async () => {
  const diagnostics = [];
  const { app } = setup(async () => { throw Object.assign(new Error('sensitive user request text'), { code: 'MODEL_TIMEOUT' }); }, {
    writeDiagnostic: (event, details) => diagnostics.push({ event, ...details }),
  });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'private query text',
    workflowRunId: 'run-0123456789abcdef', config: {} }), { code: 'MODEL_TIMEOUT' });
  assert.deepEqual(diagnostics.map((event) => event.event), [
    'workflow-run-started', 'workflow-role-started', 'workflow-role-failed', 'workflow-run-failed',
  ]);
  assert.equal(diagnostics.every((event) => event.workflow_run_id === 'run-0123456789abcdef'), true);
  assert.equal(diagnostics.find((event) => event.event === 'workflow-role-failed').error_code, 'MODEL_TIMEOUT');
  assert.doesNotMatch(JSON.stringify(diagnostics), /private query text|sensitive user request text/u);
});

test('compresses accumulated role results at the configured threshold and persists the summary', async () => {
  const calls = [];
  const inspectionEvents = [];
  const { app, stateSaves } = setup(async ({ role, input }) => {
    calls.push({ role: role.id, input: structuredClone(input) });
    if (role.id === 'context_compressor') return { result: 'compressed', role_text: '圧縮', compressed_context: 'retained facts' };
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } };
    if (role.id === 'reporter') return { result: 'summary', role_text: '完了', response_text: '回答です' };
    return { result: 'research', role_text: '調査完了' };
  }, { countTokens: async () => 12 });
  const initial = { cycle: 0, phase: 'Core', history: [], results: { previous: { result: 'large result' } } };
  const result = await app({ sessionId: 'session-a', task: fixture(), state: initial, request: 'continue', config: {
    api_server: 'http://127.0.0.1:5001', token_count_path: '/api/tokenize', protocol: 'koboldcpp', model_id: 'synthetic',
    context_compression: { enabled: true, trigger_tokens: 10, target_tokens: 128, role: 'context_compressor' },
  }, onPromptInspectionEvent: (event) => inspectionEvents.push(event) });
  assert.equal(calls[0].role, 'context_compressor');
  assert.equal(calls[0].input.target_tokens, 128);
  assert.equal(calls[1].role, 'core');
  assert.equal(calls[1].input.context_summary.compressed_context, 'retained facts');
  assert.equal(result.state.context_summary.compressed_context, 'retained facts');
  assert.ok(stateSaves.some((state) => state.context_summary?.compressed_context === 'retained facts'));
  assert.deepEqual(inspectionEvents.map((event) => event.event_kind), Array(3).fill(['tokenizer_request', 'tokenizer_result']).flat());
  assert.equal(inspectionEvents[0].phase, 'Core');
  assert.equal(inspectionEvents[0].role, 'core');
  assert.equal(inspectionEvents[1].token_count, 12);
  assert.ok(inspectionEvents.filter((event) => event.event_kind === 'tokenizer_result')
    .every((event) => event.phase && ['core', 'researcher', 'reporter'].includes(event.role) && event.token_count === 12));
});

test('fails before invoking a workflow role when enabled accumulated-context counting is unavailable', async () => {
  let roleCalls = 0;
  const { app } = setup(async () => { roleCalls += 1; });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'continue', config: {
    context_compression: { enabled: true, trigger_tokens: 1, target_tokens: 64, role: 'context_compressor' },
  } }), /token counter/i);
  assert.equal(roleCalls, 0);
});

test('passes only the task-approved command rules into the Executor role input', async () => {
  let executorInput;
  const allowed = [{ id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 }];
  const { app } = setup(async ({ role, input }) => {
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'executor', display_name: '実行' },
    ] } };
    if (role.id === 'executor') executorInput = structuredClone(input);
    if (role.id === 'reporter') return { result: 'summary', role_text: '完了', response_text: '回答です' };
    return { result: role.id, role_text: `${role.id} 完了` };
  }, { getAllowedCommands: async (task) => { assert.ok(task); return allowed; } });
  await app({ sessionId: 'session-a', task: fixture(), state: { cycle: 0, phase: 'Core', history: [], results: {} },
    request: 'コマンドを承認して実行', config: {} });
  assert.deepEqual(executorInput.allowed_commands, allowed);
});

test('rejects an invalid Core plan before installing it or invoking a work role', async () => {
  const calls = [];
  const { app, taskSaves } = setup(async ({ role }) => {
    calls.push(role.id);
    return { result: 'bad', role_text: 'invalid plan', workflow: { roles: [{ role: 'unknown', display_name: 'Unknown' }] } };
  });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'do it' }), { code: 'WORKFLOW_INVALID' });
  assert.deepEqual(calls, ['core']);
  assert.equal(taskSaves.length, 1);
});

test('marks a failed role in history and does not invoke following roles', async () => {
  const calls = [];
  const { app, stateSaves } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: 'plan', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    throw Object.assign(new Error('Local model unavailable'), { code: 'MODEL_OFFLINE' });
  });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'do it' }), /Local model unavailable/);
  assert.deepEqual(calls, ['core', 'researcher']);
  const lastSavedState = stateSaves.at(-1);
  assert.equal(lastSavedState.history.at(-1).status, 'failed');
  assert.equal(lastSavedState.history.at(-1).error_code, 'MODEL_OFFLINE');
  assert.equal(lastSavedState.phase, 'Q1_Role01');
});

test('records role-input adapter failures against the active stage before stopping the workflow', async () => {
  const calls = [];
  const { app, stateSaves } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: 'plan', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return { result: 'unexpected', role_text: 'unexpected' };
  }, {
    prepareRoleInput: async ({ stage, input }) => {
      if (stage.id !== 'Core') throw new Error('Workspace snapshot unavailable.');
      return input;
    },
  });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'research' }), /snapshot unavailable/);
  assert.deepEqual(calls, ['core']);
  assert.equal(stateSaves.at(-1).history.at(-1).role, 'researcher');
  assert.equal(stateSaves.at(-1).history.at(-1).status, 'failed');
});

test('passes request-scoped reference selections to user-role preparation without persisting them in the task', async () => {
  const selections = [];
  const { app, taskSaves } = setup(async ({ role }) => {
    if (role.id === 'core') return { result: 'plan', role_text: 'plan', workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } };
    if (role.id === 'reporter') return { result: 'summary', role_text: 'done', response_text: '回答' };
    return { result: 'done', role_text: 'done' };
  }, {
    prepareRoleInput: async ({ stage, input, referenceAttachments }) => {
      if (stage.role === 'researcher') selections.push(referenceAttachments);
      return input;
    },
  });
  const requestSelection = { paths: ['docs/brief.md'], expectedSourceHashes: { 'docs/brief.md': 'a'.repeat(64) } };
  await app({ sessionId: 'session-a', task: fixture(), request: 'Use the brief.', referenceAttachments: requestSelection });
  assert.deepEqual(selections, [requestSelection]);
  assert.equal(taskSaves.every((task) => !Object.hasOwn(task, 'request_reference_paths')), true);
});

test('does not run an Executor role without the workspace validation and change ports', async () => {
  const calls = [];
  const { app, commitCalls } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: 'plan', workflow: { roles: [
      { role: 'executor', display_name: '実行' },
    ] } };
    return { result: role.id, role_text: 'done' };
  }, { validateStageResult: undefined, commitStageResult: undefined });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'make a change' }), /requires workspace validation/i);
  assert.deepEqual(calls, ['core']);
  assert.deepEqual(commitCalls, []);
});

test('validates Executor output before committing workspace effects', async () => {
  const events = [];
  const { app } = setup(async ({ role }) => {
    if (role.id === 'core') return { result: 'plan', role_text: 'plan', workflow: { roles: [
      { role: 'executor', display_name: '実行' },
    ] } };
    return { result: 'unsafe proposal', role_text: 'done' };
  }, {
    validateStageResult: async ({ result }) => { events.push(`validate:${result.result}`); throw new Error('Unsafe workspace proposal.'); },
    commitStageResult: async () => { events.push('commit'); return { files_changed: [], commands_run: [] }; },
  });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'make a change' }), /Unsafe workspace proposal/);
  assert.deepEqual(events, ['validate:unsafe proposal']);
});

test('retries a safety-rejected Executor response within Role execution and commits only the accepted candidate', async () => {
  const requests = [];
  const validationResults = [];
  const commitResults = [];
  const roleExecution = createRoleExecutionApplication({ resolveSystemPrompt: async ({ id }) => `Prompt ${id}`,
    sendCompletion: async (_config, request) => {
      requests.push(structuredClone(request));
      const prompt = request.messages[0].content;
      if (prompt.includes('Prompt core')) return { choices: [{ message: { content: JSON.stringify({ result: 'plan', role_text: '役割選択',
        workflow: { roles: [{ role: 'executor', display_name: '実行' }] } }) } }] };
      if (prompt.includes('Prompt executor')) {
        const previousRetry = requests.filter((item) => item.messages[0].content.includes('Prompt executor')).length;
        const response = previousRetry === 1
          ? { result: 'rejected', role_text: '拒否案', file_changes: [{ path: '../outside.txt' }], commands: [] }
          : { result: 'accepted', role_text: '修正案', file_changes: [{ path: 'inside.txt' }], commands: [] };
        return { choices: [{ message: { content: JSON.stringify(response) } }] };
      }
      return { choices: [{ message: { content: JSON.stringify({ result: 'summary', role_text: '完了', response_text: '回答です' }) } }] };
    } });
  const task = fixture();
  const executor = task.roles.find((candidate) => candidate.id === 'executor');
  executor.output_schema = { type: 'object', required: ['result', 'role_text', 'file_changes', 'commands'], properties: {
    result: { type: 'string' }, role_text: { type: 'string', minLength: 1 },
    file_changes: { type: 'array', items: { type: 'object' } },
    commands: { type: 'array', items: { type: 'object', properties: { command_id: { type: 'string' } } } },
  }, additionalProperties: false };
  const app = createWorkflowExecutionApplication({ executeRole: roleExecution, saveTask: async () => {}, saveState: async () => {},
    validateStageResult: async ({ result }) => {
      validationResults.push(result.result);
      if (result.file_changes[0]?.path === '../outside.txt') {
        throw Object.assign(new Error('Workspace path escapes the assigned root.'), { code: 'UNSAFE_WORKSPACE_PATH' });
      }
    },
    commitStageResult: async ({ result }) => { commitResults.push(result.result); return { files_changed: ['inside.txt'], commands_run: [] }; },
    maxWorkflowRoles: 4, createRequestId: () => 'a'.repeat(32), now: () => new Date('2026-12-06T00:00:00Z'),
  });
  const completed = await app({ sessionId: 'session-a', task, request: 'Create a file inside the workspace.',
    config: { json_retry_limit: 1 } });
  const executorRequests = requests.filter((item) => item.messages[0].content.includes('Prompt executor'));
  assert.equal(executorRequests.length, 2);
  assert.match(executorRequests[1].messages[1].content, /UNSAFE_WORKSPACE_PATH/u);
  assert.deepEqual(validationResults, ['rejected', 'accepted', 'accepted']);
  assert.deepEqual(commitResults, ['accepted']);
  assert.equal(completed.state.history.find((entry) => entry.role === 'executor').result.result, 'accepted');
});

test('stops after Executor safety retries are exhausted without committing the rejected candidate', async () => {
  const requests = [];
  const stateSaves = [];
  let validations = 0;
  let commits = 0;
  const roleExecution = createRoleExecutionApplication({ resolveSystemPrompt: async ({ id }) => `Prompt ${id}`,
    sendCompletion: async (_config, request) => {
      requests.push(structuredClone(request));
      if (request.messages[0].content.includes('Prompt core')) return { choices: [{ message: { content: JSON.stringify({
        result: 'plan', role_text: '役割選択', workflow: { roles: [{ role: 'executor', display_name: '実行' }] },
      }) } }] };
      return { choices: [{ message: { content: JSON.stringify({ result: 'rejected', role_text: '拒否案',
        file_changes: [{ path: '../outside.txt' }], commands: [] }) } }] };
    } });
  const task = fixture();
  const executor = task.roles.find((candidate) => candidate.id === 'executor');
  executor.output_schema = { type: 'object', required: ['result', 'role_text', 'file_changes', 'commands'], properties: {
    result: { type: 'string' }, role_text: { type: 'string', minLength: 1 },
    file_changes: { type: 'array', items: { type: 'object' } },
    commands: { type: 'array', items: { type: 'object', properties: { command_id: { type: 'string' } } } },
  }, additionalProperties: false };
  const app = createWorkflowExecutionApplication({ executeRole: roleExecution, saveTask: async () => {},
    saveState: async (state) => stateSaves.push(structuredClone(state)),
    validateStageResult: async () => { validations += 1; throw Object.assign(new Error('Workspace path escapes the assigned root.'), {
      code: 'UNSAFE_WORKSPACE_PATH',
    }); },
    commitStageResult: async () => { commits += 1; return { files_changed: [], commands_run: [] }; },
    maxWorkflowRoles: 4, createRequestId: () => 'a'.repeat(32), now: () => new Date('2026-12-06T00:00:00Z'),
  });
  await assert.rejects(app({ sessionId: 'session-a', task, request: 'Create a file inside the workspace.',
    config: { json_retry_limit: 1 } }), { code: 'UNSAFE_WORKSPACE_PATH' });
  assert.equal(requests.filter((item) => item.messages[0].content.includes('Prompt executor')).length, 2);
  assert.equal(validations, 2);
  assert.equal(commits, 0);
  assert.equal(stateSaves.at(-1).history.at(-1).status, 'failed');
  assert.equal(stateSaves.at(-1).history.at(-1).result, null);
});

test('rejects duplicate execution for the same session', async () => {
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const { app } = setup(async () => { await barrier; throw new Error('stop'); });
  const first = app({ sessionId: 'session-a', task: fixture(), request: 'first' });
  await assert.rejects(app({ sessionId: 'session-a', task: fixture(), request: 'second' }), /already running/i);
  release();
  await assert.rejects(first, /stop/);
});

test('allows separate sessions to execute concurrently', async () => {
  let started = 0;
  let startedBoth;
  const bothStarted = new Promise((resolve) => { startedBoth = resolve; });
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const { app } = setup(async () => {
    started += 1;
    if (started === 2) startedBoth();
    await barrier;
    throw new Error('stop');
  });
  const first = app({ sessionId: 'session-a', task: fixture(), request: 'first' });
  const second = app({ sessionId: 'session-b', task: fixture(), request: 'second' });
  await bothStarted;
  release();
  await Promise.all([assert.rejects(first, /stop/), assert.rejects(second, /stop/)]);
});
