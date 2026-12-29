import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppChatTemplatePreparation } from '../../src/platform/koboldcpp-chat-template.js';
import { createCompletionHttpAdapter } from '../../src/platform/completion-http-adapter.js';
import { createLocalModelTokenCountAdapter } from '../../src/platform/local-model-token-count-adapter.js';

const config = { protocol: 'koboldcpp', api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions' };
const request = { messages: [{ role: 'system', content: 'Instruction' }, { role: 'user', content: 'Question' }],
  chat_template_kwargs: { enable_thinking: false } };
const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });

test('systemを無視するローカルモデルだけ交互形式に変換し、識別子単位で再利用する', async () => {
  let model = 'first', probes = 0;
  const prepare = createKoboldCppChatTemplatePreparation({ fetchImpl: async (url, options) => {
    if (url.endsWith('/api/v1/model')) return json({ result: model });
    probes++;
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(body.max_tokens, 1);
    return json({ usage: { prompt_tokens: model === 'first' ? 10 : body.messages[0].content.length } });
  } });
  const folded = await prepare(config, request);
  assert.deepEqual(folded.messages.map(message => message.role), ['user']);
  assert.match(folded.messages[0].content, /Instruction[\s\S]*Question/u);
  await prepare(config, request);
  assert.equal(probes, 2);
  model = 'second';
  assert.deepEqual(await prepare(config, request), request);
  assert.equal(probes, 4);
});

test('非対応または不明な接続では元の契約を保持し、外部へ検査を送らない', async () => {
  let calls = 0;
  const prepare = createKoboldCppChatTemplatePreparation({ fetchImpl: async () => { calls++; return json({}); } });
  assert.deepEqual(await prepare({ ...config, api_server: 'https://example.com' }, request), request);
  assert.deepEqual(await prepare({ ...config, protocol: 'openai-chat-completions' }, request), request);
  assert.equal(calls, 0);
  assert.deepEqual(await prepare(config, request), request);
  assert.equal(calls, 1);
});

test('実際の送信では判定した形式を使用し、取消は検査中にも伝播する', async () => {
  const bodies = [];
  const send = createCompletionHttpAdapter({ fetchImpl: async (url, options) => {
    if (url.endsWith('/api/v1/model')) return json({ result: 'local' });
    const body = JSON.parse(options.body); bodies.push(body);
    if (body.max_tokens === 1) return json({ usage: { prompt_tokens: 10 } });
    return json({ choices: [{ message: { content: 'answer' } }] });
  } });
  await send(config, request);
  assert.equal(bodies.length, 3);
  assert.deepEqual(bodies[2].messages.map(message => message.role), ['user']);
  const controller = new AbortController();
  const prepare = createKoboldCppChatTemplatePreparation({ fetchImpl: async () => {
    controller.abort(new DOMException('Canceled', 'AbortError'));
    throw controller.signal.reason;
  } });
  await assert.rejects(prepare(config, request, { signal: controller.signal }), { name: 'AbortError' });
});

test('予算計算にも生成時と同じ会話形式を使用する', async () => {
  let counted;
  const count = createLocalModelTokenCountAdapter({ fetchImpl: async (url, options) => {
    if (url.endsWith('/api/v1/model')) return json({ result: 'local' });
    if (url.endsWith('/v1/chat/completions')) return json({ usage: { prompt_tokens: 10 } });
    counted = JSON.parse(options.body); return json({ value: 42 });
  } });
  assert.equal(await count(config, request.messages), 42);
  assert.deepEqual(counted.messages.map(message => message.role), ['user']);
  assert.match(counted.messages[0].content, /Instruction[\s\S]*Question/u);
});
