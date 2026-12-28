import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createMixedMediaGoal } from '../../src/composition/mixed-media-goal.js';
import { createMixedGoalExample } from '../../src/electron/mixed-media-goal-ui.js';
import { validateGeneratedImageRequest } from '../../src/electron/generated-images-ipc.js';
import { validateAudioGalleryMetadata } from '../../src/domain/audio-gallery.js';
import { createMediaGoalStorage } from '../../src/platform/media-goal-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('混合目標の合成例は画像と音楽と効果音の条件を満たす', () => {
  const plan = createMixedGoalExample();
  assert.equal(plan.mode, 'paused');
  assert.equal(plan.items.filter(item => item.kind === 'image').length, 30);
  assert.equal(plan.items.filter(item => item.request.type === 'music').length, 5);
  assert.equal(plan.items.filter(item => item.request.type === 'effect').length, 30);
  for (const item of plan.items.filter(item => item.kind === 'image')) validateGeneratedImageRequest(item.request);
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
