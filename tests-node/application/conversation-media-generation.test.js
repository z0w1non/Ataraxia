import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationGenerationClassifier, createConversationMediaGeneration } from '../../src/application/conversation-media-generation.js';
import { createConversationVisualAssets } from '../../src/application/conversation-visual-assets.js';

const ref = (kind, n) => ({ kind, id: '12345678-1234-4234-8234-' + String(n).padStart(12, '0'), sha256: 'a'.repeat(64) });
const input = { request: '背景を設定し、その背景から動画を作って', project: 'project', session: 'session-test' };
const intent = { visual: true, media: true, onlyGeneration: true, requiresControl: false, requiresReference: true,
  backgroundScopes: ['session'], mediaTypes: ['video'] };

test('単純な依頼もすべて会話モデルで生成意図を判定する', async () => {
  let calls = 0;
  const imageIntent = { ...intent, visual: false, media: true, requiresReference: false, mediaTypes: ['image'] };
  const classify = createConversationGenerationClassifier({ getConfig: async () => ({}),
    complete: async () => { calls++; return { choices: [{ message: { content: JSON.stringify(imageIntent) } }] }; } });
  for (const request of ['デフォルト設定で画像を生成して', '標準の設定で画像を作成してください。', '画像を生成して', 'デフォルト設定で画像生成', '空の画像を作成']) {
    const result = await classify(request);
    assert.equal(result.media, true);
    assert.equal(result.onlyGeneration, true);
  }
  assert.equal(calls, 5);
});

test('対象を指定した画像依頼を会話モデルの計画から認可済み画像生成経路へ渡す', async () => {
  const unexpected = () => { throw new Error('unexpected model call'); };
  const generated = [];
  const visual = createConversationVisualAssets({ propose: async () => ({ onlyVisual: true,
    items: [{ kind: 'image', name: '空', prompt: 'The sky', settings: { width: 768, height: 768, steps: 20, cfg: 6, seed: 1 } }] }),
    selectModel: async () => 'sdxl-base-1',
    authorize: async () => true, generate: async request => { generated.push(request); return ref('image', 1); },
    readImage: async () => ({ metadata: { sha256: 'a'.repeat(64) } }), registerBackground: unexpected,
    background: { getScoped: unexpected, setScoped: unexpected }, preparePortrait: unexpected,
    profiles: { list: async () => [], getSession: unexpected, save: unexpected, setSession: unexpected } });
  const service = createConversationMediaGeneration({
    classify: createConversationGenerationClassifier({ getConfig: async () => ({}), complete: async () => ({ choices: [{ message: {
      content: JSON.stringify({ ...intent, visual: true, media: false, requiresReference: false, mediaTypes: [] }) } }] }) }), visual,
    agent: { proposePlan: unexpected, run: unexpected }, createPoseReference: unexpected, authorize: async () => true });
  const input = { request: '空の画像を作成', project: 'project', session: 'session-test' };
  const plan = await service.prepare(input);
  assert.equal(plan.onlyVisual, true);
  const results = await service({ ...input, plan });
  assert.equal(results[0].status, 'generated');
  assert.equal(generated[0].modelId, 'sdxl-base-1');
  assert.equal(generated[0].prompt, 'The sky');
  assert.deepEqual([generated[0].width, generated[0].height, generated[0].steps, generated[0].cfg, generated[0].seed], [768, 768, 20, 6, 1]);
});

test('質問や複合依頼も会話モデルへ渡し、その判定を使用する', async () => {
  let calls = 0;
  const classify = createConversationGenerationClassifier({ getConfig: async () => ({}), complete: async () => {
    calls++; return { choices: [{ message: { content: JSON.stringify({ ...intent, visual: false, media: false, mediaTypes: [] }) } }] };
  } });
  for (const request of ['画像を生成する方法を教えて', '画像を生成しないで', '画像を生成して動画も作って', '画像を生成できる？']) {
    assert.equal((await classify(request)).visual, false);
  }
  assert.equal(calls, 4);
});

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

test('単独の画像作成は分類結果にかかわらず追加の会話実行を要求せず進捗を通知する', async () => {
  const classification = { ...intent, visual: false, mediaTypes: ['image'], requiresReference: false, onlyGeneration: false };
  const events = [];
  const service = createConversationMediaGeneration({ classify: async () => classification,
    visual: Object.assign(async () => [], { prepare: async () => ({ items: [] }) }),
    agent: { proposePlan: async () => [{ name: '青い空', request: { type: 'image', settings: {} } }],
      run: async (_request, { onStage }) => { onStage('generating', 42); onStage('saving'); return ref('image', 1); } },
    createPoseReference: async () => {}, authorize: async () => true });
  const direct = { ...input, request: '青い空の画像を作成', onProgress: event => events.push(event.media) };
  const plan = await service.prepare(direct);
  assert.equal(plan.onlyVisual, true);
  assert.equal((await service({ ...direct, plan }))[0].status, 'generated');
  assert.ok(events.some(event => event.stage === 'generating' && event.progress === 42));
  assert.equal(events.at(-1).status, 'complete');
  assert.equal((await service.prepare({ ...direct, request: '画像を作成して、その作り方も説明して' })).onlyVisual, false);
});
