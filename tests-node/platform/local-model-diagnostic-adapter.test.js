import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalModelDiagnosticAdapter } from '../../src/platform/local-model-diagnostic-adapter.js';

const profile = {
  id: 'p1', name: 'Local', host: '127.0.0.1', port: 5001, protocol: 'koboldcpp',
  model_id: 'model-a', token_count_path: '/api/extra/tokencount',
  token_count_request_format: 'messages', token_count_response_field: 'value',
  embedding_model_id: '', embedding_path: '/v1/embeddings',
};

function jsonResponse(status, data) {
  return { status, ok: status >= 200 && status < 300,
    headers: new Headers({ 'content-type': 'application/json' }),
    text: async () => JSON.stringify(data) };
}

test('checks local model availability and tokenizer contract with bounded requests', async () => {
  const calls = [];
  const diagnose = createLocalModelDiagnosticAdapter({ fetchImpl: async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith('/v1/models')) return jsonResponse(200, { data: [{ id: 'model-a' }] });
    return jsonResponse(200, { value: 12 });
  }, timeoutMs: 1500 });
  assert.deepEqual(await diagnose(profile), {
    success: true, protocol: 'koboldcpp', model_count: 1, model_available: true,
    model_id: 'model-a', token_count: 12, embedding_model_id: '',
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'http://127.0.0.1:5001/v1/models');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.redirect, 'error');
  assert.equal(calls[1].url, 'http://127.0.0.1:5001/api/extra/tokencount');
  assert.deepEqual(JSON.parse(calls[1].options.body), { messages: [{ role: 'user', content: 'Ataraxia connection diagnostic' }] });
  assert.equal(calls[1].options.signal.aborted, false);
});

test('llama.cpp diagnostics use the same chat template and tokenizer as generation', async () => {
  const calls = [];
  const diagnose = createLocalModelDiagnosticAdapter({ fetchImpl: async (url, options) => {
    const path = new URL(url).pathname;
    calls.push([path, options.body && JSON.parse(options.body)]);
    if (path === '/v1/models') return jsonResponse(200, { data: [{ id: 'local' }] });
    if (path === '/apply-template') return jsonResponse(200, { prompt: 'formatted' });
    if (path === '/tokenize') return jsonResponse(200, { tokens: [1, 2] });
    throw new Error('Unexpected endpoint');
  } });
  const result = await diagnose({ ...profile, protocol: 'openai-chat-completions', model_id: 'local',
    token_count_path: '/tokenize', token_count_request_format: 'llama-cpp', token_count_response_field: 'tokens' });
  assert.equal(result.token_count, 2);
  assert.deepEqual(calls.map(([path]) => path), ['/v1/models', '/apply-template', '/tokenize']);
  assert.deepEqual(calls[2][1], { content: 'formatted', add_special: true, parse_special: true });
});

test('rejects a configured model absent from the local model list before tokenizer calls', async () => {
  let calls = 0;
  const diagnose = createLocalModelDiagnosticAdapter({ fetchImpl: async () => {
    calls += 1; return jsonResponse(200, { data: [{ id: 'other-model' }] });
  } });
  await assert.rejects(diagnose(profile), /configured model/i);
  assert.equal(calls, 1);
});

test('rejects a malformed models collection and nonnumeric configured token count before reporting readiness', async () => {
  let calls = 0;
  const malformedModels = createLocalModelDiagnosticAdapter({ fetchImpl: async () => {
    calls += 1;
    return jsonResponse(200, { models: [{ id: 'model-a' }] });
  } });
  await assert.rejects(malformedModels(profile), /invalid model list/u);
  assert.equal(calls, 1);

  calls = 0;
  const malformedCount = createLocalModelDiagnosticAdapter({ fetchImpl: async (url) => {
    calls += 1;
    return String(url).endsWith('/v1/models')
      ? jsonResponse(200, { data: [{ id: 'model-a' }] })
      : jsonResponse(200, { value: 'not-a-number' });
  } });
  await assert.rejects(malformedCount(profile), /invalid token count/u);
  assert.equal(calls, 2);
});

test('stops reading a streaming response when its byte limit is exceeded', async () => {
  let cancelled = false;
  const largeResponse = () => ({ status: 200, ok: true,
    headers: new Headers({ 'content-type': 'application/json' }),
    body: new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode(`{"data":[{"id":"model-a"}],"extra":"${'x'.repeat(2048)}"}`)); },
      cancel() { cancelled = true; },
    }),
  });
  const diagnose = createLocalModelDiagnosticAdapter({ maxResponseBytes: 1024,
    fetchImpl: async () => largeResponse() });
  await assert.rejects(diagnose(profile), /size limit/i);
  assert.equal(cancelled, true);
});

test('rejects remote hosts and invalid or excessive diagnostic responses', async () => {
  const diagnose = createLocalModelDiagnosticAdapter({ fetchImpl: async () => jsonResponse(200, { data: [{ id: 'model-a' }] }) });
  await assert.rejects(diagnose({ ...profile, host: 'example.com' }), /loopback/i);
  await assert.rejects(diagnose({ ...profile, token_count_response_field: 'text' }), /token/i);
  const badCount = createLocalModelDiagnosticAdapter({ fetchImpl: async (url) => String(url).endsWith('/v1/models')
    ? jsonResponse(200, { data: [{ id: 'model-a' }] }) : jsonResponse(200, { value: -1 }) });
  await assert.rejects(badCount(profile), /token count/i);
  const tooLarge = createLocalModelDiagnosticAdapter({ maxResponseBytes: 1024, fetchImpl: async () => ({ status: 200, ok: true,
    headers: new Headers({ 'content-type': 'application/json', 'content-length': '1000' }),
    text: async () => JSON.stringify({ data: 'x'.repeat(2000) }) }) });
  await assert.rejects(tooLarge(profile), /size limit/i);
});

test('tests optional embeddings and delegates LM Studio tokenization through its injected SDK port', async () => {
  const calls = [];
  const diagnose = createLocalModelDiagnosticAdapter({
    tokenizeWithSdk: async (candidate, messages, timeout) => {
      calls.push(['sdk', candidate.model_id, messages[0].content, timeout]); return 9;
    },
    fetchImpl: async (url, options) => {
      calls.push([String(url), options.method, options.body]);
      if (String(url).endsWith('/v1/models')) return jsonResponse(200, { data: [{ id: 'model-a' }] });
      if (String(url).endsWith('/v1/embeddings')) return jsonResponse(200, {
        data: [{ index: 0, embedding: [0.25, -1] }],
      });
      throw new Error('unexpected network request');
    },
  });
  const candidate = { ...profile, protocol: 'openai-chat-completions', token_count_request_format: 'lmstudio-sdk',
    token_count_response_field: 'count', embedding_model_id: 'embed-a' };
  const result = await diagnose(candidate);
  assert.equal(result.token_count, 9);
  assert.equal(result.embedding_model_id, 'embed-a');
  assert.equal(calls[0][0], 'http://127.0.0.1:5001/v1/models');
  assert.deepEqual(calls[1], ['sdk', 'model-a', 'Ataraxia connection diagnostic', 60000]);
  assert.equal(calls[2][0], 'http://127.0.0.1:5001/v1/embeddings');
  assert.deepEqual(JSON.parse(calls[2][2]), {
    model: 'embed-a', input: ['Ataraxia local embedding connection diagnostic'],
  });

  const missingSdk = createLocalModelDiagnosticAdapter({ fetchImpl: async () => jsonResponse(200, { data: [{ id: 'model-a' }] }) });
  await assert.rejects(missingSdk(candidate), /SDK adapter/i);
});
