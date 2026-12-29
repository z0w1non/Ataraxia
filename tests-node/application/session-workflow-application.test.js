import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionWorkflowApplication } from '../../src/application/session-workflow-application.js';
import { createRoleExecutionApplication } from '../../src/application/role-execution-application.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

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
  const researcherSchema = structuredClone(baseSchema);
  researcherSchema.required.push('findings');
  researcherSchema.properties.findings = { type: 'array', items: { type: 'string' } };
  return {
    name: 'session-a', goal: '', request_media_paths: [], context: '', constraints: [], roles: [
      { id: 'core', purpose: 'Plan', input_schema: { type: 'object', properties: {} }, output_schema: coreSchema },
      { id: 'researcher', display_name: '調査', purpose: 'Research', input_schema: { type: 'object', properties: { goal: { type: 'string' } } }, output_schema: researcherSchema },
      { id: 'session_namer', purpose: 'Name the Session', input_schema: { type: 'object', properties: { first_prompt: { type: 'string' } } },
        output_schema: { type: 'object', required: ['result', 'role_text', 'title'], properties: {
          result: { type: 'string' }, role_text: { type: 'string' }, title: { type: 'string', minLength: 1, maxLength: 48 },
        } } },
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
    hashText: hashUtf8Sha256,
    createRequestId: () => 'b'.repeat(32),
    now: () => new Date('2026-12-06T00:00:00Z'),
    ...options,
  });
  return { run, saves, getData: () => structuredClone(data) };
}

test('目標予算は設定照合後に引き継ぎ通常入力から注入できない', async () => {
  const config = { workflow_budget: { max_model_calls: 3, max_generated_tokens: 100, max_elapsed_ms: 1000 } };
  const handoff = { config, initialBudgetUsage: { model_calls: 2, charged_generated_tokens: 20, missing_usage: 0, elapsed_ms: 5 } };
  const seen = [];
  const { run } = setup(async ({ modelBudget }) => {
    seen.push(modelBudget?.snapshot());
    throw new Error('synthetic stop');
  }, { monotonicNow: () => 0 });
  const input = { projectName: 'Research', sessionId: 'session-a', request: '合成依頼', config };
  await assert.rejects(run.withGoalBudgetWithExecutionLockHeld(input, handoff), /synthetic stop/u);
  assert.equal(seen[0].model_calls, 2);
  await assert.rejects(run.withGoalBudget(input, { ...handoff, config: { ...config, model_id: 'changed' } }),
    { code: 'GOAL_WORKFLOW_BUDGET_STALE' });
  await assert.rejects(run({ ...input, initialBudgetUsage: handoff.initialBudgetUsage }), /synthetic stop/u);
  assert.equal(seen[1].model_calls, 0);
});

test('実行失敗には保存済みの復旧記録だけを付ける', async () => {
  const { run } = setup(async ({ role }) => {
    if (role.id === 'core') return { result: 'plan', role_text: '計画',
      workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } };
    throw new Error('PRIVATE');
  });
  await assert.rejects(run({ projectName: 'Research', sessionId: 'session-a', request: '調査してください' }), (error) => {
    assert.deepEqual(error.recoveryEvidence, { operations: [], omitted: 0, verification: 'unconfirmed' });
    assert.equal(JSON.stringify(error.recoveryEvidence).includes('PRIVATE'), false);
    return true;
  });
});

test('セッション保存を通じて確認待ちを復元し回答を次のロールへ渡す', async () => {
  const calls = [];
  const { run, getData } = setup(async ({ role, input }) => {
    calls.push(role.id);
    assert.deepEqual(input.clarification_answers, [{ id: 'target', value: '合成対象' }]);
    if (role.id === 'core') return { result: 'plan', role_text: '計画',
      workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } };
    if (role.id === 'answer') return { result: 'done', role_text: '報告', response_text: '合成回答' };
    return { result: '調査', role_text: '調査', findings: [] };
  });
  const base = { projectName: 'Research', sessionId: 'session-a', request: '調査してください' };
  const paused = await run({ ...base, clarification: {
    request_id: 'question-1', questions: [{ id: 'target', question: '対象は何ですか' }],
  } });
  assert.equal(paused.pause_reason, 'waiting');
  assert.equal(getData().state.clarification.status, 'waiting');
  assert.deepEqual(calls, []);
  const completed = await run({ ...base, resume: true, clarificationResponse: {
    request_id: 'question-1', answers: [{ id: 'target', value: '合成対象' }],
  } });
  assert.equal(completed.complete, true);
  assert.equal(getData().state.clarification.status, 'answered');
  assert.deepEqual(calls, ['core', 'researcher', 'answer']);
});

test('セッション実行はロールの進捗通知を実行基盤へ渡す', async () => {
  const { run } = setup(async ({ role }) => role.id === 'answer'
    ? { result: '回答', role_text: '報告', response_text: 'こんにちは' }
    : { result: '調査', role_text: '調査' });
  const events = [];
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'こんにちは',
    config: { core_workflow_enabled: false }, onWorkflowProgress: (event) => events.push(event) });
  assert.deepEqual(events.map(({ role, status }) => [role, status]), [['answer', 'running'], ['answer', 'complete']]);
});

test('Core無効時は未命名セッションでも回答ロールだけを実行する', async () => {
  const calls = [];
  const { run } = setup(async ({ role }) => {
    calls.push(role.id);
    return { result: '回答', role_text: '回答', response_text: '直接回答' };
  }, { getSessionNamingState: async () => ({ title_generated: false }),
    setGeneratedSessionTitle: async () => { throw new Error('命名してはいけない'); } });
  const result = await run({ projectName: 'Research', sessionId: 'session-a', request: '何か話して',
    config: { core_workflow_enabled: false } });
  assert.equal(result.response_text, '直接回答');
  assert.deepEqual(calls, ['answer']);
});

test('関連する許可済み設定の参照だけを各ロールへ読み取り専用で渡す', async () => {
  const observed = [];
  const settingReference = { path: 'gui.font_scale', label: '会話文字サイズ', purpose: '会話の文字を拡大・縮小します。',
    constraints: { minimum: 80, maximum: 140, step: 10 }, dependsOn: [], scope: ['global'], appliesAt: 'immediate',
    editable: true, current: 100, default: 100 };
  const { run } = setup(async ({ role, config }) => {
    observed.push(config.configuration_setting_references);
    return { result: '回答', role_text: '回答', response_text: '回答しました。' };
  }, { configurationSettingReferenceApplication: { search: async (query) => {
    assert.equal(query, '会話の文字を少し大きくしたい');
    return [settingReference];
  } } });
  await run({ projectName: 'Research', sessionId: 'session-a', request: '会話の文字を少し大きくしたい',
    config: { core_workflow_enabled: false } });
  assert.equal(observed.length, 1);
  assert.deepEqual(observed[0], [settingReference]);
  assert.equal(JSON.stringify(observed).includes('secret'), false);
});

test('loads and persists task/state through the Session store across a full Core-to-Reporter run', async () => {
  const observed = [];
  const { run, saves, getData } = setup(async ({ role, onPromptInspectionEvent }) => {
    observed.push(onPromptInspectionEvent);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    if (role.id === 'answer') return { result: 'summary', role_text: '回答', response_text: '最終回答' };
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

test('loads persisted conversation context and passes the selected history to each workflow role', async () => {
  const seen = [];
  const history = [
    { kind: 'user_query', body: 'Prior request', timestamp: '2026-01-01T00:00:00Z' },
    { kind: 'assistant_report', body: 'Prior answer', timestamp: '2026-01-01T00:00:01Z' },
    { kind: 'user_query', body: 'Current request', timestamp: '2026-01-01T00:00:02Z' },
  ];
  const { run } = setup(async ({ role, conversationMessages }) => {
    seen.push({ role: role.id, conversationMessages });
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    if (role.id === 'answer') return { result: 'summary', role_text: '回答', response_text: '最終回答' };
    return { result: 'research', role_text: '調査結果' };
  }, { getConversation: async () => ({ entries: history }) });
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'Current request' });
  assert.deepEqual(seen.map(({ conversationMessages: messages }) => messages), Array(3).fill([
    { role: 'user', content: 'Prior request' }, { role: 'assistant', content: 'Prior answer' },
  ]));
});

test('passes selected media attachment paths from the Session workflow to role media preparation', async () => {
  const preparedPaths = [];
  const observedMedia = [];
  const { run } = setup(async ({ role, workspaceMedia = [] }) => {
    observedMedia.push({ role: role.id, paths: workspaceMedia.map(({ path }) => path) });
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    if (role.id === 'answer') return { result: 'summary', role_text: '回答', response_text: '最終回答' };
    return { result: 'research', role_text: '調査結果' };
  }, { prepareRoleMedia: async ({ paths }) => {
    preparedPaths.push(...paths);
    return paths.map((path) => ({ path, mime_type: 'image/png', sha256: 'a'.repeat(64), byte_length: 12,
      data_base64: 'iVBORw0KGgoAAAAA' }));
  } });
  await run({ projectName: 'Research', sessionId: 'session-a', request: '画像を確認してください',
    mediaAttachments: ['media-smoke.png'] });
  assert.deepEqual(preparedPaths, ['media-smoke.png']);
  assert.ok(observedMedia.some(({ role, paths }) => role === 'researcher' && paths.includes('media-smoke.png')));
});

test('uses the injected cross-process session lock across independent Application instances', async () => {
  let releaseCore;
  let signalCoreStarted;
  const coreGate = new Promise((resolve) => { releaseCore = resolve; });
  const coreStarted = new Promise((resolve) => { signalCoreStarted = resolve; });
  const lockedSessions = new Set();
  const lockCalls = [];
  const acquireSessionExecutionLock = async ({ projectName, sessionId }) => {
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    lockCalls.push(['acquire', key]);
    if (lockedSessions.has(key)) {
      throw Object.assign(new Error('Session workflow is already active in another process.'), {
        code: 'WORKFLOW_ALREADY_RUNNING',
      });
    }
    lockedSessions.add(key);
    return async () => { lockCalls.push(['release', key]); lockedSessions.delete(key); };
  };
  const executeRole = async ({ role }) => {
    if (role.id === 'core') {
      signalCoreStarted();
      await coreGate;
      return { result: 'plan', role_text: '計画', workflow: { roles: [
        { role: 'researcher', display_name: '調査' },
      ] } };
    }
    if (role.id === 'answer') return { result: 'summary', role_text: '報告', response_text: '完了' };
    return { result: 'research', role_text: '調査結果' };
  };
  const first = setup(executeRole, { acquireSessionExecutionLock, activeSessionRegistry: new Set() }).run;
  const second = setup(executeRole, { acquireSessionExecutionLock, activeSessionRegistry: new Set() }).run;

  const firstRun = first({ projectName: 'Research', sessionId: 'session-a', request: '質問' });
  await coreStarted;
  const secondRun = second({ projectName: 'Research', sessionId: 'session-a', request: '重複依頼' });
  releaseCore();
  const result = await firstRun;
  assert.equal(result.response_text, '完了');
  await assert.rejects(secondRun, {
    code: 'WORKFLOW_ALREADY_RUNNING',
  });
  assert.deepEqual(lockCalls.map(([action]) => action), ['acquire', 'acquire', 'release']);
  assert.equal(lockedSessions.size, 0);
});

test('names a pending Session from its first request before building prompt macros and only once', async () => {
  const calls = [];
  let sessionTitle = 'New session';
  let titleGenerated = false;
  const { run } = setup(async ({ role, input, config }) => {
    calls.push({ role: role.id, input: structuredClone(input), macroSession: config.prompt_macro_context?.session });
    if (role.id === 'session_namer') return { result: 'named', role_text: '命名', title: '調査対象を確認' };
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    if (role.id === 'answer') return { result: 'summary', role_text: '回答', response_text: '完了' };
    return { result: 'research', role_text: '調査結果' };
  }, {
    getSessionNamingState: async () => ({ title_generated: titleGenerated }),
    setGeneratedSessionTitle: async (_project, _session, title) => {
      if (titleGenerated) return false;
      sessionTitle = title;
      titleGenerated = true;
      return true;
    },
    getSessionTitle: async () => sessionTitle,
  });
  const initial = await run({ projectName: 'Research', sessionId: 'session-a', request: 'この依頼の短い題名を作ってください' });
  assert.equal(initial.response_text, '完了');
  assert.deepEqual(calls.map((call) => call.role), ['session_namer', 'core', 'researcher', 'answer']);
  assert.equal(calls[0].input.first_prompt, 'この依頼の短い題名を作ってください');
  assert.equal(calls[1].macroSession, '調査対象を確認');
  calls.length = 0;
  await run({ projectName: 'Research', sessionId: 'session-a', request: '次の依頼' });
  assert.deepEqual(calls.map((call) => call.role), ['core', 'researcher', 'answer']);
});

test('題名生成と再試行を依頼予算に含め、上限後のCore要求を拒否する', async () => {
  const requests = [];
  let savedTitle = false;
  const { run } = setup(async ({ role, modelBudget }) => {
    const request = modelBudget.prepare({ max_tokens: 4 });
    requests.push(role.id);
    modelBudget.finish(request, { usage: { completion_tokens: 2 } });
    if (role.id === 'session_namer') return { result: 'named', role_text: '命名', title: '合成題名' };
    throw new Error('Core must not reach the model');
  }, { getSessionNamingState: async () => ({ title_generated: false }),
    setGeneratedSessionTitle: async () => { savedTitle = true; return true; } });
  await assert.rejects(run({ projectName: 'Research', sessionId: 'session-a', request: '調査',
    config: { workflow_budget: { max_model_calls: 1, max_generated_tokens: 10 } } }),
  { code: 'WORKFLOW_BUDGET_EXHAUSTED' });
  assert.equal(savedTitle, true);
  assert.deepEqual(requests, ['session_namer']);
});

test('任意の題名生成が表示言語の検証に失敗しても依頼の処理を続ける', async () => {
  const calls = [];
  const stop = new Error('synthetic core stop');
  const { run } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'session_namer') throw Object.assign(new TypeError('synthetic language mismatch'),
      { code: 'ROLE_OUTPUT_LANGUAGE_MISMATCH' });
    throw stop;
  }, { getSessionNamingState: async () => ({ title_generated: false }),
    setGeneratedSessionTitle: async () => { throw new Error('Invalid title must not be saved'); } });
  await assert.rejects(run({ projectName: 'Research', sessionId: 'session-a', request: '合成依頼' }), error => error === stop);
  assert.deepEqual(calls.slice(0, 2), ['session_namer', 'core']);
});

test('実ロール実行器の題名再試行も後続段階の予算を消費する', async () => {
  let requests = 0;
  const executeRole = createRoleExecutionApplication({ resolveSystemPrompt: async () => '合成指示',
    sendCompletion: async () => {
      requests++;
      return { usage: { completion_tokens: 2 }, choices: [{ message: { content: requests === 1 ? 'invalid json'
        : JSON.stringify({ result: 'named', role_text: '命名', title: '合成題名' }) } }] };
    } });
  const { run } = setup(executeRole, { getSessionNamingState: async () => ({ title_generated: false }),
    setGeneratedSessionTitle: async () => true });
  await assert.rejects(run({ projectName: 'Research', sessionId: 'session-a', request: '調査', config: {
    api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions', model_id: 'synthetic',
    json_retry_limit: 1, workflow_budget: { max_model_calls: 2, max_generated_tokens: 100 },
  } }), { code: 'WORKFLOW_BUDGET_EXHAUSTED' });
  assert.equal(requests, 2);
});

test('題名の使用量を保存して段階再開後も依頼全体の予算を維持する', async () => {
  const calls = [];
  const { run, getData } = setup(async ({ role, modelBudget }) => {
    const request = modelBudget.prepare({ max_tokens: 4 });
    calls.push(role.id);
    modelBudget.finish(request, { usage: { completion_tokens: 2 } });
    if (role.id === 'session_namer') return { result: 'named', role_text: '命名', title: '合成題名' };
    if (role.id === 'core') return { result: 'plan', role_text: '計画',
      workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } };
    return { result: 'done', role_text: '完了', response_text: '合成回答' };
  }, { getSessionNamingState: async () => ({ title_generated: false }), setGeneratedSessionTitle: async () => true });
  const input = { projectName: 'Research', sessionId: 'session-a', request: '調査',
    config: { workflow_budget: { max_model_calls: 4, max_generated_tokens: 10 } } };
  const paused = await run({ ...input, maxSteps: 1 });
  assert.equal(paused.state.workflow_budget_usage.model_calls, 2);
  assert.equal(getData().state.workflow_budget_usage.charged_generated_tokens, 4);
  const completed = await run({ ...input, resume: true });
  assert.equal(completed.state.workflow_budget_usage.model_calls, 4);
  assert.equal(completed.state.workflow_budget_usage.charged_generated_tokens, 8);
  assert.deepEqual(calls, ['session_namer', 'core', 'researcher', 'answer']);
});

test('persists a bounded Session step and resumes without rerunning completed roles', async () => {
  const calls = [];
  const { run, getData } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'answer'
      ? { result: 'summary', role_text: '報告', response_text: '完了' }
      : { result: 'research', role_text: '調査結果' };
  });
  const first = await run({ projectName: 'Research', sessionId: 'session-a', request: '質問', maxSteps: 1 });
  assert.equal(first.complete, false);
  assert.equal(getData().state.phase, 'Q1_Role01');
  const resumed = await run({ projectName: 'Research', sessionId: 'session-a', request: '質問', resume: true, maxSteps: 2 });
  assert.equal(resumed.complete, true);
  assert.equal(resumed.response_text, '完了');
  assert.deepEqual(calls, ['core', 'researcher', 'answer']);
});

test('forwards Reporter continuation to execution while preserving the persisted goal and prior results', async () => {
  const calls = [];
  const { run, getData } = setup(async ({ role }) => {
    calls.push(role.id);
    if (role.id === 'core') return { result: 'plan', role_text: '選択', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'answer'
      ? { result: 'continued summary', role_text: '報告を継続', response_text: '続きの回答' }
      : { result: 'research', role_text: '調査結果' };
  });
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'original request' });
  calls.length = 0;
  const priorResults = structuredClone(getData().state.results);
  const continuation = await run({ projectName: 'Research', sessionId: 'session-a', request: '補足してください。', continueReporter: true });
  assert.equal(continuation.response_text, '続きの回答');
  assert.deepEqual(calls, ['answer']);
  assert.equal(getData().task.goal, 'original request');
  assert.equal(getData().state.results.Q1_Role01.result, priorResults.Q1_Role01.result);
  assert.equal(getData().state.results.Q1_Report.response_text, '続きの回答');
});

test('Reporter continuation reaches Completion once after selected history and excludes hidden conversation turns', async () => {
  const sent = [];
  let reporterCalls = 0;
  const executeRole = createRoleExecutionApplication({
    resolveSystemPrompt: async (definition) => `Prompt for ${definition.id}`,
    sendCompletion: async (_config, completion) => {
      sent.push(structuredClone(completion));
      const roleId = completion.response_format.json_schema.name.replace(/_response$/u, '');
      let value;
      if (roleId === 'answer_quality_requirements') {
        value = { result: '確認', requirements: ['42に関する依頼に回答する'] };
      } else if (roleId === 'answer_quality_review') {
        const ids = Object.keys(completion.response_format.json_schema.schema.properties.checks.properties);
        value = { result: '確認',
          checks: Object.fromEntries(ids.map(id => [id, { status: 'pass', segment_ids: ['S1'], feedback: '42を確認' }])) };
      } else if (roleId === 'core') value = { result: 'plan', role_text: 'planned',
        workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } };
      else if (['answer', 'reporter'].includes(roleId)) {
        reporterCalls += 1;
        value = reporterCalls === 1
          ? { result: 'first', role_text: '回答', response_text: '先の回答は 42 です。' }
          : { result: 'continued', role_text: '継続', response_text: '続きの回答は 42 です。' };
      } else value = { result: 'research', role_text: 'researched', findings: ['The requested value is 42.'] };
      return { choices: [{ message: { content: JSON.stringify(value.workflow ? { clarification_questions: [], interpretation: { modes: ['work'], generation_style: 'balanced', answer_review: 'direct', criteria: [] }, ...value } : value) } }] };
    },
  });
  const priorAnswer = '先の回答は 42 です。';
  const conversation = { entries: [
    { kind: 'user_query', body: 'Hidden query sentinel', included_in_context: false,
      timestamp: '2026-01-01T00:00:00Z', response_candidates: [{ response_text: 'Hidden answer sentinel' }] },
    { kind: 'assistant_report', body: 'Hidden answer sentinel', included_in_context: false, timestamp: '2026-01-01T00:00:00Z' },
    { kind: 'user_query', body: 'Included earlier question', included_in_context: true,
      timestamp: '2026-01-01T00:00:01Z', response_candidates: [{ response_text: 'Earlier answer' }] },
    { kind: 'assistant_report', body: 'Earlier answer', included_in_context: true, timestamp: '2026-01-01T00:00:02Z' },
    { kind: 'user_query', body: 'Original request', timestamp: '2026-01-01T00:00:03Z', response_candidates: [] },
  ] };
  const { run } = setup(executeRole, { getConversation: async () => structuredClone(conversation) });
  const config = { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
    model_id: 'synthetic', user_output_language: 'Japanese', json_retry_limit: 0 };
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'Original request', config });
  const coreRequest = sent.find(request => request.response_format.json_schema.name === 'core_response');
  assert.ok(coreRequest.response_format.json_schema.schema.properties.interpretation.required.includes('criteria'));
  Object.assign(conversation.entries.at(-1), { entry_id: 'original', turn_status: 'completed' });
  conversation.entries.push({ kind: 'assistant_report', parent_entry_id: 'original', body: priorAnswer, timestamp: '2026-01-01T00:00:04Z' });
  conversation.entries.push({ kind: 'user_query', body: 'Continue the last answer', turn_status: 'running', timestamp: '2026-01-01T00:00:05Z', response_candidates: [] });
  const continuation = await run({ projectName: 'Research', sessionId: 'session-a', request: 'Continue the last answer',
    continueReporter: true, config });

  assert.equal(continuation.response_text, '続きの回答は 42 です。');
  const messages = sent.findLast(request => request.response_format.json_schema.name === 'answer_response').messages;
  assert.equal(messages.at(-1).role, 'user');
  assert.equal(messages.at(-1).content, 'Continue the last answer');
  assert.equal(messages.filter((message) => message.content === priorAnswer).length, 1);
  assert.ok(messages.some((message) => message.content === 'Included earlier question'));
  assert.doesNotMatch(JSON.stringify(messages), /Hidden (query|answer) sentinel/u);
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
    return role.id === 'answer' ? { result: 'summary', role_text: '回答', response_text: '完了' }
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
        : roleId === 'answer' ? { result: 'summary', role_text: '回答', response_text: '完了' }
          : { result: 'research', role_text: 'researched', findings: ['The change was reviewed.'] };
      return { choices: [{ message: { content: JSON.stringify(value.workflow ? { clarification_questions: [], interpretation: { modes: ['work'], generation_style: 'balanced', answer_review: 'direct' }, ...value } : value) } }] };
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
    if (role.id === 'answer') return { result: 'summary', role_text: '回答', response_text: '最終回答' };
    return { result: 'research', role_text: '調査結果' };
  }, { getPromptComponents: async (projectName, sessionId) => {
    assert.deepEqual([projectName, sessionId], ['Research', 'session-a']);
    return [component];
  } });
  await run({ projectName: 'Research', sessionId: 'session-a', request: '質問' });
  assert.deepEqual(observed.map(({ role, components }) => [role, components]), [
    ['core', [component]], ['researcher', [component]], ['answer', [component]],
  ]);
});

test('adds a resolved session agent profile to each workflow execution configuration', async () => {
  const observed = [];
  const { run } = setup(async ({ role, config }) => {
    observed.push([role.id, config.agent_profile_prompt]);
    if (role.id === 'core') return { result: 'ok', role_text: 'planned', workflow: { roles: [
      { role: 'researcher', display_name: '調査' },
    ] } };
    return role.id === 'answer' ? { result: 'ok', role_text: 'done', response_text: 'done' } : { result: 'ok', role_text: 'research' };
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
    return role.id === 'answer' ? { result: 'ok', role_text: 'done', response_text: 'done' } : { result: 'ok', role_text: 'research' };
  }, { getModelParameterPresetSelection: async () => snapshot,
    validateModelParameters: (value) => structuredClone(value) });
  await run({ projectName: 'Research', sessionId: 'session-a', request: 'test', config: sharedConfig });
  assert.deepEqual(observed, [['core', snapshot.request_parameters], ['researcher', snapshot.request_parameters],
    ['answer', snapshot.request_parameters]]);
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

test('publishes workflow activity into an injected shared registry for snapshot mutation guards', async () => {
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const activeSessionRegistry = new Set();
  const { run } = setup(async () => { await barrier; throw new Error('finished'); }, { activeSessionRegistry });
  const pending = run({ projectName: 'Research', sessionId: 'session-a', request: 'active' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(activeSessionRegistry.has('research\0session-a'), true);
  release();
  await assert.rejects(pending, /finished/u);
  assert.equal(activeSessionRegistry.has('research\0session-a'), false);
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
