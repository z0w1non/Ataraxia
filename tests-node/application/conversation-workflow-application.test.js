import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationWorkflowApplication } from '../../src/application/conversation-workflow-application.js';

function setup(runWorkflow, lifecycle = {}) {
  const calls = [];
  const forwardedSelections = [];
  const conversationApplication = {
    async addRequest(projectName, sessionId, body, options) {
      calls.push(['request', projectName, sessionId, body, options]);
      return { entries: [{ entry_id: 'request-1', kind: 'user_query', body, turn_status: 'running' }] };
    },
    async addAssistantReport(projectName, sessionId, requestId, responseText, result) {
      calls.push(['report', projectName, sessionId, requestId, responseText, result]);
      return { entries: [{ entry_id: 'request-1', kind: 'user_query', turn_status: 'completed',
        response_candidates: [{ id: 'candidate-1', response_text: responseText }], active_candidate_id: 'candidate-1' },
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
    calls.push(['workflow', input.projectName, input.sessionId, input.request, input.onPromptInspectionEvent]);
    forwardedSelections.push(input.referenceAttachments);
    return runWorkflow(input);
  };
  return {
    calls,
    forwardedSelections,
    execute: createConversationWorkflowApplication({ conversationApplication, executeWorkflow, ...lifecycle }),
  };
}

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
  const { calls, execute } = setup(async () => ({ response_text: 'Answer', task: {}, state: {} }), {
    captureBaseSnapshot: async (input) => { calls.push(['base-snapshot', input.requestId, input.requestIndex]); },
    captureCompletedSnapshot: async (input) => {
      calls.push(['completed-snapshot', input.requestId, input.requestIndex, input.responseCandidateId]);
      return { manifest_name: 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', snapshot_revision: 2 };
    },
  });
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: 'Question' });
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'base-snapshot', 'workflow', 'report', 'completed-snapshot', 'candidate-snapshot']);
  assert.deepEqual(calls[1], ['base-snapshot', 'request-1', 0]);
  assert.deepEqual(calls[4], ['completed-snapshot', 'request-1', 0, 'candidate-1']);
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
