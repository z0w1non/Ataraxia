import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationApplication } from '../../src/application/conversation-application.js';

test('conversation application delegates reads and writes without exposing storage paths', async () => {
  const calls = [];
  const store = {
    async getConversation(project, session) {
      calls.push(['get', project, session]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [],
        import_metadata: { source_format: 'claude_export_json', source_conversation_id: 'external-id' },
        path: 'C:/private/conversation.json' };
    },
    async addRequest(project, session, body, options) {
      calls.push(['add', project, session, body, options]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ kind: 'user_query', body }] };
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
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ kind, body, included_in_context: included }] };
    },
    async addAssistantReport(project, session, request, body, result) {
      calls.push(['report', project, session, request, body, result]);
      return { schema_version: 1, artifact_type: 'conversation', entries: [{ kind: 'assistant_report', body }] };
    },
  };
  const application = createConversationApplication(store);
  assert.deepEqual(await application.getConversation('Demo', 'session-a'), {
    schema_version: 1, artifact_type: 'conversation', entries: [],
    import_metadata: { source_format: 'claude_export_json', source_conversation_id: 'external-id' },
  });
  assert.deepEqual(await application.addRequest('Demo', 'session-a', 'Please help'), {
    schema_version: 1, artifact_type: 'conversation', entries: [{ kind: 'user_query', body: 'Please help' }],
  });
  assert.deepEqual(calls, [['get', 'Demo', 'session-a'], ['add', 'Demo', 'session-a', 'Please help', undefined]]);
  await application.setCandidateFavorite('Demo', 'session-a', 'request-id', 'candidate-id', true);
  assert.deepEqual(calls.at(-1), ['favorite', 'Demo', 'session-a', 'request-id', 'candidate-id', true]);
  await application.setCandidateSnapshot('Demo', 'session-a', 'request-id', 'candidate-id', 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', 1);
  assert.deepEqual(calls.at(-1), ['snapshot', 'Demo', 'session-a', 'request-id', 'candidate-id', 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', 1]);
  assert.deepEqual(await application.setEntryVisibility('Demo', 'session-a', 0, 'user_query', 'Please help', false), {
    schema_version: 1, artifact_type: 'conversation', entries: [{ kind: 'user_query', body: 'Please help', included_in_context: false }],
  });
  assert.deepEqual(calls.at(-1), ['visibility', 'Demo', 'session-a', 0, 'user_query', 'Please help', false]);
});

test('conversation visibility changes hold the shared session lock and release it after failure', async () => {
  const calls = [];
  const registry = new Set();
  const store = {
    async getConversation() { return { artifact_type: 'conversation', entries: [] }; },
    async addRequest() { return { artifact_type: 'conversation', entries: [] }; },
    async updateRequestStatus() { return { artifact_type: 'conversation', entries: [] }; },
    async setCandidateFavorite() { return { artifact_type: 'conversation', entries: [] }; },
    async setCandidateSnapshot() { return { artifact_type: 'conversation', entries: [] }; },
    async addAssistantReport() { return { artifact_type: 'conversation', entries: [] }; },
    async setEntryVisibility(...args) { calls.push(['write', ...args]); return { artifact_type: 'conversation', entries: [] }; },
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
  registry.add('demo\0session-a');
  await assert.rejects(application.setEntryVisibility('Demo', 'session-a', 0, 'user_query', 'Request', true),
    { code: 'WORKFLOW_ALREADY_RUNNING' });
  assert.equal(calls.length, 3);
});

test('conversation application rejects an incomplete store at composition time', () => {
  assert.throws(() => createConversationApplication({}), /conversation store/i);
});
