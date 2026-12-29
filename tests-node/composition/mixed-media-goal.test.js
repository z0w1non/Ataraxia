import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createMixedMediaGoal } from '../../src/composition/mixed-media-goal.js';
import { createMixedGoalExample } from '../../src/electron/mixed-media-goal-ui.js';
import { validateGeneratedImageRequest } from '../../src/electron/generated-images-ipc.js';
import { validateAudioGalleryMetadata } from '../../src/domain/audio-gallery.js';
import { createMediaGoalStorage } from '../../src/platform/media-goal-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

async function withTimeout(promise) {
  let timer;
  try { return await Promise.race([promise, new Promise(resolve => { timer = setTimeout(() => resolve('pending'), 1000); })]); }
  finally { clearTimeout(timer); }
}

test('混合目標は生成中に生成元の許可が失われた音声を保存しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let authorized = true, saved = 0, generated = 0;
  const unexpected = async () => { throw new Error('unexpected'); };
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => authorized, generateImage: unexpected, generateMusic: unexpected, generateSpeech: unexpected,
    generateEffect: async () => { generated++; authorized = false; return new Uint8Array([1]); },
    saveAudio: async () => { saved++; return { id: randomUUID(), sha256: 'a'.repeat(64) }; },
    readImage: unexpected, readAudio: unexpected });
  try {
    const item = createMixedGoalExample().items[35];
    const state = await goal.save({ mode: 'active', maxJobs: 1, items: [{ ...item, request: { ...item.request,
      originSession: { project: 'test', session: 'session-test' } } }] }, 0);
    assert.equal((await goal.run({ revision: state.revision })).status, 'failed');
    assert.equal(generated, 1); assert.equal(saved, 0);
    await assert.rejects(goal.reconcile(state.plan), /origin is not authorized/u);
  } finally { await goal.close(); isolated.cleanup(); }
});

test('混合目標の合成例は画像と音楽と効果音の条件を満たす', () => {
  const plan = createMixedGoalExample();
  assert.equal(plan.mode, 'paused');
  assert.equal(plan.items.filter(item => item.kind === 'image').length, 30);
  assert.equal(plan.items.filter(item => item.request.type === 'music').length, 5);
  assert.equal(plan.items.filter(item => item.request.type === 'effect').length, 30);
  for (const item of plan.items.filter(item => item.kind === 'image')) {
    validateGeneratedImageRequest(item.referenceFrom ? { ...item.request, parentId: '00000000-0000-4000-8000-000000000000' } : item.request);
  }
  assert.equal(plan.items[21].referenceFrom, 'portrait-21');
});

test('依存画像の指紋を照合して参照編集へ渡し、取消後は再利用しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const artifacts = new Map(), calls = [];
  let revoked = false, fail = true;
  const unexpected = async () => { throw Error('unexpected'); };
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => true, generateMusic: unexpected, generateEffect: unexpected, generateSpeech: unexpected,
    saveAudio: unexpected, readAudio: unexpected,
    generateImage: async request => {
      calls.push(request);
      if (request.edit && fail) throw Error('synthetic failure');
      const image = { id: randomUUID(), sha256: 'a'.repeat(64) };
      artifacts.set(image.id, image); return image;
    },
    readImage: async id => { if (revoked || !artifacts.has(id)) throw Error('revoked'); return { metadata: artifacts.get(id) }; }
  });
  try {
    const example = createMixedGoalExample();
    const first = example.items[20], second = example.items[21];
    const plan = { mode: 'active', maxJobs: 3, items: [first, second] };
    await assert.rejects(goal.save({ ...plan, items: [first, { ...second, dependsOn: [] }] }, 0));
    await assert.rejects(goal.save({ ...plan, items: [first, { ...second, request: { ...second.request, parentId: randomUUID() } }] }, 0));
    const state = await goal.save(plan, 0);
    assert.equal((await goal.run({ revision: state.revision })).status, 'failed');
    const saved = await goal.read(), parentId = calls[1].parentId;
    assert.ok(artifacts.has(parentId));
    assert.equal(saved.plan.items[1].request.parentId, null);
    revoked = true;
    await assert.rejects(goal.retry(second.id, saved.revision), /dependenc/iu);
    assert.equal(calls.length, 2);
    revoked = false; fail = false;
    assert.equal((await goal.retry(second.id, saved.revision)).status, 'completed');
    assert.equal(calls[2].parentId, parentId);
    assert.equal((await goal.reconcile(saved.plan)).complete, true);
    revoked = true;
    assert.equal((await goal.reconcile(saved.plan)).complete, false);
  } finally { await goal.close(); isolated.cleanup(); }
});

test('混合目標は成果を照合し、予約済み項目を重複生成せず、失敗だけを再試行する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const artifacts = new Map(), calls = [];
  let fail = true;
  const record = kind => {
    const result = { id: randomUUID(), sha256: 'a'.repeat(64) };
    artifacts.set(result.id, { ...result, kind });
    return result;
  };
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => false,
    generateImage: async () => { calls.push('image'); return record('image'); },
    generateMusic: async () => { calls.push('music'); return { bytes: new Uint8Array([1]) }; },
    generateEffect: async () => { calls.push('effect'); if (fail) throw new Error('synthetic failure'); return new Uint8Array([1]); },
    generateSpeech: async () => ({ bytes: new Uint8Array([1]) }),
    saveAudio: async (_bytes, metadata) => { validateAudioGalleryMetadata(metadata); return record('audio'); },
    readImage: async id => ({ metadata: artifacts.get(id) }), readAudio: async ref => artifacts.get(ref.id) });
  try {
    const example = createMixedGoalExample();
    const plan = { mode: 'active', maxJobs: 5, items: [example.items[0], example.items[30], example.items[35]] };
    let state = await goal.save(plan, 0);
    const result = await goal.run({ revision: state.revision });
    assert.equal(result.status, 'failed');
    state = await goal.read();
    assert.deepEqual(calls, ['image', 'music', 'effect']);
    await assert.rejects(goal.save({ ...state.plan, items: [] }, state.revision));
    fail = false;
    assert.equal((await goal.retry('effect-1', state.revision)).status, 'completed');
    assert.equal((await goal.reconcile(state.plan)).complete, true);
    await goal.run({ revision: state.revision });
    assert.deepEqual(calls, ['image', 'music', 'effect', 'effect']);
    artifacts.clear();
    assert.equal((await goal.reconcile(state.plan)).complete, false);
  } finally { await goal.close(); isolated.cleanup(); }
});

test('予約直後に中断した目標は明示再試行で同じ ID を使い、未許可の生成元を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let calls = 0;
  const noop = async () => {};
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => false, generateImage: noop, generateMusic: noop, generateSpeech: noop,
    generateEffect: async () => { calls++; return new Uint8Array([1]); },
    saveAudio: async () => ({ id: randomUUID(), sha256: 'b'.repeat(64) }), readImage: noop,
    readAudio: async ref => ref });
  try {
    const item = createMixedGoalExample().items[35];
    await assert.rejects(goal.save({ mode: 'active', maxJobs: 1, items: [{ ...item,
      request: { ...item.request, originSession: { project: 'test', session: 'session-test' } } }] }, 0));
    const state = await goal.save({ mode: 'active', maxJobs: 1, items: [item] }, 0);
    const jobId = randomUUID(), plan = structuredClone(state.plan);
    plan.items[0].jobId = jobId;
    const reserved = await createMediaGoalStorage({ directory: isolated.root, namespace: 'mixed' }).save(plan, state.revision);
    assert.equal((await goal.reconcile(plan)).entries[0].status, 'unverified');
    assert.equal((await goal.retry(item.id, reserved.revision)).status, 'completed');
    assert.equal((await goal.jobs())[0].id, jobId);
    assert.equal(calls, 1);
  } finally { await goal.close(); isolated.cleanup(); }
});

test('依存成果を参照できなくなった場合は失敗項目も再試行しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const image = { id: randomUUID(), sha256: 'a'.repeat(64) };
  let authorized = true, attempts = 0;
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => true, generateImage: async () => image,
    generateMusic: async () => { throw Error('unexpected'); }, generateSpeech: async () => { throw Error('unexpected'); },
    generateEffect: async () => { if (++attempts === 1) throw Error('synthetic failure'); return new Uint8Array([1]); },
    saveAudio: async () => ({ id: randomUUID(), sha256: 'b'.repeat(64) }),
    readImage: async () => { if (!authorized) throw Error('revoked'); return { metadata: image }; },
    readAudio: async ref => ref });
  try {
    const example = createMixedGoalExample(), first = example.items[0];
    const second = { ...example.items[35], dependsOn: [first.id] };
    await goal.save({ mode: 'active', maxJobs: 3, items: [first, second] }, 0);
    assert.equal((await goal.run({ revision: 1 })).status, 'failed');
    const state = await goal.read();
    authorized = false;
    await assert.rejects(goal.retry(second.id, state.revision), /dependenc/iu);
    assert.equal(attempts, 1);
    authorized = true;
    assert.equal((await goal.retry(second.id, state.revision)).status, 'completed');
    assert.equal(attempts, 2);
  } finally { await goal.close(); isolated.cleanup(); }
});

test('混合目標の音声保存には実際に指定した話者バックエンドを記録する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let metadata;
  const unexpected = async () => { throw Error('unexpected'); };
  const artifact = { id: randomUUID(), sha256: 'a'.repeat(64) };
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => true, generateImage: unexpected, generateMusic: unexpected, generateEffect: unexpected,
    generateSpeech: async () => ({ bytes: new Uint8Array([1]) }),
    saveAudio: async (_bytes, value) => { metadata = value; return artifact; },
    readImage: unexpected, readAudio: async () => artifact });
  try {
    const plan = { mode: 'active', maxJobs: 1, items: [{ id: 'speech-1', kind: 'audio', dependsOn: [],
      request: { type: 'speech', settings: [{ text: '合成', speaker: 1, backend: 'windows' },
        { text: '音声', speaker: 2, backend: 'windows' }] } }] };
    const state = await goal.save(plan, 0);
    assert.equal((await goal.run({ revision: state.revision })).assessment.complete, true);
    assert.equal(metadata.modelId, 'Windows SAPI');
  } finally { await goal.close(); isolated.cleanup(); }
});

test('再試行の成果照合中に目標が停止されたら再生成しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let gate = false, entered, resume, attempts = 0;
  const started = new Promise(resolve => { entered = resolve; });
  const blocked = new Promise(resolve => { resume = resolve; });
  const artifact = { id: randomUUID(), sha256: 'a'.repeat(64) };
  const unexpected = async () => { throw Error('unexpected'); };
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => true, generateImage: unexpected, generateMusic: unexpected, generateSpeech: unexpected,
    generateEffect: async () => { if (++attempts === 2) throw Error('synthetic failure'); return new Uint8Array([1]); },
    saveAudio: async () => artifact, readImage: unexpected,
    readAudio: async () => { if (gate) { entered(); await blocked; } return artifact; } });
  try {
    const example = createMixedGoalExample(), first = example.items[35], second = { ...example.items[36], dependsOn: [first.id] };
    await goal.save({ mode: 'active', maxJobs: 3, items: [first, second] }, 0);
    assert.equal((await goal.run({ revision: 1 })).status, 'failed');
    const state = await goal.read();
    gate = true;
    const retry = goal.retry(second.id, state.revision);
    await started;
    await goal.save({ ...state.plan, mode: 'stopped' }, state.revision);
    resume();
    await assert.rejects(retry, /not active|revision changed/u);
    assert.equal(attempts, 2);
  } finally { resume(); await goal.close(); isolated.cleanup(); }
});

test('目標の再試行中は直接呼び出しの新規実行を拒否し、追加予算を消費しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let entered, resume, attempts = 0;
  const started = new Promise(resolve => { entered = resolve; });
  const blocked = new Promise(resolve => { resume = resolve; });
  const artifact = { id: randomUUID(), sha256: 'a'.repeat(64) };
  const unexpected = async () => { throw Error('unexpected'); };
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => true, generateImage: unexpected, generateMusic: unexpected, generateSpeech: unexpected,
    generateEffect: async () => {
      attempts++;
      if (attempts === 1) throw Error('synthetic failure');
      if (attempts === 2) { entered(); await blocked; }
      return new Uint8Array([1]);
    },
    saveAudio: async () => artifact, readImage: unexpected, readAudio: async () => artifact });
  let retry, concurrent;
  try {
    const example = createMixedGoalExample();
    await goal.save({ mode: 'active', maxJobs: 3, items: [example.items[35], example.items[36]] }, 0);
    assert.equal((await goal.run({ revision: 1 })).status, 'failed');
    const state = await goal.read();
    retry = goal.retry(example.items[35].id, state.revision);
    await Promise.race([started, retry.then(() => { throw Error('Retry ended before entering generation.'); })]);
    await assert.rejects(goal.retry(example.items[35].id, state.revision), /busy/u);
    concurrent = goal.run({ revision: state.revision });
    const result = await withTimeout(concurrent.then(() => 'completed', error => error.message));
    resume();
    await Promise.allSettled([retry, concurrent]);
    assert.match(result, /busy/u);
    assert.equal(attempts, 2);
  } finally {
    resume();
    await Promise.allSettled([retry, concurrent].filter(Boolean));
    await goal.close(); isolated.cleanup();
  }
});

test('実行中に目標を停止保存すると生成を取り消し、後続を開始しない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let entered, calls = 0, saves = 0, cancelled = false;
  const started = new Promise(resolve => { entered = resolve; });
  const unexpected = async () => { throw Error('unexpected'); };
  const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
    authorizeOrigin: async () => true, generateImage: unexpected, generateMusic: unexpected, generateSpeech: unexpected,
    generateEffect: async (_settings, { signal }) => {
      calls++; entered();
      await new Promise(resolve => signal.addEventListener('abort', () => { cancelled = true; resolve(); }, { once: true }));
      return new Uint8Array([1]);
    },
    saveAudio: async () => { saves++; return { id: randomUUID(), sha256: 'a'.repeat(64) }; },
    readImage: unexpected, readAudio: unexpected });
  let running;
  try {
    const example = createMixedGoalExample();
    const state = await goal.save({ mode: 'active', maxJobs: 2, items: [example.items[35], example.items[36]] }, 0);
    running = goal.run({ revision: state.revision });
    await Promise.race([started, running.then(() => { throw Error('Goal ended before generation.'); })]);
    await goal.save({ ...state.plan, mode: 'stopped', items: (await goal.read()).plan.items }, (await goal.read()).revision);
    const result = await withTimeout(running);
    assert.notEqual(result, 'pending');
    assert.equal(cancelled, true); assert.equal(calls, 1); assert.equal(saves, 0);
  } finally {
    await goal.close();
    if (running) await Promise.allSettled([running]);
    isolated.cleanup();
  }
});
