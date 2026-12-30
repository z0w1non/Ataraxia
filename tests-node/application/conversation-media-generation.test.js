import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationGenerationClassifier, createConversationMediaGeneration } from '../../src/application/conversation-media-generation.js';

const ref = (kind, n) => ({ kind, id: '12345678-1234-4234-8234-' + String(n).padStart(12, '0'), sha256: 'a'.repeat(64) });
const input = { request: '背景を設定し、その背景から動画を作って', project: 'project', session: 'session-test' };
const intent = { visual: true, media: true, onlyGeneration: true, requiresControl: false, requiresReference: true,
  backgroundScopes: ['session'], mediaTypes: ['video'] };

test('自然文の生成意図を構造化し、質問を生成から除外できる', async () => {
  const classify = createConversationGenerationClassifier({ getConfig: async () => ({}),
    complete: async (_config, body) => {
      assert.match(body.messages[1].content, /背景/u);
      return { choices: [{ message: { content: JSON.stringify(intent) } }] };
    } });
  assert.deepEqual(await classify(input.request), intent);
  const invalid = createConversationGenerationClassifier({ getConfig: async () => ({}),
    complete: async () => ({ choices: [{ message: { content: '{"visual":true}' } }] }) });
  await assert.rejects(invalid('質問'));
});

function fixture({ classification = intent, media, failVisual = false } = {}) {
  const calls = [];
  const visual = Object.assign(async () => {
    calls.push('visual');
    return [{ kind: 'background', name: '背景', status: failVisual ? 'failed' : 'applied', reference: ref('image', 1) }];
  }, { prepare: async () => ({ items: [{ kind: 'background', name: '背景' }] }) });
  const agent = {
    proposePlan: async () => media ?? [{ name: '動画', request: { type: 'video', settings: {} },
      bindings: [{ field: 'video.image', visual: 0 }] }],
    run: async request => { calls.push(request); return ref('video', 2); },
    runQuality: async request => { calls.push(request); return { reference: ref('image', 3), status: 'accepted' }; }
  };
  const service = createConversationMediaGeneration({ classify: async () => classification, visual, agent,
    createPoseReference: async () => ref('image', 4), authorize: async () => true });
  return { service, calls };
}

test('背景の設定とその生成物を使う動画を一度の依頼で実行する', async () => {
  const { service, calls } = fixture();
  const plan = await service.prepare(input);
  assert.equal(plan.onlyVisual, true);
  const results = await service({ ...input, plan });
  assert.equal(calls[0], 'visual');
  assert.deepEqual(calls[1].settings.image, ref('image', 1));
  assert.deepEqual(results.map(item => item.status), ['applied', 'generated']);
});

test('失敗した参照を使う後続生成は実行しない', async () => {
  const { service, calls } = fixture({ failVisual: true });
  const plan = await service.prepare(input);
  const results = await service({ ...input, plan });
  assert.deepEqual(calls, ['visual']);
  assert.deepEqual(results.map(item => item.status), ['failed', 'failed']);
});

test('質問、未充足の計画、取消を処理する', async () => {
  const none = fixture({ classification: { ...intent, visual: false, media: false, mediaTypes: [] } });
  assert.deepEqual(await none.service.prepare(input), { items: [], onlyVisual: false });
  const missing = fixture({ media: [] });
  await assert.rejects(missing.service.prepare(input));
  const { service, calls } = fixture();
  const plan = await service.prepare(input);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(service({ ...input, plan, signal: controller.signal }));
  assert.deepEqual(calls, []);
});

test('品質評価付き生成を指定した経路へ渡す', async () => {
  const classification = { ...intent, visual: false, mediaTypes: ['image'], requiresReference: false };
  const media = [{ name: '画像', request: { type: 'image', settings: {} }, quality: { maxAttempts: 2, maxElapsedMs: 1000 } }];
  const { service, calls } = fixture({ classification, media });
  const plan = await service.prepare(input);
  // 背景用の計画は生成しない。
  const results = await service({ ...input, plan });
  assert.equal(calls.length, 1);
  assert.equal(results[0].reference.kind, 'image');
});
