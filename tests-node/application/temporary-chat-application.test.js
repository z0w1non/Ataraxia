import test from 'node:test';
import assert from 'node:assert/strict';
import { createTemporaryChatApplication } from '../../src/application/temporary-chat-application.js';

const config = { api_server: 'http://localhost:5001', generate_path: '/v1/chat/completions', protocol: 'openai-chat-completions', model_id: 'local/chat' };

test('completes successive volatile turns and uses only earlier complete turns as context', async () => {
  const requests = [];
  const app = createTemporaryChatApplication({
    getCompletionConfig: async () => config,
    sendCompletion: async (_config, request) => {
      requests.push(request);
      return { choices: [{ finish_reason: 'stop', message: { content: `Answer ${requests.length}` } }] };
    },
  });
  const first = await app.turn({ schema_version: 1, messages: [] }, 'First question');
  const second = await app.turn(first.state, 'Follow-up');
  assert.equal(first.status, 'complete');
  assert.equal(second.status, 'complete');
  assert.deepEqual(second.state.messages.map(({ role, content }) => [role, content]), [
    ['user', 'First question'], ['assistant', 'Answer 1'], ['user', 'Follow-up'], ['assistant', 'Answer 2'],
  ]);
  assert.equal(requests[1].messages.at(-2).content, 'Answer 1');
  assert.equal(Object.hasOwn(second, 'storage_path'), false);
});

test('leaves volatile state unchanged after model or response failure', async () => {
  const state = { schema_version: 1, messages: [{ role: 'user', content: 'Old question' }, { role: 'assistant', content: 'Old answer' }] };
  const app = createTemporaryChatApplication({
    getCompletionConfig: async () => config,
    sendCompletion: async () => { throw new Error('private transport detail'); },
  });
  const result = await app.turn(state, 'Retryable request');
  assert.equal(result.status, 'failed');
  assert.equal(result.error, 'The local chat response could not be completed.');
  assert.deepEqual(result.state, state);
  assert.deepEqual(state.messages.map(({ content }) => content), ['Old question', 'Old answer']);
});

test('rejects invalid input before resolving configuration or sending a request', async () => {
  let reads = 0;
  let sends = 0;
  const app = createTemporaryChatApplication({
    getCompletionConfig: async () => { reads += 1; return config; },
    sendCompletion: async () => { sends += 1; return {}; },
  });
  await assert.rejects(app.turn({ schema_version: 1, messages: [] }, 'x'.repeat(60001)));
  assert.equal(reads, 0);
  assert.equal(sends, 0);
});

test('aborts an active local request without committing the user request', async () => {
  let requestSignal;
  const app = createTemporaryChatApplication({
    getCompletionConfig: async () => config,
    sendCompletion: (_config, _request, { signal }) => new Promise((_resolve, reject) => {
      requestSignal = signal;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  const state = { schema_version: 1, messages: [] };
  const pending = app.turn(state, 'Do not commit while canceled.');
  await new Promise((resolve) => setImmediate(resolve));
  app.cancelAll();
  const result = await pending;
  assert.equal(result.status, 'cancelled');
  assert.deepEqual(result.state, state);
  assert.equal(requestSignal.aborted, true);
  app.dispose();
  await assert.rejects(app.turn(state, 'Closed app.'));
});
