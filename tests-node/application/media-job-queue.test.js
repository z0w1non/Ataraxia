import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaJobQueue } from '../../src/application/media-job-queue.js';
import { createMediaJobStorage } from '../../src/platform/media-job-storage.js';
import { createQueuedImageGeneration } from '../../src/composition/queued-image-generation.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

const tick = () => new Promise(resolve => setImmediate(resolve));

test('画像後処理は失敗後に確定済み工程を照合して残りだけ再試行する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd()), saved = new Map(), calls = [];
  let fail = true;
  const put = (index, metadata) => {
    const id = '12345678-1234-4234-8234-' + String(index).padStart(12, '0');
    const result = { ...metadata, id, sha256: String(index).repeat(64) }; saved.set(id, result); return result;
  };
  const images = { generate: async request => { calls.push('generate'); return put(1, request); },
    removeBackground: async ({ imageId, color, tolerance }) => { calls.push('background'); if (fail) throw Error('synthetic');
      return put(3, { source: 'background_removed', parentId: imageId, backgroundRemoval: { color, tolerance } }); },
    upscale: async ({ imageId, modelId, scale }) => { calls.push('upscale');
      return put(2, { source: 'upscaled', parentId: imageId, upscale: { modelId, scale } }); },
    read: async id => ({ metadata: saved.get(id) }), list: async () => [], exportTo: async () => {} };
  const queue = createQueuedImageGeneration({ directory: isolated.root, images });
  try {
    const request = { modelId: 'sample', prompt: 'synthetic', negative: '', width: 64, height: 64, steps: 2, cfg: 5, seed: 1,
      postprocess: { background: { color: '#ffffff', tolerance: 20 }, upscale: { modelId: 'upscaler', scale: 2 } } };
    await assert.rejects(queue.generate(request));
    const [job] = await queue.jobs();
    assert.ok(job.checkpoints.image && job.checkpoints.upscale);
    fail = false;
    assert.equal((await queue.retry(job.id)).source, 'background_removed');
    assert.deepEqual(calls, ['generate', 'upscale', 'background', 'background']);
    assert.equal(saved.get(job.checkpoints.upscale.id).parentId, job.checkpoints.image.id);
  } finally { await queue.close(); isolated.cleanup(); }
});

test('背景透明化の再試行は保存済み成果と条件を照合する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const imageId = '12345678-1234-4234-8234-123456789abc', id = '12345678-1234-4234-8234-123456789abd';
  const metadata = { id, sha256: 'a'.repeat(64), source: 'background_removed', parentId: imageId,
    backgroundRemoval: { color: '#ffffff', tolerance: 20 } };
  let calls = 0;
  const images = { generate: async () => {}, list: async () => [], exportTo: async () => {},
    read: async () => ({ metadata }), removeBackground: async () => { calls++; return metadata; } };
  const queue = createQueuedImageGeneration({ directory: isolated.root, images });
  try {
    const job = await queue.enqueueBackgroundRemoval({ imageId, color: '#ffffff', tolerance: 20 });
    for (let i = 0; i < 500 && (await queue.jobs())[0].status !== 'completed'; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal((await queue.jobs())[0].checkpoints.background.sha256, metadata.sha256);
    await queue.close();
    const store = createMediaJobStorage({ directory: isolated.root }), state = await store.read();
    state.jobs[0].status = 'interrupted'; await store.save(state.jobs, state.revision);
    const reopened = createQueuedImageGeneration({ directory: isolated.root, images });
    try { assert.equal((await reopened.retry(job.id)).id, id); assert.equal(calls, 1); }
    finally { await reopened.close(); }
  } finally { await queue.close(); isolated.cleanup(); }
});

test('超解像ジョブは選択した画像とモデルを保持し、保存済み成果を照合する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const imageId = '12345678-1234-4234-8234-123456789abc', id = '12345678-1234-4234-8234-123456789abd';
  const metadata = { id, sha256: 'a'.repeat(64), source: 'upscaled', parentId: imageId, upscale: { modelId: 'upscaler', scale: 2 } };
  let calls = 0;
  const images = { generate: async () => assert.fail(), upscale: async () => { calls++; return metadata; },
    read: async () => ({ metadata }), list: async () => [], exportTo: async () => {} };
  const queue = createQueuedImageGeneration({ directory: isolated.root, images });
  try {
    const job = await queue.enqueueUpscale({ imageId, modelId: 'upscaler', scale: 2 });
    let completed;
    for (let attempt = 0; attempt < 500; attempt++) {
      [completed] = await queue.jobs();
      if (completed.status === 'completed') break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(completed.id, job.id); assert.equal(completed.status, 'completed');
    assert.equal(completed.checkpoints.upscale.sha256, metadata.sha256); assert.equal(calls, 1);
    assert.throws(() => queue.enqueueUpscale({ imageId, modelId: 'upscaler', scale: 3 }));
    await queue.close();
    const store = createMediaJobStorage({ directory: isolated.root }), state = await store.read();
    state.jobs[0].status = 'interrupted'; await store.save(state.jobs, state.revision);
    const reopened = createQueuedImageGeneration({ directory: isolated.root, images });
    try { assert.equal((await reopened.retry(job.id)).id, id); assert.equal(calls, 1); }
    finally { await reopened.close(); }
  } finally { await queue.close(); isolated.cleanup(); }
});
function memoryStore(initial = { revision: 0, jobs: [] }) {
  let state = structuredClone(initial);
  return { read: async () => structuredClone(state), save: async (jobs, revision) => {
    assert.equal(revision, state.revision);
    state = { revision: revision + 1, jobs: structuredClone(jobs) }; return state.revision;
  } };
}
test('媒体ジョブは優先順と取消を保存し、中断した処理を明示的に再試行する', async () => {
  const store = memoryStore(), started = [], releases = new Map();
  let index = 0;
  const queue = createMediaJobQueue({ store, createId: () => 'job-' + ++index, now: () => 'now',
    execute: async (request, { signal }) => {
      started.push(request.name);
      return new Promise((resolve, reject) => {
        releases.set(request.name, resolve);
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    } });
  const first = await queue.enqueue({ name: 'first' }); await tick();
  const low = await queue.enqueue({ name: 'low' }, { priority: -1 });
  const high = await queue.enqueue({ name: 'high' }, { priority: 10 });
  const cancelled = await queue.enqueue({ name: 'cancelled' });
  await queue.cancel(cancelled.id);
  releases.get('first')('done'); assert.equal((await queue.wait(first.id)).status, 'completed');
  await tick(); assert.deepEqual(started, ['first', 'high']);
  await queue.cancel(high.id); assert.equal((await queue.wait(high.id)).status, 'cancelled');
  await tick(); releases.get('low')('done'); await queue.wait(low.id);
  await queue.retry(high.id); await tick(); releases.get('high')('retried');
  assert.equal((await queue.wait(high.id)).attempt, 2);
  await queue.close();
});

test('再起動時の媒体ジョブは中断として保持し、自動実行しない', async () => {
  const store = memoryStore({ revision: 2, jobs: [{ id: 'job-1', request: { name: 'sample' }, priority: 0,
    sequence: 0, attempt: 1, status: 'running', created: 'then', updated: 'then' }] });
  let calls = 0;
  const queue = createMediaJobQueue({ store, execute: async () => { calls++; return 'ok'; },
    createId: () => 'job-2', now: () => 'now' });
  assert.equal((await queue.list())[0].status, 'interrupted');
  await tick(); assert.equal(calls, 0);
  await queue.retry('job-1'); assert.equal((await queue.wait('job-1')).status, 'completed');
  assert.equal(calls, 1); await queue.close();
});

test('画像生成の待機と結果は永続ジョブを経由する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const images = { generate: async () => ({ id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) }), list: async () => [], read: async () => ({}), exportTo: async () => {} };
    const queue = createQueuedImageGeneration({ directory: isolated.root, images });
    assert.deepEqual(await queue.generate({ name: 'sample' }), { id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) });
    assert.equal((await queue.jobs())[0].status, 'completed');
    await queue.close();
  } finally { isolated.cleanup(); }
});

test('複数候補は保存済み候補を照合して未完了の Seed から再試行する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const saved = new Map(), calls = [];
  let fail = true;
  const images = {
    generate: async request => {
      calls.push(request.seed);
      if (request.seed === 11 && fail) throw Error('synthetic failure');
      const suffix = String(request.seed).padStart(12, '0');
      const id = '12345678-1234-4234-8234-' + suffix;
      const metadata = { ...request, id, sha256: 'a'.repeat(64) };
      saved.set(id, metadata); return metadata;
    },
    read: async id => ({ metadata: saved.get(id) }), list: async () => [], exportTo: async () => {}
  };
  const queue = createQueuedImageGeneration({ directory: isolated.root, images });
  try {
    const request = { modelId: 'sample', prompt: 'synthetic', negative: '', width: 64, height: 64,
      steps: 2, cfg: 5, seed: 10, count: 3 };
    await assert.rejects(queue.generate(request));
    const [job] = await queue.jobs();
    assert.equal(job.progress, 31); assert.ok(job.checkpoints['image-1']);
    fail = false;
    const result = await queue.retry(job.id);
    assert.deepEqual(calls, [10, 11, 11, 12]);
    assert.equal(result.candidates.length, 3); assert.equal(result.seed, 12);
    await assert.rejects(queue.generate({ ...request, count: 5 }));
  } finally { await queue.close(); isolated.cleanup(); }
});

test('検証済み成果の記録と進捗を中断後の再試行へ引き継ぐ', async () => {
  const store = memoryStore(), reference = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let attempt = 0;
  const queue = createMediaJobQueue({ store, createId: () => 'job-1', now: () => 'now',
    execute: async (_request, { checkpoints, checkpoint, reportProgress }) => {
      if (++attempt === 1) {
        await reportProgress(30);
        await assert.rejects(reportProgress(20), /backwards/u);
        await checkpoint('image', reference);
        await assert.rejects(checkpoint('image', { ...reference, sha256: 'b'.repeat(64) }), /already exists/u);
        throw new Error('synthetic interruption');
      }
      assert.deepEqual(checkpoints.image, reference);
      await reportProgress(80);
      return 'done';
    } });
  const job = await queue.enqueue({ name: 'sample' });
  const failed = await queue.wait(job.id);
  assert.equal(failed.status, 'failed'); assert.equal(failed.progress, 30);
  assert.deepEqual(failed.checkpoints.image, reference);
  await queue.retry(job.id);
  const completed = await queue.wait(job.id);
  assert.equal(completed.status, 'completed'); assert.equal(completed.progress, 100);
  await queue.close();
});

test('連続画像は直前の検証済み成果を参照し、中断後も同じ派生関係を使う', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd()), saved = new Map(), calls = [];
  let fail = true;
  const images = { generate: async request => {
    calls.push(structuredClone(request));
    if (request.seed === 12 && fail) throw new Error('synthetic failure');
    const id = '12345678-1234-4234-8234-' + String(request.seed).padStart(12, '0');
    const metadata = { ...request, id, sha256: 'a'.repeat(64) }; saved.set(id, metadata); return metadata;
  }, read: async id => ({ metadata: saved.get(id) }), list: async () => [], exportTo: async () => {} };
  const queue = createQueuedImageGeneration({ directory: isolated.root, images });
  try {
    const request = { modelId: 'sample', prompt: 'synthetic', negative: '', width: 64, height: 64,
      steps: 2, cfg: 5, seed: 10, count: 3, seriesDenoise: 0.35 };
    await assert.rejects(queue.generate(request));
    const [job] = await queue.jobs(); fail = false;
    const result = await queue.retry(job.id);
    assert.deepEqual(calls.map(item => item.seed), [10, 11, 12, 12]);
    assert.equal(calls[1].parentId, result.candidates[0]);
    assert.equal(calls[3].parentId, result.candidates[1]);
    assert.deepEqual(calls[3].edit, { mode: 'reference', denoise: 0.35 });
    await assert.rejects(queue.generate({ ...request, seriesDenoise: 0 }));
  } finally { await queue.close(); isolated.cleanup(); }
});

test('画像の再試行は一致する保存済み成果を再利用し、改変された成果を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const store = createMediaJobStorage({ directory: isolated.root });
    const id = '12345678-1234-4234-8234-123456789abc', sha256 = 'a'.repeat(64);
    const request = { modelId: 'sample', prompt: 'synthetic', negative: '', width: 64, height: 64, steps: 2, cfg: 5, seed: 1 };
    const metadata = { id, sha256, ...request, parentId: null };
    await store.save([{ id: 'job-1', request, priority: 0, sequence: 0, attempt: 1, status: 'interrupted',
      created: 'then', updated: 'then', checkpoints: { image: { kind: 'image', id, sha256 } } }], 0);
    let calls = 0;
    const images = { generate: async () => { calls++; }, list: async () => [], exportTo: async () => {},
      read: async () => ({ metadata }) };
    const queue = createQueuedImageGeneration({ directory: isolated.root, images });
    await queue.jobs();
    assert.equal((await queue.retry('job-1')).id, id);
    assert.equal(calls, 0);
    await queue.close();
    const current = await store.read();
    current.jobs[0].status = 'interrupted';
    await store.save(current.jobs, current.revision);
    metadata.sha256 = 'b'.repeat(64);
    const reopened = createQueuedImageGeneration({ directory: isolated.root, images });
    await assert.rejects(reopened.retry('job-1'));
    assert.equal(calls, 0);
    await reopened.close();
  } finally { isolated.cleanup(); }
});
