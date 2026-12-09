import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptAutocompleteApplication } from '../../src/application/prompt-autocomplete-application.js';

const config = { api_server: 'http://localhost:5001', generate_path: '/v1/chat/completions',
  protocol: 'koboldcpp', request_parameters: { max_tokens: 64 }, thinking_enabled: false };

test('application resolves the current local profile and returns only a validated completion', async () => {
  let captured;
  const app = createPromptAutocompleteApplication({ getCompletionConfig: async () => config,
    sendCompletion: async (resolved, request, options) => {
      captured = { resolved, request, options };
      return { choices: [{ finish_reason: 'stop', message: { content: ' continuation' } }] };
    } });
  assert.deepEqual(await app.suggest('draft'), { draft: 'draft', completion: ' continuation', model_id: '', protocol: 'koboldcpp' });
  assert.equal(captured.resolved, config);
  assert.equal(captured.request.max_tokens, 64);
  assert.ok(captured.options.signal instanceof AbortSignal);
});

test('application rejects unsupported remote configuration before transport and supports cancellation', async () => {
  let calls = 0;
  const app = createPromptAutocompleteApplication({ getCompletionConfig: async () => ({ ...config, api_server: 'http://remote.test' }),
    sendCompletion: async () => { calls += 1; } });
  await assert.rejects(app.suggest('draft'), /loopback|ループバック/i);
  assert.equal(calls, 0);

  let observeSignal;
  const cancellable = createPromptAutocompleteApplication({ getCompletionConfig: async () => config,
    sendCompletion: (_config, _request, { signal }) => new Promise((resolve, reject) => {
      observeSignal = signal;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }) });
  const controller = new AbortController();
  const operation = cancellable.suggest('draft', { signal: controller.signal });
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort(new DOMException('Canceled', 'AbortError'));
  await assert.rejects(operation, { name: 'AbortError' });
  assert.equal(observeSignal.aborted, true);
});
