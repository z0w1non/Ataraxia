import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalModelAvailabilityAdapter } from '../../src/platform/local-model-availability-adapter.js';

const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });

test('接続確認は生成せず、ロード済みモデルと選択モデルを確認する', async () => {
  const calls = [];
  let response = { result: 'model.gguf' };
  const check = createLocalModelAvailabilityAdapter({ fetchImpl: async (url, options) => {
    calls.push([url.pathname, options.method, options.redirect]); return json(response);
  } });
  const config = { api_server: 'http://localhost:5001', protocol: 'koboldcpp' };
  assert.equal(await check(config), true);
  response = { result: 'koboldcpp/protected-model' };
  assert.equal(await check(config), false);
  response = { data: [{ id: 'other' }] };
  assert.equal(await check({ ...config, protocol: 'openai-chat-completions', model_id: 'selected' }), false);
  response = { data: [{ id: 'selected' }] };
  assert.equal(await check({ ...config, protocol: 'openai-chat-completions', model_id: 'selected' }), true);
  assert.deepEqual(calls.map(call => call[0]), ['/api/v1/model', '/api/v1/model', '/v1/models', '/v1/models']);
  assert.ok(calls.every(([, method, redirect]) => method === 'GET' && redirect === 'error'));
  assert.equal(await createLocalModelAvailabilityAdapter({ fetchImpl: async () => { throw Error('offline'); } })(config), false);
  const count = calls.length;
  assert.equal(await check({ ...config, api_server: 'http://example.com:5001' }), false);
  assert.equal(calls.length, count);
});

