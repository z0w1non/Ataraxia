import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelatedConversationSearchApplication } from '../../src/application/related-conversation-search-application.js';

function setup({ profile = { host: '127.0.0.1', port: 5001, embedding_model_id: 'embed-local' }, conversation,
  vectors = [[1, 0], [0.8, 0.2]], failEmbed } = {}) {
  const calls = [];
  const application = createRelatedConversationSearchApplication({
    conversationApplication: { async getConversation(projectName, sessionId) { calls.push(['read', projectName, sessionId]); return conversation ?? {
      entries: [{ kind: 'user_query', body: 'Restore a checkpoint', timestamp: '2026-01-01T00:00:00Z' }],
    }; } },
    async getEmbeddingProfile() { calls.push(['profile']); return profile; },
    async embedTexts(receivedProfile, texts) { calls.push(['embed', receivedProfile, texts]); if (failEmbed) throw failEmbed; return vectors; },
  });
  return { application, calls };
}

test('searches saved conversation through the selected local embedding profile without writes or agent execution', async () => {
  const { application, calls } = setup();
  const result = await application.search({ projectName: 'Research', sessionId: 'session-a', query: 'Find checkpoint' });
  assert.equal(result.status, 'completed');
  assert.equal(result.results[0].entry_index, 0);
  assert.deepEqual(calls.map(([kind]) => kind), ['read', 'profile', 'embed']);
  assert.deepEqual(calls[2][2], ['Find checkpoint', 'Restore a checkpoint']);
});

test('does not call embeddings when the active profile is unavailable or history has no visible entries', async () => {
  const unavailable = setup({ profile: null });
  assert.deepEqual(await unavailable.application.search({ projectName: 'P', sessionId: 'S', query: 'query' }),
    { status: 'embedding-unavailable', results: [] });
  assert.equal(unavailable.calls.some(([kind]) => kind === 'embed'), false);
  const empty = setup({ conversation: { entries: [{ kind: 'role_result', body: 'hidden' }] } });
  assert.deepEqual(await empty.application.search({ projectName: 'P', sessionId: 'S', query: 'query' }),
    { status: 'completed', results: [] });
  assert.equal(empty.calls.some(([kind]) => kind === 'embed'), false);
});

test('rejects empty or malformed identity and propagates dependency failure without writing state', async () => {
  const { application, calls } = setup({ failEmbed: new Error('offline') });
  await assert.rejects(application.search({ projectName: 'P', sessionId: 'S', query: 'query' }), /offline/u);
  await assert.rejects(application.search({ projectName: '', sessionId: 'S', query: 'query' }), /identity/u);
  assert.equal(calls.some(([kind]) => kind === 'write' || kind === 'run-agent'), false);
});

test('passes caller cancellation to embedding and does not rank results after cancellation', async () => {
  const controller = new AbortController();
  let receivedSignal;
  const application = createRelatedConversationSearchApplication({
    conversationApplication: { async getConversation() { return { entries: [{ kind: 'user_query', body: 'saved query' }] }; } },
    async getEmbeddingProfile() { return { host: '127.0.0.1', port: 5001, embedding_model_id: 'embed-local' }; },
    async embedTexts(_profile, _texts, { signal }) {
      receivedSignal = signal;
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  });
  const pending = application.search({ projectName: 'P', sessionId: 'S', query: 'query', signal: controller.signal });
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort(new DOMException('Search cancelled.', 'AbortError'));
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(receivedSignal, controller.signal);
});
