import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelSettingTrial, describeModelSettingTrial } from '../../src/application/model-setting-trial.js';

const config = () => ({ api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
  model_id: 'local', protocol: 'koboldcpp', override: { max_tokens: 2048, context_size: 8192, temperature: 1, stop: [] } });

function fixture(options = {}) {
  let time = 0;
  const calls = [];
  const run = createModelSettingTrial({ getConfig: config, authorize: () => true,
    observe: () => ({ ram: { free_bytes: 1024 } }), now: () => time,
    complete: async (settings, request) => {
      calls.push({ settings, request }); time += calls.length === 1 ? 100 : 80;
      return { choices: [{ message: { content: '{"answer":43}' } }] };
    }, ...options });
  return { run, calls };
}

test('trial compares identical tasks and budgets without saving changes', async () => {
  const { run, calls } = fixture();
  const result = await run({ temperature: 0.5 });
  assert.equal(result.source, 'synthetic');
  assert.equal(result.status, 'candidate');
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].request.messages, calls[1].request.messages);
  assert.equal(calls[0].request.max_tokens, calls[1].request.max_tokens);
  assert.equal(calls[0].request.temperature, 1);
  assert.equal(calls[1].request.temperature, 0.5);
  assert.deepEqual(calls[1].settings.override, config().override);
});

test('denial, changed configuration and cancellation cause no completion', async () => {
  for (const options of [{ authorize: () => false }, { getConfig: (() => {
    let count = 0; return () => ({ ...config(), model_id: String(++count) });
  })() }]) {
    const { run, calls } = fixture(options);
    await assert.rejects(run({ temperature: 0.5 }));
    assert.equal(calls.length, 0);
  }
  const controller = new AbortController(); controller.abort();
  const { run, calls } = fixture();
  await assert.rejects(run({ temperature: 0.5 }, { signal: controller.signal }));
  assert.equal(calls.length, 0);
  assert.throws(() => describeModelSettingTrial({ ...config(), api_server: 'https://example.com' }));
});

test('missing resources and failed quality never produce an adoptable candidate', async () => {
  for (const options of [{ observe: () => ({}) }, { complete: async () => ({ choices: [] }) }]) {
    const result = await fixture(options).run({ temperature: 0.5 });
    assert.equal(result.status, 'not_adopted');
    assert.equal(result.candidate, undefined);
  }
});

test('failed and invalid trials release the running guard', async () => {
  const { run } = fixture({ complete: async () => { throw new Error('offline'); } });
  await assert.rejects(run({ context_size: 4096 }));
  await assert.rejects(run({ temperature: 0.5 }), /offline/u);
  await assert.rejects(run({ temperature: 0.5 }), /offline/u);
});

test('設定比較は単独 JSON フェンスを採点し、説明付き応答を拒否する', async () => {
  for (const [content, quality] of [['\x60\x60\x60json\n{"answer":43}\n\x60\x60\x60', 1],
    ['Explanation: {"answer":43}', 0], ['\x60\x60\x60json\n{"answer":43}', 0]]) {
    const { run } = fixture({ complete: async () => ({ choices: [{ message: { content } }] }) });
    const result = await run({ temperature: 0.5 });
    assert.equal(result.original.quality, quality);
    assert.equal(result.proposed.quality, quality);
  }
});
