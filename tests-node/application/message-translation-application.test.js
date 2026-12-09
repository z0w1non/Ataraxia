import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessageTranslationApplication } from '../../src/application/message-translation-application.js';

const config = { api_server: 'http://localhost:1234', generate_path: '/v1/chat/completions', protocol: 'openai-chat-completions', model_id: 'local/translator' };

test('translates only through the selected local completion port and returns a read-only result', async () => {
  const requests = [];
  const app = createMessageTranslationApplication({
    getCompletionConfig: async () => config,
    sendCompletion: async (...args) => {
      requests.push(args);
      return { choices: [{ finish_reason: 'stop', message: { content: '翻訳文' } }] };
    },
  });
  const result = await app.translate('Hello', 'Japanese');
  assert.deepEqual(result, { source: 'Hello', target_language: 'Japanese', translation: '翻訳文' });
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], config);
  assert.equal(requests[0][1].messages[1].content.endsWith('Hello'), true);
  assert.equal(requests[0][2].signal.aborted, false);
  assert.equal(Object.isFrozen(result), true);
});

test('rejects invalid input before resolving config or sending completion', async () => {
  let configReads = 0;
  let sends = 0;
  const app = createMessageTranslationApplication({
    getCompletionConfig: async () => { configReads += 1; return config; },
    sendCompletion: async () => { sends += 1; return {}; },
  });
  await assert.rejects(app.translate('x'.repeat(12001), 'English'));
  assert.equal(configReads, 0);
  assert.equal(sends, 0);
});

test('cancels active model requests and prevents canceled results from being returned', async () => {
  let requestSignal;
  const app = createMessageTranslationApplication({
    getCompletionConfig: async () => config,
    sendCompletion: (_config, _request, { signal }) => new Promise((resolve, reject) => {
      requestSignal = signal;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  const pending = app.translate('Hello', 'Japanese');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(requestSignal.aborted, false);
  app.cancelAll();
  await assert.rejects(pending);
  assert.equal(requestSignal.aborted, true);
  app.dispose();
});
