import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationWorkflowApplication as createWorkflowApplication } from '../../src/application/conversation-workflow-application.js';

const createConversationWorkflowApplication = (options = {}) => createWorkflowApplication({ now: () => 0,
  takeGoalBudget: async () => ({ config: { workflow_budget: { max_model_calls: 10 } },
    initialBudgetUsage: { model_calls: 1, charged_generated_tokens: 20, missing_usage: 0, elapsed_ms: 1 } }), ...options });
const runGoal = (workflow, input) => workflow.runGoalRequest(input);

test('目標依頼は内部入口で再確認し停止後に実行しない', async () => {
  const events = [];
  const controller = new AbortController();
  const requestId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const workflow = createConversationWorkflowApplication({
    conversationApplication: {
      addRequest() { throw Error('unexpected'); }, updateRequestStatus() { events.push('status'); }, addAssistantReport() {},
      async submitGoalRequest(_p, _s, body, identity, beforeCommit) {
        events.push('save');
        await beforeCommit({ requestId, requestIndex: 0 });
        controller.abort();
        return { entries: [{ entry_id: identity.requestId, kind: 'user_query', body }] };
      },
    },
    acquireSessionExecutionLock: async () => () => {},
    authorizeGoalDispatch: async ({ phase }) => { events.push(phase); return true; },
    executeWorkflow: async () => { events.push('execute'); return {}; },
  });
  const input = { projectName: 'P', sessionId: 'S', request: 'goal', requestId, goalRevision: 2, controlRevision: 3,
    expectedHead: 'a'.repeat(64), signal: controller.signal };
  await assert.rejects(runGoal(workflow, input), { name: 'AbortError' });
  assert.deepEqual(events, ['before-save', 'save', 'before-save', 'status']);
  assert.equal(events.includes('execute'), false);
});

test('目標依頼の認可失敗と通常入口の出所偽装では保存・実行しない', async () => {
  let writes = 0, executions = 0;
  const workflow = createConversationWorkflowApplication({
    conversationApplication: { addRequest() { writes++; }, submitGoalRequest() { writes++; },
      updateRequestStatus() {}, addAssistantReport() {} },
    acquireSessionExecutionLock: async () => () => {},
    authorizeGoalDispatch: async () => { throw Object.assign(Error('stopped'), { code: 'GOAL_STOPPED' }); },
    executeWorkflow: async () => { executions++; },
  });
  const input = { projectName: 'P', sessionId: 'S', request: 'goal', requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    goalRevision: 2, controlRevision: 3, expectedHead: 'a'.repeat(64), signal: new AbortController().signal };
  await assert.rejects(runGoal(workflow, input), { code: 'GOAL_STOPPED' });
  assert.equal(writes, 0);
  assert.equal(executions, 0);
});

test('保存後の停止または版変更は実行直前に拒否し依頼を失敗として確定する', async () => {
  const events = [];
  const requestId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const workflow = createConversationWorkflowApplication({
    conversationApplication: {
      addRequest() {}, addAssistantReport() {},
      async submitGoalRequest(_p, _s, _body, identity, beforeCommit) {
        await beforeCommit({ requestId, requestIndex: 0 });
        events.push('saved');
        return { entries: [{ entry_id: identity.requestId }] };
      },
      async updateRequestStatus(_p, _s, _id, status) { events.push(status); },
    },
    acquireSessionExecutionLock: async () => () => {},
    authorizeGoalDispatch: async ({ phase }) => {
      events.push(phase);
      if (phase === 'before-execute') throw Object.assign(Error('stale'), { code: 'GOAL_STALE' });
      return true;
    },
    executeWorkflow: async () => { events.push('executed'); },
  });
  await assert.rejects(runGoal(workflow, { projectName: 'P', sessionId: 'S', request: 'goal', requestId,
    goalRevision: 2, controlRevision: 3, expectedHead: 'a'.repeat(64), signal: new AbortController().signal }),
  { code: 'GOAL_STALE' });
  assert.deepEqual(events, ['before-save', 'before-save', 'saved', 'before-execute', 'failed']);
});

test('自動依頼は通常の再生成・再試行・再開で再実行しない', async () => {
  let writes = 0, executions = 0;
  const entry = { kind: 'user_query', entry_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', body: 'goal',
    turn_status: 'completed', metadata: { request_origin: 'goal', goal_revision: 2 } };
  const workflow = createConversationWorkflowApplication({
    conversationApplication: {
      addRequest() { writes++; }, updateRequestStatus() { writes++; }, addAssistantReport() { writes++; },
      getConversation: async () => ({ entries: [entry] }),
    },
    executeWorkflow: async () => { executions++; },
    restoreRegeneratedExecution: async () => {}, hasRegeneratedCandidateSnapshot: async () => false,
  });
  const input = { projectName: 'P', sessionId: 'S', request: 'goal' };
  await assert.rejects(workflow({ ...input, regenerate: { entryIndex: 0, requestId: entry.entry_id, expectedBody: 'goal' } }),
    { code: 'GOAL_REQUEST_REPLAY_FORBIDDEN' });
  entry.turn_status = 'failed';
  await assert.rejects(workflow({ ...input, retryRequest: { entryIndex: 0, requestId: entry.entry_id, expectedBody: 'goal' } }),
    { code: 'GOAL_REQUEST_REPLAY_FORBIDDEN' });
  await assert.rejects(workflow({ ...input, resume: true }), { code: 'GOAL_REQUEST_REPLAY_FORBIDDEN' });
  assert.equal(writes, 0);
  assert.equal(executions, 0);
});

test('実行中の目標依頼と追加依頼は同一セッションで重複実行しない', async () => {
  let release, entered;
  const started = new Promise((resolve) => { entered = resolve; });
  const waiting = new Promise((resolve) => { release = resolve; });
  const requestId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const workflow = createConversationWorkflowApplication({
    conversationApplication: {
      addRequest() { throw Error('unexpected'); }, updateRequestStatus() {}, addAssistantReport() { return {}; },
      async submitGoalRequest(_p, _s, _body, _identity, beforeCommit) {
        await beforeCommit({ requestId, requestIndex: 0 });
        return { entries: [{ entry_id: requestId }] };
      },
    },
    acquireSessionExecutionLock: async () => () => {},
    authorizeGoalDispatch: async () => true,
    executeWorkflow: async () => { entered(); await waiting; return { response_text: 'done' }; },
  });
  const input = { projectName: 'P', sessionId: 'S', request: 'goal', requestId, goalRevision: 2, controlRevision: 3,
    expectedHead: 'a'.repeat(64), signal: new AbortController().signal };
  const running = runGoal(workflow, input);
  await started;
  await assert.rejects(runGoal(workflow, input), { code: 'WORKFLOW_ALREADY_RUNNING' });
  await assert.rejects(workflow({ projectName: 'P', sessionId: 'S', request: '追加指示' }), { code: 'WORKFLOW_ALREADY_RUNNING' });
  release();
  await running;
});

test('通常のユーザー依頼は目標を取消して終了を待ち、自動依頼は取消フックを呼ばない', async () => {
  const controller = new AbortController();
  const events = [];
  let entered;
  const started = new Promise((resolve) => { entered = resolve; });
  const requestId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const workflow = createConversationWorkflowApplication({
    conversationApplication: {
      async addRequest() { events.push('manual-save'); return { entries: [{ entry_id: 'manual' }] }; },
      async submitGoalRequest(_p, _s, _body, _identity, beforeCommit) {
        await beforeCommit({ requestId, requestIndex: 0 });
        return { entries: [{ entry_id: requestId }] };
      },
      async updateRequestStatus() { events.push('goal-stopped'); },
      async addAssistantReport() { return { entries: [] }; },
    },
    acquireSessionExecutionLock: async () => () => {},
    authorizeGoalDispatch: async () => true,
    onUserRequest: async ({ kind }) => { events.push(kind); controller.abort(); },
    executeWorkflow: async ({ request, signal }) => {
      if (request === 'goal') {
        events.push('goal-execute');
        entered();
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      }
      events.push('manual-execute');
      return { response_text: 'done' };
    },
  });
  const running = runGoal(workflow, { projectName: 'P', sessionId: 'S', request: 'goal', requestId,
    goalRevision: 2, controlRevision: 3, expectedHead: 'a'.repeat(64), signal: controller.signal });
  const stopped = assert.rejects(running, { name: 'AbortError' });
  await started;
  await workflow({ projectName: 'P', sessionId: 'S', request: 'manual' });
  await stopped;
  assert.deepEqual(events, ['goal-execute', 'request', 'goal-stopped', 'manual-save', 'manual-execute']);
});

test('ユーザー依頼の待機取消は目標終了を待ち続けない', async () => {
  const goalController = new AbortController(), userController = new AbortController();
  let entered, release;
  const started = new Promise((resolve) => { entered = resolve; });
  const waiting = new Promise((resolve) => { release = resolve; });
  const workflow = createConversationWorkflowApplication({
    conversationApplication: {
      addRequest() { throw Error('unexpected'); }, updateRequestStatus() {}, addAssistantReport() { return {}; },
      async submitGoalRequest(_p, _s, _body, identity, beforeCommit) {
        await beforeCommit({ requestId: identity.requestId, requestIndex: 0 });
        return { entries: [{ entry_id: identity.requestId }] };
      },
    },
    acquireSessionExecutionLock: async () => () => {},
    authorizeGoalDispatch: async () => true,
    onUserRequest: async () => { userController.abort(); },
    executeWorkflow: async () => { entered(); await waiting; return { response_text: 'done' }; },
  });
  const running = runGoal(workflow, { projectName: 'P', sessionId: 'S', request: 'goal',
    requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', goalRevision: 2, controlRevision: 3,
    expectedHead: 'a'.repeat(64), signal: goalController.signal });
  await started;
  await assert.rejects(workflow({ projectName: 'P', sessionId: 'S', request: 'manual', signal: userController.signal }),
    { name: 'AbortError' });
  release();
  await running;
});

test('自動依頼の設定・構造化状態提案を適用せず回答にも公開しない', async () => {
  let applied = 0, report;
  const workflow = createConversationWorkflowApplication({
    conversationApplication: {
      addRequest() {}, updateRequestStatus() {},
      async submitGoalRequest(_p, _s, _body, identity, beforeCommit) {
        await beforeCommit({ requestId: identity.requestId, requestIndex: 0 });
        return { entries: [{ entry_id: identity.requestId }] };
      },
      async addAssistantReport(_p, _s, _id, _text, result) { report = result; return { entries: [] }; },
    },
    acquireSessionExecutionLock: async () => () => {},
    authorizeGoalDispatch: async () => true,
    applyStructuredState: async () => { applied++; },
    executeWorkflow: async (_input, lockHeld, handoff) => {
      assert.equal(lockHeld, true);
      assert.equal(handoff.initialBudgetUsage.model_calls, 1);
      return { response_text: 'done', structured_state_proposal: { update: true },
        configuration_change_proposal: { permission: 'change' } };
    },
  });
  const result = await runGoal(workflow, { projectName: 'P', sessionId: 'S', request: 'goal',
    requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', goalRevision: 2, controlRevision: 3,
    expectedHead: 'a'.repeat(64), signal: new AbortController().signal });
  assert.equal(applied, 0);
  assert.equal(report.configuration_change_proposal, undefined);
  assert.equal(result.configuration_change_proposal, undefined);
  assert.equal(result.structured_state_proposal, undefined);
});

function setup(runWorkflow, lifecycle = {}) {
  const calls = [];
  const forwardedSelections = [];
  const conversationApplication = {
    async getConversation() { calls.push(['get-conversation']); return { entries: [] }; },
    async addRequest(projectName, sessionId, body, options) {
      calls.push(['request', projectName, sessionId, body, options]);
      return { entries: [{ entry_id: 'request-1', kind: 'user_query', body, turn_status: 'running' }] };
    },
    async addAssistantReport(projectName, sessionId, requestId, responseText, result, generationMetadata) {
      calls.push(['report', projectName, sessionId, requestId, responseText, result, generationMetadata]);
      return { entries: [{ entry_id: 'request-1', kind: 'user_query', turn_status: 'completed',
        response_candidates: [{ id: 'candidate-1', response_text: responseText, generation_metadata: generationMetadata }], active_candidate_id: 'candidate-1' },
        { entry_id: 'report-1', kind: 'assistant_report', body: responseText }] };
    },
    async setCandidateSnapshot(...args) {
      calls.push(['candidate-snapshot', ...args]);
      return { entries: [{ entry_id: 'request-1', active_candidate_id: args[3], snapshot: args[4] }] };
    },
    async updateRequestStatus(projectName, sessionId, requestId, status) {
      calls.push(['status', projectName, sessionId, requestId, status]);
    },
  };
  const executeWorkflow = async (input) => {
    calls.push(['workflow', input.projectName, input.sessionId, input.request, input.onPromptInspectionEvent, input.mediaAttachments]);
    forwardedSelections.push(input.referenceAttachments);
    return runWorkflow(input);
  };
  return {
    calls,
    forwardedSelections,
    execute: createConversationWorkflowApplication({ conversationApplication, executeWorkflow, ...lifecycle }),
  };
}

test('新規の背景依頼は生成設定の結果を回答とともに保存する', async () => {
  const events = [];
  const { execute, calls } = setup(async () => ({ response_text: '処理します', task: {}, state: {} }), {
    prepareVisualAssets: async ({ request }) => ({ items: request === 'こんにちは' ? [] : [{}], onlyVisual: false }),
    applyVisualAssets: async input => {
      events.push(input);
      return [{ kind: 'background', name: '港', status: 'applied' }];
    }
  });
  const result = await execute({ projectName: 'P', sessionId: 'session-a', request: '背景を生成して設定して' });
  assert.equal(events.length, 1);
  assert.equal(events[0].session, 'session-a');
  assert.match(result.response_text, /港（背景に設定済み）/u);
  assert.equal(calls.at(-1)[4], result.response_text);
  await execute({ projectName: 'P', sessionId: 'session-a', request: 'こんにちは' });
  assert.equal(events.length, 1);
});

test('画像設定だけの依頼は通常の文章工程を待たず一度だけ実行する', async () => {
  let preparations = 0, executions = 0;
  const { execute, calls } = setup(async () => { throw Error('text workflow must not run'); }, {
    prepareVisualAssets: async () => { preparations++; return { onlyVisual: true, items: [{}] }; },
    applyVisualAssets: async ({ plan }) => {
      executions++; assert.equal(plan.onlyVisual, true);
      return [{ kind: 'character', name: 'アオ', status: 'selected' }];
    }
  });
  const result = await execute({ projectName: 'P', sessionId: 'session-a', request: 'アオの立ち絵を生成して設定して' });
  assert.equal(preparations, 1); assert.equal(executions, 1);
  assert.deepEqual(calls.map(call => call[0]), ['request', 'report']);
  assert.match(result.response_text, /立ち絵を保存してセッションに選択済み/u);
});

test('基準を確認した画像依頼の再試行も画像生成経路を使う', async () => {
  const request = 'デフォルト設定で画像を生成して';
  const events = [];
  const workflow = createConversationWorkflowApplication({ now: () => 0,
    conversationApplication: {
      addRequest: async () => { throw Error('duplicate request'); },
      getConversation: async () => ({ entries: [{ kind: 'user_query', entry_id: 'r', body: request, turn_status: 'failed' }] }),
      updateRequestStatus: async (_p, _s, _r, status) => events.push(status),
      addAssistantReport: async () => ({ entries: [] }),
    },
    hasBaseSnapshot: async () => true, isAtBaseSnapshot: async () => true,
    executeWorkflow: async () => { throw Error('unexpected text workflow'); },
    prepareVisualAssets: async input => { assert.equal(input.request, request); return { onlyVisual: true, items: [{}] }; },
    applyVisualAssets: async input => { assert.equal(input.request, request); events.push('image');
      return [{ kind: 'image', name: '画像', status: 'generated' }]; },
  });
  const result = await workflow({ projectName: 'P', sessionId: 'session-a', request,
    retryRequest: { entryIndex: 0, requestId: 'r', expectedBody: request } });
  assert.deepEqual(events, ['running', 'image']);
  assert.match(result.response_text, /画像を生成済み/u);
});

test('素材判定に失敗した依頼は文章工程や生成を開始しない', async () => {
  let generated = false;
  const { execute, calls } = setup(async () => { throw Error('unexpected workflow'); }, {
    prepareVisualAssets: async () => { throw Object.assign(Error('incomplete'), { code: 'VISUAL_RESPONSE_INCOMPLETE' }); },
    applyVisualAssets: async () => { generated = true; }
  });
  const result = await execute({ projectName: 'P', sessionId: 'session-a', request: '画像を生成' });
  assert.equal(generated, false);
  assert.deepEqual(calls.map(call => call[0]), ['request', 'report']);
  assert.match(result.response_text, /判定できませんでした/u);
});

test('復旧の事前確認は最新依頼と基準一致を照合し副作用を起こさない', async () => {
  const entry = { kind: 'user_query', entry_id: 'r', body: 'private', turn_status: 'failed' };
  let exists = true, matches = true;
  const execute = createConversationWorkflowApplication({ now: () => 0,
    conversationApplication: { addRequest() {}, updateRequestStatus() { throw Error('write'); }, addAssistantReport() {},
      getConversation: async () => ({ entries: [entry] }) },
    executeWorkflow: async () => { throw Error('execute'); },
    hasBaseSnapshot: async () => exists, isAtBaseSnapshot: async () => matches });
  const identity = { projectName: 'P', sessionId: 'S', requestId: 'r', requestIndex: 0 };
  assert.deepEqual(await execute.getRecoveryAvailability(identity), { reason: 'ready', canRetry: true });
  matches = false;
  assert.deepEqual(await execute.getRecoveryAvailability(identity), { reason: 'workspace_changed', canRetry: false });
  exists = false;
  assert.deepEqual(await execute.getRecoveryAvailability(identity), { reason: 'snapshot_missing', canRetry: false });
  assert.deepEqual(await execute.getRecoveryAvailability({ ...identity, requestId: 'old' }), { reason: 'stale', canRetry: false });
  entry.recovery_reason = 'termination';
  assert.deepEqual(await execute.getRecoveryAvailability(identity), { reason: 'termination_unconfirmed', canRetry: false, failureCategory: 'termination' });
  await assert.rejects(execute({ projectName: 'P', sessionId: 'S', request: 'private',
    retryRequest: { requestIndex: 0, entryIndex: 0, requestId: 'r', expectedBody: 'private' } }), /termination/iu);
});

test('復旧画面の承認は期限・依頼・作業基準を照合し、失効時に保存しない', async () => {
  let time = 1000, matches = true, saves = 0;
  const evidence = { operations: [], omitted: 0, verification: 'unconfirmed', approval_command_id: 'git_status',
    change_review: { files: [], commandIds: ['git_status'] }, review_expires_at: 2000 };
  const entry = { kind: 'user_query', entry_id: 'r', turn_status: 'failed', recovery_evidence: evidence };
  const execute = createConversationWorkflowApplication({ now: () => 0, wallNow: () => time,
    conversationApplication: { addRequest() {}, updateRequestStatus() {}, addAssistantReport() {},
      getConversation: async () => ({ entries: [entry] }) }, executeWorkflow: async () => {},
    hasBaseSnapshot: async () => true, isAtBaseSnapshot: async () => matches,
    updateCommandApprovals: async () => { saves++; return { approved_ids: ['git_status'] }; } });
  const input = { projectName: 'P', sessionId: 'S', commandIds: ['git_status'], recovery: { requestId: 'r', requestIndex: 0 } };
  time = 2000;
  await assert.rejects(execute.updateCommandApprovals(input), /COMMAND_REVIEW_EXPIRED/u);
  time = 1000; matches = false;
  await assert.rejects(execute.updateCommandApprovals(input), /COMMAND_REVIEW_STALE/u);
  matches = true;
  await assert.rejects(execute.updateCommandApprovals({ ...input, recovery: { requestId: 'other', requestIndex: 0 } }), /COMMAND_REVIEW_STALE/u);
  assert.equal(saves, 0);
  assert.deepEqual(await execute.updateCommandApprovals(input), { approved_ids: ['git_status'] });
  assert.equal(saves, 1);
});

test('失敗理由には例外本文を保存せず分類だけを渡す', async () => {
  let options;
  const execute = createConversationWorkflowApplication({ now: () => 0,
    conversationApplication: { addRequest: async () => ({ entries: [{ entry_id: 'r' }] }), addAssistantReport() {},
      updateRequestStatus: async (_p, _s, _r, _status, value) => { options = value; } },
    executeWorkflow: async () => { throw Object.assign(new Error('PRIVATE'), { code: 'ROLE_VALIDATION_FAILED' }); } });
  await assert.rejects(execute({ projectName: 'P', sessionId: 'S', request: 'private' }));
  assert.deepEqual(options, { expectedStatus: 'running', recoveryReason: 'validation' });
});

test('失敗時は検証済み形式の確定記録だけを復旧状態へ渡す', async () => {
  let options;
  const evidence = { operations: [{ path: 'a.md', action: 'create' }], omitted: 0, verification: 'unconfirmed' };
  const execute = createConversationWorkflowApplication({
    conversationApplication: { addRequest: async () => ({ entries: [{ entry_id: 'r' }] }), addAssistantReport() {},
      updateRequestStatus: async (_p, _s, _r, _status, value) => { options = value; } },
    executeWorkflow: async () => { throw Object.assign(new Error('PRIVATE'), { recoveryEvidence: evidence }); },
  });
  await assert.rejects(execute({ projectName: 'P', sessionId: 'S', request: 'private' }));
  assert.deepEqual(options.recoveryEvidence, evidence);
  assert.equal(JSON.stringify(options).includes('PRIVATE'), false);
});

test('復旧の変更確認期限は失敗記録時に設定し入力を変更しない', async () => {
  let options;
  const evidence = { operations: [], omitted: 0, verification: 'unconfirmed', approval_command_id: 'git_status',
    change_review: { files: [], commandIds: ['git_status'] }, review_expires_at: 999999999 };
  const execute = createConversationWorkflowApplication({ wallNow: () => 1000,
    conversationApplication: { addRequest: async () => ({ entries: [{ entry_id: 'r' }] }), addAssistantReport() {},
      updateRequestStatus: async (_p, _s, _r, _status, value) => { options = value; } },
    executeWorkflow: async () => { throw Object.assign(new Error('PRIVATE'), { recoveryEvidence: evidence }); },
  });
  await assert.rejects(execute({ projectName: 'P', sessionId: 'S', request: 'private' }));
  assert.equal(options.recoveryEvidence.review_expires_at, 901000);
  assert.equal(evidence.review_expires_at, 999999999);
});

test('records a request, executes the workflow, and persists the Reporter answer in order', async () => {
  const { calls, execute } = setup(async () => ({
    response_text: '回答',
    task: { name: 'session-a' },
    state: { phase: 'Complete' },
  }));
  const onPromptInspectionEvent = () => {};
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: '質問', onPromptInspectionEvent });
  assert.equal(result.response_text, '回答');
  assert.equal(result.conversation.entries.at(-1).kind, 'assistant_report');
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'workflow', 'report']);
  assert.equal(calls[1][4], onPromptInspectionEvent);
  assert.deepEqual(calls[2][5], { task: { name: 'session-a' }, state: { phase: 'Complete' } });
});

test('状態提案は回答保存後だけ適用し競合時も回答を保持する', async () => {
  const applied = [];
  const proposal = { run_id: 'run-1', changes: { progress: 20 } };
  const { execute, calls } = setup(async () => ({ response_text: '回答', task: {}, state: {},
    structured_state_proposal: proposal }), {
    async applyStructuredState(project, session, value) {
      assert.equal(calls.at(-1)[0], 'report');
      applied.push([project, session, value]);
      throw Object.assign(new Error('conflict'), { code: 'STRUCTURED_STATE_STALE' });
    },
  });
  const result = await execute({ projectName: 'P', sessionId: 'S', request: '進捗' });
  assert.equal(result.structured_state_update, 'conflict');
  assert.equal(result.structured_state_proposal, undefined);
  assert.deepEqual(applied, [['P', 'S', proposal]]);
});

test('確認待ちの質問と回答を会話実行へ渡し未完了時は回答を保存しない', async () => {
  const clarification = { request_id: 'question-1', questions: [{ id: 'target', question: '対象は何ですか' }] };
  const { execute, calls } = setup(async (input) => {
    assert.deepEqual(input.clarification, clarification);
    return { complete: false, pause_reason: 'waiting', state: { phase: 'AwaitUser', clarification }, task: {} };
  });
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: '質問', clarification });
  assert.equal(result.pause_reason, 'waiting');
  assert.equal(calls.some(([kind]) => kind === 'report'), false);
});

test('確認回答は現在の実行中の依頼だけに対応し取消は停止として保存する', async () => {
  const calls = [];
  const entry = { entry_id: 'request-1', kind: 'user_query', body: '依頼', turn_status: 'running' };
  const conversationApplication = {
    addRequest: async () => { throw new Error('unexpected request'); },
    addAssistantReport: async () => { throw new Error('unexpected report'); },
    getConversation: async () => ({ entries: [entry] }),
    updateRequestStatus: async (...args) => { calls.push(args); entry.turn_status = args[3]; },
  };
  const execute = createConversationWorkflowApplication({ conversationApplication, executeWorkflow: async (input) => {
    calls.push(input.clarificationResponse);
    return { complete: false, pause_reason: 'clarification_cancelled', state: {} };
  } });
  const response = { request_id: 'q-1', cancelled: true };
  await assert.rejects(execute({ projectName: 'P', sessionId: 'S', request: '別の依頼', resume: true,
    clarificationResponse: response }), { code: 'CONVERSATION_CLARIFICATION_IDENTITY_MISMATCH' });
  assert.deepEqual(calls, []);
  const result = await execute({ projectName: 'P', sessionId: 'S', request: '依頼', resume: true,
    clarificationResponse: response });
  assert.equal(result.pause_reason, 'clarification_cancelled');
  assert.equal(calls[1][3], 'stopped');
  await assert.rejects(execute({ projectName: 'P', sessionId: 'S', request: '依頼', resume: true,
    clarificationResponse: response }), { code: 'CONVERSATION_CLARIFICATION_IDENTITY_MISMATCH' });
});

test('空の依頼でもワークフローを実行して回答を保存する', async () => {
  const { calls, execute } = setup(async ({ request }) => {
    assert.equal(request, '');
    return { response_text: '回答', task: {}, state: {} };
  });
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: '' });
  assert.equal(result.response_text, '回答');
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'workflow', 'report']);
});

test('persists bounded monotonic workflow duration only after a completed run', async () => {
  const ticks = [100, 145.6];
  const { calls, execute } = setup(async () => ({
    response_text: '回答', task: { name: 'session-a' }, state: { phase: 'Complete' },
  }), { now: () => ticks.shift() });
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: '質問' });
  assert.deepEqual(calls[2][6], { elapsed_ms: 46 });
  assert.deepEqual(result.conversation.entries[0].response_candidates[0].generation_metadata, { elapsed_ms: 46 });
});

test('does not persist generation duration when workflow fails or remains incomplete', async () => {
  const ticks = [100, 140, 200, 260];
  const { calls, execute } = setup(async ({ request }) => request === 'failure'
    ? Promise.reject(new Error('failed'))
    : { complete: false, state: { phase: 'Worker' }, task: {} }, { now: () => ticks.shift() });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: 'failure' }), /failed/u);
  await execute({ projectName: 'Research', sessionId: 'session-a', request: 'incomplete' });
  assert.equal(calls.some(([kind]) => kind === 'report'), false);
});

test('persists selected media paths on the request and forwards them to Workflow without binary data', async () => {
  const selected = ['images/reference.png', 'audio/sample.wav'];
  const { calls, execute } = setup(async (input) => {
    assert.deepEqual(input.mediaAttachments, selected);
    return { response_text: '確認しました', task: {}, state: {} };
  });
  await execute({ projectName: 'Research', sessionId: 'session-a', request: '添付を確認', mediaAttachments: selected });
  assert.deepEqual(calls[0][4].attachments, selected);
  assert.deepEqual(calls[1][5], selected);
});

test('resumes the existing running conversation request and appends its report only after workflow completion', async () => {
  const calls = [];
  let conversation = { entries: [] };
  const conversationApplication = {
    async getConversation() { return structuredClone(conversation); },
    async addRequest(_project, _session, body) {
      const entry = { entry_id: 'request-existing', kind: 'user_query', body, turn_status: 'running' };
      conversation = { entries: [entry] }; calls.push(['request', body]); return structuredClone(conversation);
    },
    async updateRequestStatus(_project, _session, requestId, status) {
      calls.push(['status', requestId, status]);
      const entry = conversation.entries.find((item) => item.entry_id === requestId); entry.turn_status = status;
      return structuredClone(conversation);
    },
    async addAssistantReport(_project, _session, requestId, responseText) {
      calls.push(['report', requestId, responseText]);
      conversation.entries[0].turn_status = 'completed';
      conversation.entries.push({ entry_id: 'report-final', parent_entry_id: requestId, kind: 'assistant_report', body: responseText });
      return structuredClone(conversation);
    },
  };
  let executionCount = 0;
  const execute = createConversationWorkflowApplication({ conversationApplication,
    executeWorkflow: async (input) => {
      calls.push(['workflow', input.request, input.resume, input.maxSteps]);
      executionCount += 1;
      return executionCount === 1 ? { complete: false, steps_completed: 1, state: { phase: 'Worker' }, task: { goal: input.request } }
        : { complete: true, steps_completed: 2, response_text: 'Final answer', state: { phase: 'Complete' }, task: { goal: input.request } };
    } });
  const first = await execute({ projectName: 'Research', sessionId: 'session-a', request: 'Original request', maxSteps: 1 });
  assert.equal(first.complete, false);
  assert.deepEqual(conversation.entries.map((entry) => entry.kind), ['user_query']);
  const resumed = await execute({ projectName: 'Research', sessionId: 'session-a', request: 'Original request', resume: true, maxSteps: 2 });
  assert.equal(resumed.response_text, 'Final answer');
  assert.deepEqual(calls.filter(([kind]) => kind === 'workflow'), [
    ['workflow', 'Original request', undefined, 1], ['workflow', 'Original request', true, 2],
  ]);
  assert.deepEqual(conversation.entries.map((entry) => entry.kind), ['user_query', 'assistant_report']);
});

test('rejects Reporter continuation before adding conversation data unless the completed state is eligible', async () => {
  const { calls, execute } = setup(async () => { throw new Error('workflow must not run'); }, {
    canContinueReporter: async () => false,
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '回答の続きを作成してください。', continueReporter: true }),
    { code: 'REPORTER_CONTINUATION_UNAVAILABLE' });
  assert.deepEqual(calls, []);
});

test('forwards an eligible attachment-free Reporter continuation to the workflow runner', async () => {
  const { calls, execute } = setup(async ({ continueReporter }) => {
    assert.equal(continueReporter, true);
    return { response_text: '続き', task: {}, state: { phase: 'Complete' } };
  }, { canContinueReporter: async () => true });
  await execute({ projectName: 'Research', sessionId: 'session-a', request: '回答の続きを作成してください。', continueReporter: true });
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'workflow', 'report']);
  assert.equal(calls[1][3], '回答の続きを作成してください。');
});

test('reports Reporter continuation availability only for an idle valid session', async () => {
  const checks = [];
  const { execute } = setup(async () => ({ response_text: '続き', task: {}, state: {} }), {
    canContinueReporter: async (input) => { checks.push(input); return true; },
  });
  assert.equal(await execute.canContinueReporter({ projectName: 'Research', sessionId: 'session-a' }), true);
  assert.equal(await execute.canContinueReporter({ projectName: 'Research', sessionId: '' }), false);
  assert.equal(await execute.canContinueReporter({ projectName: '', sessionId: 'session-a' }), false);
  assert.deepEqual(checks, [{ projectName: 'Research', sessionId: 'session-a' }]);
});

test('rejects attachments on Reporter continuation before querying or saving', async () => {
  const { calls, execute } = setup(async () => { throw new Error('workflow must not run'); }, {
    canContinueReporter: async () => true,
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '続き', continueReporter: true,
    referenceAttachments: ['file.md'] }), { code: 'REPORTER_CONTINUATION_ATTACHMENTS_FORBIDDEN' });
  assert.deepEqual(calls, []);
});

test('captures request and completed snapshots around the workflow and links the response candidate', async () => {
  const ticks = [0, 8];
  const { calls, execute } = setup(async () => ({ response_text: 'Answer', task: {}, state: {} }), {
    now: () => ticks.shift(),
    captureBaseSnapshot: async (input) => { calls.push(['base-snapshot', input.requestId, input.requestIndex]); },
    captureCompletedSnapshot: async (input) => {
      calls.push(['completed-snapshot', input.requestId, input.requestIndex, input.responseCandidateId, input.generationMetadata]);
      return { manifest_name: 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', snapshot_revision: 2 };
    },
  });
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: 'Question' });
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'base-snapshot', 'workflow', 'report', 'completed-snapshot', 'candidate-snapshot']);
  assert.deepEqual(calls[1], ['base-snapshot', 'request-1', 0]);
  assert.deepEqual(calls[4], ['completed-snapshot', 'request-1', 0, 'candidate-1', { elapsed_ms: 8 }]);
  assert.deepEqual(calls[4][4], { elapsed_ms: 8 });
  assert.equal(calls[5][5], 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json');
  assert.equal(result.snapshot_saved, true);
});

test('does not run a workflow when the required base snapshot cannot be captured', async () => {
  const warnings = [];
  const snapshotError = Object.assign(new Error('SNAPSHOT_DISK_SPACE_INSUFFICIENT'), {
    code: 'SNAPSHOT_DISK_SPACE_INSUFFICIENT', availableBytes: '16777225', requiredBytes: '16777226',
  });
  const { calls, execute } = setup(async () => { throw new Error('workflow must not start'); }, {
    captureBaseSnapshot: async () => { throw snapshotError; },
    onSnapshotWarning: (warning) => warnings.push(warning),
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: 'Question' }), /SNAPSHOT_DISK_SPACE_INSUFFICIENT/);
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'status']);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].warning, snapshotError);
  assert.equal(warnings[0].requestIndex, 0);
});

test('marks the recorded request failed when workflow execution rejects', async () => {
  const { calls, execute } = setup(async () => { throw new Error('synthetic failure'); });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '質問' }), /synthetic failure/);
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'workflow', 'status']);
  assert.equal(calls[2][4], 'failed');
});

test('restores the captured base snapshot after workflow failure while retaining the failed request', async () => {
  const { calls, execute } = setup(async () => { throw new Error('synthetic failure'); }, {
    captureBaseSnapshot: async (input) => { calls.push(['base-snapshot', input.requestId, input.requestIndex]); },
    restoreFailedExecution: async (input) => { calls.push(['restore-base', input.requestId, input.requestIndex]); },
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '再試行可能な依頼' }), /synthetic failure/);
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'base-snapshot', 'workflow', 'status', 'restore-base']);
  assert.deepEqual(calls.at(-1), ['restore-base', 'request-1', 0]);
});

test('停止要求は実行へ伝播し、依頼を停止状態にして基準を復元する', async () => {
  const controller = new AbortController();
  const { calls, execute } = setup(async ({ signal }) => {
    assert.equal(signal, controller.signal);
    controller.abort();
    signal.throwIfAborted();
  }, {
    captureBaseSnapshot: async () => { calls.push(['base-snapshot']); },
    restoreFailedExecution: async () => { calls.push(['restore-base']); },
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', signal: controller.signal }),
    { name: 'AbortError' });
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'base-snapshot', 'workflow', 'status', 'restore-base']);
  assert.equal(calls.find(([kind]) => kind === 'status').at(-1), 'stopped');
});

test('子プロセスの終了が未確認なら基準復元を開始しない', async () => {
  const controller = new AbortController();
  const error = Object.assign(new Error('Process tree did not close.'), { code: 'PROCESS_TERMINATION_UNCONFIRMED' });
  const { calls, execute } = setup(async () => { controller.abort(); throw error; }, {
    captureBaseSnapshot: async () => {}, restoreFailedExecution: async () => { calls.push(['restore-base']); },
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', signal: controller.signal }), error);
  assert.equal(calls.find(([kind]) => kind === 'status').at(-1), 'failed');
  assert.equal(calls.some(([kind]) => kind === 'restore-base'), false);
});

test('reports both workflow and recovery errors when base snapshot restoration fails', async () => {
  const recoveryError = new Error('synthetic recovery failure');
  const { calls, execute } = setup(async () => { throw new Error('synthetic workflow failure'); }, {
    captureBaseSnapshot: async () => undefined,
    restoreFailedExecution: async () => { throw recoveryError; },
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼' }), (error) => {
    assert.ok(error instanceof AggregateError);
    assert.match(error.message, /base snapshot restoration failed/u);
    assert.match(error.errors[0].message, /synthetic workflow failure/u);
    assert.equal(error.errors[1], recoveryError);
    return true;
  });
  assert.equal(calls.at(-1)[0], 'status');
});

test('persists selected document paths and hashes and forwards the immutable selection into the workflow', async () => {
  const selection = ['docs/brief.md'];
  const hashes = { 'docs/brief.md': 'a'.repeat(64) };
  const { calls, execute, forwardedSelections } = setup(async () => ({ response_text: 'Answer', task: {}, state: {} }));
  await execute({ projectName: 'Research', sessionId: 'session-a', request: 'Use this brief.',
    referenceAttachments: selection, referenceAttachmentHashes: hashes });
  assert.deepEqual(calls[0][4], { referenceAttachments: selection, referenceAttachmentHashes: hashes });
  assert.deepEqual(forwardedSelections[0], { paths: selection, expectedSourceHashes: hashes });
});

test('regenerates only the latest completed query with its saved attachments and rolls back on failure', async () => {
  const previousCandidate = { id: 'candidate-old', response_text: '前の回答',
    manifest: 'snapshot-completed-20261215-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', snapshot_revision: 2 };
  const original = { entries: [
    { entry_id: 'request-1', kind: 'user_query', body: '最新の依頼', turn_status: 'completed',
      active_candidate_id: previousCandidate.id, response_candidates: [previousCandidate],
      attachments: ['media/photo.png'], reference_attachments: ['docs/brief.md'],
      reference_attachment_hashes: { 'docs/brief.md': 'a'.repeat(64) } },
    { entry_id: 'report-1', kind: 'assistant_report', body: '前の回答' },
  ] };
  const calls = [];
  const conversationApplication = {
    async getConversation() { calls.push(['get']); return structuredClone(original); },
    async addRequest(_project, _session, body, options) {
      calls.push(['replace', body, options]);
      return { entries: [{ ...original.entries[0], body, turn_status: 'running' }] };
    },
    async addAssistantReport() { throw new Error('report must not persist after failed regeneration'); },
    async updateRequestStatus() { calls.push(['status']); },
  };
  const workflowError = new Error('workflow failed');
  const execute = createConversationWorkflowApplication({ conversationApplication,
    executeWorkflow: async input => { calls.push(['workflow', input]); throw workflowError; },
    captureBaseSnapshot: async () => { calls.push(['capture-base']); },
    hasRegeneratedCandidateSnapshot: async (input) => input.candidateId === previousCandidate.id
      && input.manifestName === previousCandidate.manifest && input.snapshotRevision === previousCandidate.snapshot_revision,
    restoreRegeneratedExecution: async (input) => { calls.push(['rollback', input]); },
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '最新の依頼',
    regenerate: { entryIndex: 0, requestId: 'request-1', expectedBody: '最新の依頼' } }), (error) => error === workflowError);
  assert.deepEqual(calls.map(([kind]) => kind), ['get', 'replace', 'capture-base', 'workflow', 'rollback']);
  assert.equal(calls[1][2].replaceLatest, true);
  assert.deepEqual(calls[1][2].attachments, ['media/photo.png']);
  assert.deepEqual(calls[1][2].referenceAttachments, ['docs/brief.md']);
  assert.deepEqual(calls[1][2].referenceAttachmentHashes, { 'docs/brief.md': 'a'.repeat(64) });
  assert.notEqual(calls[3][1].answerOnly, true);
  assert.equal(calls[3][1].generationSeedOffset, 1_000_003);
  assert.deepEqual(calls[3][1].referenceAttachments, { paths: ['docs/brief.md'],
    expectedSourceHashes: { 'docs/brief.md': 'a'.repeat(64) } });
  assert.equal(calls[4][1].previousConversation.entries[0].active_candidate_id, previousCandidate.id);
  assert.equal(calls[4][1].previousConversation.entries[1].body, '前の回答');
});

test('rejects stale, nonlatest, incomplete, or nontransactional regeneration before modifying the conversation', async () => {
  let writes = 0;
  const current = { entries: [
    { entry_id: 'request-old', kind: 'user_query', body: '以前', turn_status: 'completed' },
    { entry_id: 'request-latest', kind: 'user_query', body: '最新', turn_status: 'running' },
  ] };
  const conversationApplication = {
    async getConversation() { return structuredClone(current); },
    async addRequest() { writes += 1; throw new Error('must not write'); },
    async addAssistantReport() {}, async updateRequestStatus() { writes += 1; },
  };
  const execute = createConversationWorkflowApplication({ conversationApplication,
    executeWorkflow: async () => { writes += 1; },
    restoreRegeneratedExecution: async () => { writes += 1; },
  });
  for (const regenerate of [
    { entryIndex: 0, requestId: 'request-old', expectedBody: '以前' },
    { entryIndex: 1, requestId: 'request-latest', expectedBody: 'changed' },
    { entryIndex: 1, requestId: 'request-latest', expectedBody: '最新' },
  ]) {
    await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: regenerate.expectedBody,
      regenerate }), /regeneration|latest|completed|changed|snapshot/iu);
  }
  assert.equal(writes, 0);
});

test('識別子のない旧依頼だけを再生成し既存識別子の省略を拒否する', async () => {
  const calls = [];
  const original = { entries: [
    { entry_id: 'request-1', kind: 'user_query', body: 'Retry', turn_status: 'completed' },
    { kind: 'assistant_report', body: '前の回答' },
  ] };
  const execute = createConversationWorkflowApplication({
    conversationApplication: {
      async getConversation() { return structuredClone(original); },
      async addRequest() { calls.push('replace'); return { entries: [{ entry_id: 'legacy-new-id' }] }; },
      async addAssistantReport() { calls.push('report'); return { entries: [] }; },
      async updateRequestStatus() { calls.push('status'); },
    },
    executeWorkflow: async (input) => { calls.push('workflow'); assert.equal(input.answerOnly, true);
      return { complete: true, response_text: '回答' }; },
    hasRegeneratedCandidateSnapshot: async () => false,
    restoreRegeneratedExecution: async () => { calls.push('rollback'); },
  });
  const request = { projectName: 'Research', sessionId: 'session-a', request: 'Retry',
    regenerate: { entryIndex: 0, requestId: null, expectedBody: 'Retry' } };
  await assert.rejects(execute(request));
  assert.deepEqual(calls, []);
  delete original.entries[0].entry_id;
  const result = await execute(request);
  assert.equal(result.response_text, '回答');
  assert.deepEqual(calls, ['replace', 'workflow', 'report']);
});

test('rolls back regeneration when the workflow returns an incomplete result', async () => {
  const calls = [];
  const candidate = { id: 'candidate-old', manifest: 'snapshot-completed-20261215-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.json', snapshot_revision: 1 };
  const conversation = { entries: [{ entry_id: 'request-1', kind: 'user_query', body: 'Retry', turn_status: 'completed',
    active_candidate_id: candidate.id, response_candidates: [candidate] }] };
  const execute = createConversationWorkflowApplication({
    conversationApplication: {
      async getConversation() { return structuredClone(conversation); },
      async addRequest() { calls.push('replace'); return { entries: [{ ...conversation.entries[0] }] }; },
      async addAssistantReport() { calls.push('report'); }, async updateRequestStatus() { calls.push('status'); },
    },
    captureBaseSnapshot: async () => calls.push('capture'),
    hasRegeneratedCandidateSnapshot: async () => true,
    executeWorkflow: async () => ({ complete: false, response_text: '', state: {}, task: {} }),
    restoreRegeneratedExecution: async () => calls.push('rollback'),
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: 'Retry',
    regenerate: { entryIndex: 0, requestId: 'request-1', expectedBody: 'Retry' } }), { code: 'CONVERSATION_REGENERATION_INCOMPLETE' });
  assert.deepEqual(calls, ['replace', 'capture', 'rollback']);
});

test('中断または空の再生成結果では候補を保存せず元の会話へ戻す', async () => {
  for (const stopped of [false, true]) {
    const controller = new AbortController(), calls = [];
    const original = { entries: [{ entry_id: 'request-1', kind: 'user_query', body: 'Retry',
      turn_status: 'completed', active_candidate_id: 'old', response_candidates: [{ id: 'old', response_text: '元の回答' }] },
    { entry_id: 'report-1', kind: 'assistant_report', body: '元の回答' }] };
    const execute = createConversationWorkflowApplication({ conversationApplication: {
      async getConversation() { return structuredClone(original); },
      async addRequest() { return { entries: [original.entries[0]] }; },
      async addAssistantReport() { calls.push('report'); },
      async updateRequestStatus() { calls.push('status'); },
    }, now: () => 1, captureBaseSnapshot: async () => {}, hasRegeneratedCandidateSnapshot: async () => false,
    executeWorkflow: async () => {
      if (stopped) controller.abort();
      return { complete: true, response_text: stopped ? '途中の回答' : '  ', task: {}, state: {} };
    }, restoreRegeneratedExecution: async input => { calls.push('rollback'); assert.deepEqual(input.previousConversation, original); } });
    await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: 'Retry',
      signal: controller.signal, regenerate: { entryIndex: 0, requestId: 'request-1', expectedBody: 'Retry' } }),
    stopped ? { name: 'AbortError' } : { code: 'CONVERSATION_REGENERATION_EMPTY' });
    assert.deepEqual(calls, ['rollback']);
  }
});

test('snapshotがない再回答は作業ロールを再実行せず直接回答を生成する', async () => {
  let writes = 0;
  const candidate = { id: 'candidate-old', manifest: 'snapshot-completed-20261215-cccccccccccccccccccccccccccccccc.json', snapshot_revision: 1 };
  const conversationApplication = {
    async getConversation() { return { entries: [{ entry_id: 'request-1', kind: 'user_query', body: 'Retry', turn_status: 'completed',
      active_candidate_id: candidate.id, response_candidates: [candidate] }] }; },
    async addRequest(_project, _session, _body, options) {
      writes += 1;
      assert.equal(options.preserveLegacyAnswer, undefined);
      return { entries: [{ entry_id: 'request-1' }] };
    },
    async addAssistantReport() { return { entries: [] }; }, async updateRequestStatus() { writes += 1; },
  };
  const execute = createConversationWorkflowApplication({ conversationApplication,
    now: () => 0, executeWorkflow: async input => {
      assert.equal(input.answerOnly, true);
      return { complete: true, response_text: '回答' };
    }, hasRegeneratedCandidateSnapshot: async () => false,
    restoreRegeneratedExecution: async () => { writes += 1; } });
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: 'Retry',
    regenerate: { entryIndex: 0, requestId: 'request-1', expectedBody: 'Retry' } });
  assert.equal(result.response_text, '回答');
  assert.equal(writes, 1);
});

test('prevents overlapping requests for the same session while allowing other sessions', async () => {
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const { execute } = setup(async () => { await barrier; return { response_text: '完了', task: {}, state: {} }; });
  const first = execute({ projectName: 'Research', sessionId: 'session-a', request: '最初' });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: '二つ目' }), { code: 'WORKFLOW_ALREADY_RUNNING' });
  const other = execute({ projectName: 'Research', sessionId: 'session-b', request: '別Session' });
  release();
  await Promise.all([first, other]);
});

test('project deletion waits for no workflow and blocks new workflows until its operation completes', async () => {
  let releaseWorkflow;
  const workflowBarrier = new Promise((resolve) => { releaseWorkflow = resolve; });
  const { execute } = setup(async () => { await workflowBarrier; return { response_text: 'done', task: {}, state: {} }; });
  const active = execute({ projectName: 'Research', sessionId: 'session-a', request: 'Run' });
  await assert.rejects(execute.withProjectQuiesced('Research', async () => 'deleted'), { code: 'PROJECT_BUSY' });

  releaseWorkflow();
  await active;
  let releaseDelete;
  const deletionBarrier = new Promise((resolve) => { releaseDelete = resolve; });
  const deletion = execute.withProjectQuiesced('Research', async () => { await deletionBarrier; return 'deleted'; });
  await assert.rejects(execute({ projectName: 'research', sessionId: 'session-b', request: 'Run' }), { code: 'PROJECT_BUSY' });
  releaseDelete();
  assert.equal(await deletion, 'deleted');
  assert.equal((await execute({ projectName: 'Research', sessionId: 'session-b', request: 'Run' })).response_text, 'done');
});

test('requires conversation and workflow ports at composition time', () => {
  assert.throws(() => createConversationWorkflowApplication({}), /conversation application/i);
  assert.throws(() => createConversationWorkflowApplication({ conversationApplication: {} }), /workflow/i);
});

for (const status of ['failed', 'stopped', 'interrupted']) {
  test(`restarts a ${status} request only from its verified base without duplicating the query`, async () => {
    const calls = [];
    const entry = { entry_id: 'request-existing', kind: 'user_query', body: 'Original', turn_status: status };
    const conversationApplication = {
      async getConversation() { return { entries: [structuredClone(entry)] }; },
      async addRequest() { throw new Error('duplicate request'); },
      async updateRequestStatus(_project, _session, _id, next) { entry.turn_status = next; },
      async addAssistantReport(_project, _session, id) { calls.push(['report', id]); return { entries: [entry] }; },
    };
    const execute = createConversationWorkflowApplication({ conversationApplication,
      hasBaseSnapshot: async () => true,
      isAtBaseSnapshot: async (identity) => { calls.push(['verify', identity.requestIndex]); return true; },
      executeWorkflow: async (input) => { calls.push(['execute', input.request, input.resume]);
        return { complete: true, response_text: 'Answer' }; },
    });
    const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: 'Original', resume: true });
    assert.equal(result.response_text, 'Answer');
    assert.deepEqual(calls, [['verify', 0], ['execute', 'Original', undefined], ['report', 'request-existing']]);
  });
}

test('refuses to restart a failed request when the base differs or cannot be verified', async () => {
  const entry = { entry_id: 'request-existing', kind: 'user_query', body: 'Original', turn_status: 'failed' };
  const execute = createConversationWorkflowApplication({
    conversationApplication: {
      async getConversation() { return { entries: [entry] }; },
      async addRequest() { throw new Error('duplicate request'); },
      async updateRequestStatus() { throw new Error('status must remain unchanged'); },
      async addAssistantReport() { throw new Error('report must not be saved'); },
    },
    hasBaseSnapshot: async () => true, isAtBaseSnapshot: async () => false,
    executeWorkflow: async () => { throw new Error('workflow must not run'); },
  });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: 'Original', resume: true }),
    { code: 'CONVERSATION_RETRY_BASE_MISMATCH' });
  assert.equal(entry.turn_status, 'failed');
});

test('rejects a stale retry identity before changing status or starting work', async () => {
  const entry = { entry_id: 'current', kind: 'user_query', body: 'Original', turn_status: 'failed' };
  const forbidden = async () => { throw new Error('unexpected side effect'); };
  const execute = createConversationWorkflowApplication({ conversationApplication: {
    getConversation: async () => ({ entries: [entry] }), addRequest: forbidden,
    updateRequestStatus: forbidden, addAssistantReport: forbidden,
  }, hasBaseSnapshot: async () => true, isAtBaseSnapshot: async () => true, executeWorkflow: forbidden });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: 'Original',
    retryRequest: { entryIndex: 0, requestId: 'stale', expectedBody: 'Original' } }),
  { code: 'CONVERSATION_RETRY_IDENTITY_MISMATCH' });
  assert.equal(entry.turn_status, 'failed');
});

test('rejects retry attachment overrides before reading or changing conversation state', async () => {
  const forbidden = async () => { throw new Error('unexpected side effect'); };
  const execute = createConversationWorkflowApplication({ conversationApplication: {
    getConversation: forbidden, addRequest: forbidden, updateRequestStatus: forbidden, addAssistantReport: forbidden,
  }, executeWorkflow: forbidden });
  await assert.rejects(execute({ projectName: 'Research', sessionId: 'session-a', request: 'Original',
    retryRequest: { entryIndex: 0, requestId: 'current', expectedBody: 'Original' }, mediaAttachments: ['other.png'] }),
  { code: 'CONVERSATION_RETRY_INVALID' });
});

test('ロック待ち中に停止された依頼を保存せず取得したロックを解放する', async () => {
  const controller = new AbortController();
  let releaseLock;
  let lockRequested;
  const requested = new Promise((resolve) => { lockRequested = resolve; });
  const { calls, execute } = setup(async () => { throw new Error('実行してはいけない'); }, {
    acquireSessionExecutionLock: async () => {
      lockRequested();
      await new Promise((resolve) => { releaseLock = resolve; });
      return async () => { calls.push(['unlock']); };
    },
  });
  const operation = execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', signal: controller.signal });
  await requested;
  controller.abort();
  releaseLock();
  await assert.rejects(operation, { name: 'AbortError' });
  assert.deepEqual(calls.map(([kind]) => kind), ['unlock']);
});

test('未完了結果の会話読込中に停止した場合は古い結果を返さず停止状態を保存する', async () => {
  const controller = new AbortController();
  let readStarted, finishRead;
  const reading = new Promise((resolve) => { readStarted = resolve; });
  const statuses = [];
  const execute = createConversationWorkflowApplication({ conversationApplication: {
    addRequest: async () => ({ entries: [{ entry_id: 'request-1' }] }),
    getConversation: async () => { readStarted(); return new Promise((resolve) => { finishRead = resolve; }); },
    updateRequestStatus: async (_project, _session, _id, status) => { statuses.push(status); },
    addAssistantReport: async () => { throw new Error('unexpected report'); },
  }, executeWorkflow: async () => ({ complete: false, pause_reason: 'waiting' }) });
  const operation = execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', signal: controller.signal });
  await reading;
  controller.abort();
  finishRead({ entries: [] });
  await assert.rejects(operation, { name: 'AbortError' });
  assert.deepEqual(statuses, ['stopped']);
});

test('再試行の基準照合中に停止された依頼を実行中へ戻さない', async () => {
  const controller = new AbortController();
  const calls = [];
  let finishCheck;
  let checkStarted;
  const started = new Promise((resolve) => { checkStarted = resolve; });
  const execute = createConversationWorkflowApplication({
    now: () => 0,
    conversationApplication: {
      async getConversation() {
        return { entries: [{ entry_id: 'request-1', kind: 'user_query', body: '依頼', turn_status: 'stopped' }] };
      },
      async addRequest() { calls.push('request'); },
      async addAssistantReport() { calls.push('report'); },
      async updateRequestStatus(_project, _session, _request, status) { calls.push(status); },
    },
    hasBaseSnapshot: async () => true,
    isAtBaseSnapshot: async () => {
      checkStarted();
      return new Promise((resolve) => { finishCheck = resolve; });
    },
    executeWorkflow: async () => { calls.push('workflow'); },
  });
  const operation = execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', resume: true, signal: controller.signal });
  await started;
  controller.abort();
  finishCheck(true);
  await assert.rejects(operation, { name: 'AbortError' });
  assert.deepEqual(calls, []);
});

test('失敗依頼の手動再試行は実行ごとに異なるシード差分を渡す', async () => {
  const offsets = [];
  const execute = createConversationWorkflowApplication({ now: () => 0,
    conversationApplication: {
      async getConversation() { return { entries: [{ entry_id: 'r', kind: 'user_query', body: 'test', turn_status: 'failed' }] }; },
      async addRequest() { throw new Error('unexpected'); }, async addAssistantReport() { throw new Error('unexpected'); },
      async updateRequestStatus() {},
    }, hasBaseSnapshot: async () => true, isAtBaseSnapshot: async () => true,
    executeWorkflow: async input => { offsets.push(input.generationSeedOffset); throw new Error('synthetic'); },
  });
  for (let i = 0; i < 2; i++) await assert.rejects(execute({ projectName: 'p', sessionId: 's', request: 'test',
    retryRequest: { entryIndex: 0, requestId: 'r', expectedBody: 'test' } }), /synthetic/u);
  assert.deepEqual(offsets, [1000003, 2000006]);
});

test('実行先が停止後に回答を返しても会話へ確定しない', async () => {
  const controller = new AbortController();
  let finishWorkflow;
  let startedWorkflow;
  const started = new Promise((resolve) => { startedWorkflow = resolve; });
  const { calls, execute } = setup(async () => {
    startedWorkflow();
    return new Promise((resolve) => { finishWorkflow = resolve; });
  });
  const operation = execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', signal: controller.signal });
  await started;
  controller.abort();
  finishWorkflow({ complete: true, response_text: '遅延回答', task: {}, state: {} });
  await assert.rejects(operation, { name: 'AbortError' });
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'workflow', 'status']);
  assert.equal(calls.at(-1).at(-1), 'stopped');
});

test('依頼の保存準備中の停止は基準取得と依頼確定を抑止する', async () => {
  for (const stopDuring of ['prepare', 'snapshot']) {
    const controller = new AbortController();
    const calls = [];
    let release;
    let notify;
    const reached = new Promise((resolve) => { notify = resolve; });
    const wait = () => { notify(); return new Promise((resolve) => { release = resolve; }); };
    const execute = createConversationWorkflowApplication({
      conversationApplication: {
        async addRequest() { throw new Error('unexpected fallback'); },
        async addAssistantReport() { throw new Error('unexpected report'); },
        async updateRequestStatus() { throw new Error('unexpected status'); },
        async submitRequest(_project, _session, _body, _options, beforeCommit) {
          if (stopDuring === 'prepare') await wait();
          await beforeCommit({ requestId: 'request-1', requestIndex: 0 });
          calls.push('commit');
          return { entries: [{ entry_id: 'request-1' }] };
        },
      },
      captureBaseSnapshot: async () => {
        calls.push('snapshot');
        if (stopDuring === 'snapshot') await wait();
      },
      executeWorkflow: async () => { calls.push('workflow'); },
    });
    const operation = execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', signal: controller.signal });
    await reached;
    controller.abort();
    release();
    await assert.rejects(operation, { name: 'AbortError' });
    assert.deepEqual(calls, stopDuring === 'prepare' ? [] : ['snapshot']);
  }
});

test('回答確定後の停止は遅延した復帰点を関連付けず確定済み回答を保持する', async () => {
  for (const stopDuring of ['report', 'snapshot']) {
    const controller = new AbortController();
    const calls = [];
    let release, notify;
    const reached = new Promise((resolve) => { notify = resolve; });
    const wait = () => { notify(); return new Promise((resolve) => { release = resolve; }); };
    const conversation = { entries: [{ entry_id: 'request-1', active_candidate_id: 'candidate-1', turn_status: 'completed' }] };
    const execute = createConversationWorkflowApplication({ conversationApplication: {
      async addRequest() { return { entries: [{ entry_id: 'request-1' }] }; },
      async addAssistantReport() { calls.push('report'); if (stopDuring === 'report') await wait(); return conversation; },
      async setCandidateSnapshot() { calls.push('associate'); return conversation; },
      async updateRequestStatus() { calls.push('status'); },
    }, executeWorkflow: async () => ({ complete: true, response_text: '回答', task: {}, state: {} }),
    captureCompletedSnapshot: async () => {
      calls.push('snapshot');
      if (stopDuring === 'snapshot') await wait();
      return { manifest_name: 'snapshot.json', snapshot_revision: 1 };
    } });
    const operation = execute({ projectName: 'Research', sessionId: 'session-a', request: '依頼', signal: controller.signal });
    await reached;
    controller.abort();
    release();
    const result = await operation;
    assert.equal(result.conversation, conversation);
    assert.equal(result.snapshot_saved, false);
    assert.deepEqual(calls, stopDuring === 'report' ? ['report'] : ['report', 'snapshot']);
  }
});
