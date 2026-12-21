import test from 'node:test';
import assert from 'node:assert/strict';
import { createResponseRefinementApplication } from '../../src/application/response-refinement-application.js';

const config = { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
  protocol: 'openai-chat-completions', model_id: 'local', request_parameters: {} };
const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
  { entry_id: '11111111-1111-4111-8111-111111111111', kind: 'user_query', body: 'Question', timestamp: '2026-12-06T00:00:00Z',
    turn_status: 'completed', active_candidate_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    response_candidates: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', response_text: 'Answer' }] },
] };

function createHarness(overrides = {}) {
  const calls = [];
  const current = structuredClone(conversation);
  const store = {
    async getConversation() { calls.push(['get']); return structuredClone(current); },
    async addRefinedCandidate(...args) {
      calls.push(['save', ...args]);
      current.entries[0].active_candidate_id = 'bbbbbbbbbbbb4bbb8bbbbbbbbbbbbbbb';
      current.entries[0].response_candidates.push({ id: current.entries[0].active_candidate_id, response_text: args[4] });
      return structuredClone(current);
    },
    async setCandidateSnapshot(...args) { calls.push(['snapshot', ...args]); return structuredClone(current); },
  };
  const application = createResponseRefinementApplication({
    now: () => 0,
    conversationStore: store,
    getCompletionConfig: async () => config,
    captureSnapshot: async (input) => { calls.push(['capture', input]); return { manifest_name: 'snapshot-completed-20261206-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', snapshot_revision: 1 }; },
    sendCompletion: async (_config, request) => {
      calls.push(['send', request]);
      return { choices: [{ finish_reason: 'stop', message: { content: 'Revised answer' } }] };
    },
    createPreviewId: () => '12345678-90ab-cdef-1234-567890abcdef',
    ...overrides,
  });
  return { application, calls, current };
}

test('previews against the latest selected candidate and saves only after explicit acceptance', async () => {
  const { application, calls } = createHarness();
  const preview = await application.preview({
    projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer',
    refinementPrompt: 'Make concise.', config,
  });
  assert.equal(preview.revision, 'Revised answer');
  assert.equal(calls.filter(([kind]) => kind === 'save').length, 0);
  await application.accept(preview, 'User edited candidate');
  assert.equal(calls.filter(([kind]) => kind === 'save').length, 1);
  const saveCall = calls.find(([kind]) => kind === 'save');
  assert.equal(saveCall[5], 'User edited candidate');
  assert.equal(saveCall[6].operation, 'response_refinement');
  assert.equal(calls.some(([kind]) => kind === 'capture'), true);
  assert.equal(calls.some(([kind]) => kind === 'snapshot'), true);
});

test('改訂テンプレートを現在のプロジェクトから解決し削除済みIDでは生成しない', async () => {
  const { application, calls } = createHarness({
    getProjectTemplates: async (project) => {
      assert.equal(project, 'Demo');
      return [{ id: 'concise', name: '簡潔', prompt: '重複を削除' }];
    },
  });
  const input = { projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer', templateId: 'concise' };
  const result = await application.preview(input);
  assert.equal(result.revision, 'Revised answer');
  const completions = calls.filter(([kind]) => kind === 'send').length;
  await assert.rejects(application.preview({ ...input, templateId: 'removed', refinementPrompt: 'Custom' }),
    { code: 'RESPONSE_REFINEMENT_TEMPLATE_NOT_FOUND' });
  assert.equal(calls.filter(([kind]) => kind === 'send').length, completions);
});

test('stale source and cancelled preview never save a candidate', async () => {
  const { application, calls } = createHarness();
  await assert.rejects(application.preview({
    projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Changed',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer',
    refinementPrompt: 'Make concise.', config,
  }), /no longer current/i);
  const preview = await application.preview({
    projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer',
    refinementPrompt: 'Make concise.', config,
  });
  assert.equal(calls.filter(([kind]) => kind === 'save').length, 0);
  assert.equal(await application.cancel(preview), true);
  await assert.rejects(application.accept(preview), /cancelled/i);
  assert.equal(calls.filter(([kind]) => kind === 'save').length, 0);
});

test('does not submit when another refinement is already running for the session', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { application } = createHarness({ sendCompletion: async () => {
    await gate;
    return { choices: [{ finish_reason: 'stop', message: { content: 'Revised answer' } }] };
  } });
  const input = {
    projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer',
    refinementPrompt: 'Make concise.', config,
  };
  const active = application.preview(input);
  await assert.rejects(application.preview(input), { code: 'REFINEMENT_ALREADY_RUNNING' });
  release();
  await active;
});

test('rejects when the session workflow is already active', async () => {
  let sent = false;
  const { application } = createHarness({
    isSessionBusy: () => true,
    sendCompletion: async () => { sent = true; throw new Error('must not send'); },
  });
  await assert.rejects(application.preview({
    projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer',
    refinementPrompt: 'Make concise.',
  }), { code: 'REFINEMENT_ALREADY_RUNNING' });
  assert.equal(sent, false);
});

test('discards a generated preview if a new turn changes the source while completion is in flight', async () => {
  let reads = 0;
  const calls = [];
  const stale = structuredClone(conversation);
  stale.entries.push({ entry_id: '22222222-2222-4222-8222-222222222222', kind: 'user_query',
    body: 'New request', timestamp: '2026-12-06T00:01:00Z', turn_status: 'running' });
  const application = createResponseRefinementApplication({
    now: () => 0,
    conversationStore: {
      async getConversation() { reads += 1; return structuredClone(reads === 1 ? conversation : stale); },
      async addRefinedCandidate() { calls.push('save'); throw new Error('must not save'); },
    },
    getCompletionConfig: async () => config,
    sendCompletion: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'Revised' } }] }),
    createPreviewId: () => '12345678-90ab-cdef-1234-567890abcdef',
  });
  await assert.rejects(application.preview({
    projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer',
    refinementPrompt: 'Make concise.',
  }), { code: 'REFINEMENT_SOURCE_STALE' });
  assert.deepEqual(calls, []);
});

test('保存前の再読取り中に取り消した改訂は保存しない', async () => {
  let reads = 0, saves = 0, entered, release;
  const reading = new Promise((resolve) => { entered = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const { application } = createHarness({ conversationStore: {
    async getConversation() {
      if (++reads === 3) { entered(); await gate; }
      return structuredClone(conversation);
    },
    async addRefinedCandidate() { saves++; return conversation; },
    async setCandidateSnapshot() {},
  } });
  const preview = await application.preview({ projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer', refinementPrompt: 'Concise' });
  const accepting = application.accept(preview);
  await reading;
  assert.equal(application.cancel(preview), true);
  release();
  await assert.rejects(accepting, { code: 'REFINEMENT_PREVIEW_INVALID' });
  assert.equal(saves, 0);
});

test('保存開始後の取消は成功と報告せず保存を完了する', async () => {
  let entered, release;
  const saving = new Promise((resolve) => { entered = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const { application } = createHarness({ conversationStore: {
    async getConversation() { return structuredClone(conversation); },
    async addRefinedCandidate() { entered(); await gate; return structuredClone(conversation); },
  }, captureSnapshot: undefined });
  const preview = await application.preview({ projectName: 'Demo', sessionId: 'session-a', entryIndex: 0,
    requestId: conversation.entries[0].entry_id, requestText: 'Question',
    sourceCandidateId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', sourceResponse: 'Answer', refinementPrompt: 'Concise' });
  const accepting = application.accept(preview);
  await saving;
  assert.equal(application.cancel(preview), false);
  release();
  await accepting;
  assert.equal(application.cancel(preview), false);
});
