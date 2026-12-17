import test from 'node:test';
import assert from 'node:assert/strict';
import { createFollowUpSuggestionsApplication } from '../../src/application/follow-up-suggestions-application.js';

const config = { api_server: 'http://localhost:5001', generate_path: '/v1/chat/completions', protocol: 'koboldcpp' };

test('Applicationは現在のlocal profileを解決し、検証済み候補だけを返す', async () => {
  let captured;
  const app = createFollowUpSuggestionsApplication({ now: () => 0, getCompletionConfig: async () => config,
    sendCompletion: async (resolved, request, options) => {
      captured = { resolved, request, options };
      return { choices: [{ finish_reason: 'stop', message: { content: '["次の質問"]' } }] };
    } });
  const result = await app.suggest('質問', '回答');
  assert.deepEqual({ ...result, elapsed_ms: 0 }, { suggestions: ['次の質問'], elapsed_ms: 0, model_id: '', protocol: 'koboldcpp' });
  assert.ok(Number.isSafeInteger(result.elapsed_ms) && result.elapsed_ms >= 0);
  assert.equal(captured.resolved, config);
  assert.ok(captured.options.signal instanceof AbortSignal);
});

test('Applicationはtransport前にremote profileを拒否し、signalで要求を中断する', async () => {
  let calls = 0;
  const remote = createFollowUpSuggestionsApplication({ now: () => 0, getCompletionConfig: async () => ({ ...config, api_server: 'http://remote.test' }),
    sendCompletion: async () => { calls += 1; } });
  await assert.rejects(remote.suggest('質問', '回答'), /loopback|ループバック/i);
  assert.equal(calls, 0);

  const cancellable = createFollowUpSuggestionsApplication({ now: () => 0, getCompletionConfig: async () => config,
    sendCompletion: (_config, _request, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }) });
  const controller = new AbortController();
  const operation = cancellable.suggest('質問', '回答', { signal: controller.signal });
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort(new DOMException('Canceled', 'AbortError'));
  await assert.rejects(operation, { name: 'AbortError' });
  cancellable.dispose();
});
