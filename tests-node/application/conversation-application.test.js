import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationApplication } from '../../src/application/conversation-application.js';

test('会話の読取りと保存は同名セッションもプロジェクトとIDの組で配送する', async () => {
  const calls = [];
  const view = { schema_version: 1, artifact_type: 'conversation', entries: [] };
  const application = createConversationApplication({
    async getConversation(project, session) { calls.push(['read', project, session]); return view; },
    async addRequest(project, session, body) { calls.push(['write', project, session, body]); return view; },
    async updateRequestStatus() {}, async setCandidateFavorite() {}, async setCandidateSnapshot() {},
    async addAssistantReport() {}, async setEntryVisibility() {}, async setUserQuery() {},
  });
  await application.getConversation('Alpha', 'same');
  await application.getConversation('Beta', 'same');
  await application.addRequest('Alpha', 'other', 'synthetic');
  await application.addRequest('Beta', 'same', 'synthetic');
  assert.deepEqual(calls, [
    ['read', 'Alpha', 'same'], ['read', 'Beta', 'same'],
    ['write', 'Alpha', 'other', 'synthetic'], ['write', 'Beta', 'same', 'synthetic'],
  ]);
});

test('conversation application delegates reads and writes without exposing storage paths', async () => {
  const calls = [];
  const store = {
    async getConversation(project, session) {
      calls.push(['get', project, session]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [],
        import_metadata: { source_format: 'claude_export_json', source_conversation_id: 'external-id' },
        path: 'C:/private/conversation.json' };
    },
    async restoreConversation(project, session, conversation) {
      calls.push(['restore-conversation', project, session, conversation]);
      return conversation;
    },
    async addRequest(project, session, body, options) {
      calls.push(['add', project, session, body, options]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: '440f7c72-3c66-4d88-8b0a-1fe96e68d190', kind: 'user_query', body }] };
    },
    async updateRequestStatus(project, session, request, status, options) {
      calls.push(['status', project, session, request, status, options]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [] };
    },
    async setCandidateFavorite(project, session, request, candidateId, isFavorite) {
      calls.push(['favorite', project, session, request, candidateId, isFavorite]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [] };
    },
    async setCandidateSnapshot(project, session, request, candidateId, manifestName, revision) {
      calls.push(['snapshot', project, session, request, candidateId, manifestName, revision]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [] };
    },
    async setEntryVisibility(project, session, index, kind, body, included) {
      calls.push(['visibility', project, session, index, kind, body, included]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: 'e4d84ac6-25a4-42ea-8fe5-c6490c292315', kind, body, included_in_context: included }] };
    },
    async setUserQuery(project, session, index, expectedBody, body) {
      calls.push(['edit-query', project, session, index, expectedBody, body]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: '516cb313-fde5-4980-8c43-51c4fc8a6075', kind: 'user_query', body }] };
    },
    async addAssistantReport(project, session, request, body, result) {
      calls.push(['report', project, session, request, body, result]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: 'da59e80b-fd8e-432c-8bc3-146eb44b2b57', kind: 'assistant_report', body }] };
    },
  };
  const application = createConversationApplication(store);
  assert.deepEqual(await application.getConversation('Demo', 'session-a'), {
    schema_version: 1, artifact_type: 'conversation', entries: [],
    import_metadata: { source_format: 'claude_export_json', source_conversation_id: 'external-id' },
  });
  assert.deepEqual(await application.addRequest('Demo', 'session-a', 'Please help'), {
    schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: '440f7c72-3c66-4d88-8b0a-1fe96e68d190', kind: 'user_query', body: 'Please help' }],
  });
  assert.deepEqual(calls, [['get', 'Demo', 'session-a'], ['add', 'Demo', 'session-a', 'Please help', undefined]]);
  await application.setCandidateFavorite('Demo', 'session-a', 'request-id', 'candidate-id', true);
  assert.deepEqual(calls.at(-1), ['favorite', 'Demo', 'session-a', 'request-id', 'candidate-id', true]);
  await application.setCandidateSnapshot('Demo', 'session-a', 'request-id', 'candidate-id', 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', 1);
  assert.deepEqual(calls.at(-1), ['snapshot', 'Demo', 'session-a', 'request-id', 'candidate-id', 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', 1]);
  assert.deepEqual(await application.setEntryVisibility('Demo', 'session-a', 0, 'user_query', 'Please help', false), {
    schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: 'e4d84ac6-25a4-42ea-8fe5-c6490c292315', kind: 'user_query', body: 'Please help', included_in_context: false }],
  });
  assert.deepEqual(calls.at(-1), ['visibility', 'Demo', 'session-a', 0, 'user_query', 'Please help', false]);
  assert.deepEqual(await application.setUserQuery('Demo', 'session-a', 0, 'Please help', 'Corrected'), {
    schema_version: 1, artifact_type: 'conversation', entries: [{ entry_id: '516cb313-fde5-4980-8c43-51c4fc8a6075', kind: 'user_query', body: 'Corrected' }],
  });
  assert.deepEqual(calls.at(-1), ['edit-query', 'Demo', 'session-a', 0, 'Please help', 'Corrected']);
  const previous = { schema_version: 1, artifact_type: 'conversation', entries: [] };
  assert.deepEqual(await application.restoreConversation('Demo', 'session-a', previous), previous);
  assert.deepEqual(calls.at(-1), ['restore-conversation', 'Demo', 'session-a', previous]);
});

test('conversation visibility changes hold the shared session lock and release it after failure', async () => {
  const calls = [];
  const registry = new Set();
  const store = {
    async getConversation() { return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    async addRequest() { return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    async updateRequestStatus() { return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    async setCandidateFavorite() { return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    async setCandidateSnapshot() { return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    async addAssistantReport() { return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    async setEntryVisibility(...args) { calls.push(['write', ...args]); return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    async setUserQuery(...args) { calls.push(['edit-query', ...args]); return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
  };
  const application = createConversationApplication(store, {
    activeSessionRegistry: registry,
    acquireSessionExecutionLock: async (session) => {
      calls.push(['acquire', session]);
      return async () => calls.push(['release']);
    },
  });
  await application.setEntryVisibility('Demo', 'session-a', 0, 'user_query', 'Request', false);
  assert.deepEqual(calls.map(([name]) => name), ['acquire', 'write', 'release']);
  assert.equal(registry.size, 0);
  await application.setUserQuery('Demo', 'session-a', 0, 'Request', 'Corrected');
  assert.deepEqual(calls.slice(3).map(([name]) => name), ['acquire', 'edit-query', 'release']);
  registry.add('demo\0session-a');
  await assert.rejects(application.setEntryVisibility('Demo', 'session-a', 0, 'user_query', 'Request', true),
    { code: 'WORKFLOW_ALREADY_RUNNING' });
  await assert.rejects(application.setUserQuery('Demo', 'session-a', 0, 'Request', 'Blocked'),
    { code: 'WORKFLOW_ALREADY_RUNNING' });
  assert.equal(calls.length, 6);
});

test('取り込み回答の選択は実行ロックを保持し、保存失敗時も解放する', async () => {
  const registry = new Set();
  const calls = [];
  const store = {
    getConversation() {}, addRequest() {}, updateRequestStatus() {}, setCandidateFavorite() {},
    setCandidateSnapshot() {}, setEntryVisibility() {}, setUserQuery() {}, addAssistantReport() {},
    async selectImportedCandidate(...args) {
      assert.ok(registry.has('demo\0session-a'));
      calls.push(args);
      throw new Error('write failed');
    },
  };
  const app = createConversationApplication(store, { activeSessionRegistry: registry,
    async acquireSessionExecutionLock(target) {
      calls.push(target);
      return async () => { calls.push('released'); };
    } });
  await assert.rejects(app.selectImportedCandidate('Demo', 'session-a', 1, 'entry', 'old', 'new'), /write failed/u);
  assert.deepEqual(calls, [{ projectName: 'Demo', sessionId: 'session-a' }, ['Demo', 'session-a', 1, 'entry', 'old', 'new'], 'released']);
  assert.equal(registry.size, 0);
  registry.add('demo\0session-a');
  await assert.rejects(app.selectImportedCandidate('Demo', 'session-a', 1, 'entry', 'old', 'new'),
    { code: 'WORKFLOW_ALREADY_RUNNING' });
  assert.equal(calls.length, 3);
});

test('conversation application rejects an incomplete store at composition time', () => {
  assert.throws(() => createConversationApplication({}), /conversation store/i);
});
