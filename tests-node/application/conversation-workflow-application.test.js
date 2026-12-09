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
    calls.push(['workflow', input.projectName, input.sessionId, input.request]);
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
  const result = await execute({ projectName: 'Research', sessionId: 'session-a', request: '質問' });
  assert.equal(result.response_text, '回答');
  assert.equal(result.conversation.entries.at(-1).kind, 'assistant_report');
  assert.deepEqual(calls.map(([kind]) => kind), ['request', 'workflow', 'report']);
  assert.deepEqual(calls[2][5], { task: { name: 'session-a' }, state: { phase: 'Complete' } });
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
