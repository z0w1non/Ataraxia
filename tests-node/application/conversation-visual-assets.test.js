import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationVisualAssets, createVisualAssetPlanner, createVisualIntentClassifier, describeVisualAssetResults,
  mayRequestVisualAssets, validateVisualAssetPlan } from '../../src/application/conversation-visual-assets.js';

const id = '12345678-1234-4234-8234-123456789abc';
const sha256 = 'a'.repeat(64);
function fixture(items, overrides = {}) {
  const calls = [], selection = { persona: 'persona', character: '' };
  const state = { scopes: { global: { image: '', x: 0.5, y: 0.5, scale: 1, playing: true }, project: null, session: null },
    effective: { value: { image: '', x: 0.5, y: 0.5, scale: 1, playing: true } } };
  const ports = {
    propose: async () => ({ items }), selectModel: async () => 'sdxl-base-1',
    authorize: async () => true,
    generate: async (request, options) => { calls.push(['generate', request, options]); return { kind: 'image', id, sha256 }; },
    readImage: async () => ({ metadata: { sha256 }, bytes: Buffer.from('image') }),
    registerBackground: async (bytes, name) => { calls.push(['register', name]); return sha256; },
    background: { getScoped: async () => structuredClone(state), setScoped: async value => { calls.push(['background', value]); } },
    profiles: { list: async () => [], getSession: async () => ({ selection: { ...selection } }),
      save: async value => { calls.push(['profile', value]); return { id, name: value.name }; },
      setSession: async (project, session, value) => { calls.push(['select', value]); Object.assign(selection, value); } },
    preparePortrait: async () => ({ iconPng: Buffer.from('icon'), sourcePng: Buffer.from('full') }),
    ...overrides
  };
  return { calls, apply: createConversationVisualAssets(ports) };
}
const context = { request: '背景とキャラクターの立ち絵を生成して設定して', project: 'project', session: 'session-a' };
const items = [{ kind: 'background', name: '港', prompt: 'A harbor at dawn' },
  { kind: 'character', name: 'アオ', prompt: 'Full body character', description: '船員' }];

test('自然文の姿勢依頼を骨格画像と ControlNet の生成条件へ渡す', async () => {
  const people = [{ neck: [0.5, 0.25], rightShoulder: [0.4, 0.3], rightElbow: [0.3, 0.2] }];
  const control = { modelId: 'controlnet-openpose-sdxl', people, strength: 0.7, start: 0.1, end: 0.8 };
  const { calls, apply } = fixture([{ kind: 'image', name: '敬礼', prompt: 'A soldier saluting', control }], {
    classify: async request => ({ generate: request.includes('敬礼'), requiresControl: true }),
    getAssets: async () => ({ controls: [{ id: control.modelId }], images: [] }),
    createPoseReference: async (value, width, height) => {
      assert.deepEqual(value, people); assert.equal(width, 1024); assert.equal(height, 576);
      return { id: 'pose-image' };
    },
    readImage: async () => ({ metadata: { sha256, width: 1024, height: 576 }, bytes: Buffer.from('png') })
  });
  const results = await apply({ ...context, request: '右手を上げて敬礼する兵士を描いて' });
  assert.equal(results[0].status, 'generated');
  assert.deepEqual(calls[0][1].control, { id: control.modelId, imageId: 'pose-image', strength: 0.7, start: 0.1, end: 0.8 });
});

test('姿勢指定を失った計画と未登録の制御画像を拒否する', async () => {
  const { calls, apply } = fixture([{ kind: 'image', name: '人物', prompt: 'person' }], {
    classify: async () => ({ generate: true, requiresControl: true })
  });
  await assert.rejects(apply({ ...context, request: '座っている人物を骨格に合わせて描いて' }));
  assert.equal(calls.length, 0);
  assert.throws(() => validateVisualAssetPlan({ items: [{ kind: 'image', name: '人物', prompt: 'person',
    control: { modelId: 'controlnet-openpose-sdxl', imageId: id } }] }, [], { controls: [{ id: 'controlnet-openpose-sdxl' }], images: [] }));
});

test('意図判定は依頼文をそのまま使用し不正な応答を拒否する', async () => {
  const classify = createVisualIntentClassifier({ getConfig: () => ({}), complete: async (_, request) => {
    assert.equal(JSON.parse(request.messages[1].content).request, '椅子に座り腕を組む人を描いて');
    return { choices: [{ message: { content: '{"generate":true,"requiresControl":true,"backgroundScopes":["session"]}' } }] };
  } });
  assert.equal((await classify('椅子に座り腕を組む人を描いて')).requiresControl, true);
});

test('背景と立ち絵を順に生成し、検証後に設定とプロフィールへ反映する', async () => {
  const { calls, apply } = fixture(items);
  const results = await apply(context);
  assert.deepEqual(results.map(item => item.status), ['applied', 'selected']);
  assert.deepEqual(calls.map(call => call[0]), ['generate', 'register', 'background', 'generate', 'profile', 'select']);
  assert.equal(calls[2][1].scope, 'session');
  assert.equal(calls[2][1].value.image, sha256);
  assert.equal(calls[4][1].sourcePng.toString(), 'full');
  assert.deepEqual(calls[5][1], { persona: 'persona', character: id });
  assert.match(describeVisualAssetResults(results), /背景に設定済み/u);
});

test('無関係な依頼、未許可の対象、指紋不一致では設定を変更しない', async () => {
  assert.equal(mayRequestVisualAssets('こんにちは'), true);
  const { calls, apply } = fixture(items, { classify: async request => request === 'こんにちは' ? { generate: false } : true,
    readImage: async () => ({ metadata: { sha256: 'b'.repeat(64) } }) });
  assert.deepEqual(await apply({ ...context, request: 'こんにちは' }), []);
  assert.deepEqual((await apply(context)).map(item => item.status), ['failed', 'failed']);
  assert.deepEqual(calls.map(call => call[0]), ['generate', 'generate']);
  const global = fixture([{ ...items[0], scope: 'global' }]);
  await assert.rejects(global.apply(context));
  assert.equal(global.calls.length, 0);
  const denied = fixture(items, { authorize: async () => false });
  await assert.rejects(denied.apply(context));
  assert.equal(denied.calls.length, 0);
});

test('停止時は生成と設定の後続処理を行わず、不明な既存プロフィールを拒否する', async () => {
  const controller = new AbortController();
  const { calls, apply } = fixture(items, { readImage: async () => {
    controller.abort(); return { metadata: { sha256 }, bytes: Buffer.from('image') };
  } });
  await assert.rejects(apply({ ...context, signal: controller.signal }));
  assert.deepEqual(calls.map(call => call[0]), ['generate']);
  assert.throws(() => validateVisualAssetPlan({ items: [{ ...items[1], existingId: id }] }, []));
  assert.throws(() => validateVisualAssetPlan({ items: [{ ...items[1], select: true }, { ...items[1], select: true }] }));
});

test('計画器は質問や説明を生成対象から除き、応答をJSONとして読み取る', async () => {
  const plan = createVisualAssetPlanner({ getConfig: () => ({ model_id: 'local' }),
    complete: async (config, request) => {
      assert.equal(config.model_id, 'local');
      assert.match(request.messages[0].content, /discussion, questions/u);
      return { choices: [{ message: { content: '\x60\x60\x60json\n{"items":[]}\n\x60\x60\x60' } }] };
    } });
  assert.deepEqual(await plan('背景とは何ですか', []), { items: [] });
});
