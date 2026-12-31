import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueuedVideoGeneration } from '../../src/composition/queued-video-generation.js';
import { createMediaJobStorage } from '../../src/platform/media-job-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

const ref = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
function memoryStore(jobs = []) {
  let state = { revision: 0, jobs };
  return { read: async () => structuredClone(state), async save(next, revision) {
    assert.equal(revision, state.revision);
    state = { revision: revision + 1, jobs: structuredClone(next) }; return state.revision;
  } };
}

test('動画の段階と生成進捗を保存し、ノードの進捗リセットで後退させない', async () => {
  let entered, release;
  const observed = new Promise(resolve => { entered = resolve; });
  const hold = new Promise(resolve => { release = resolve; });
  const queue = createQueuedVideoGeneration({ store: memoryStore(), authorize: async () => {}, verify: async () => {},
    async execute(_request, { reportStage }) {
      await reportStage('offloading'); await reportStage('preparing'); await reportStage('starting');
      await reportStage('generating', 70); await reportStage('generating', 20);
      entered(); await hold; await reportStage('saving'); await reportStage('restoring'); return ref;
    } });
  try {
    const result = queue.generate({ prompt: 'synthetic' });
    await observed;
    const [job] = await queue.jobs();
    assert.equal(job.stage, 'generating'); assert.equal(job.progress, 65);
    release(); assert.deepEqual(await result, ref);
    assert.equal((await queue.jobs())[0].progress, 100);
  } finally { release(); await queue.close(); }
});

test('動画ジョブは保存済み成果を再照合し、許可取消時は再生成しない', async () => {
  const job = { id: 'job', request: { prompt: 'synthetic' }, priority: 0, sequence: 0, attempt: 1,
    status: 'interrupted', checkpoints: { video: ref } };
  let allowed = true, generated = 0, checked = 0;
  const queue = createQueuedVideoGeneration({ store: memoryStore([job]),
    authorize: async () => { if (!allowed) throw new Error('revoked'); },
    verify: async value => { assert.deepEqual(value, ref); checked++; },
    execute: async () => { generated++; return ref; } });
  try {
    assert.deepEqual(await queue.retry('job'), ref);
    assert.equal(checked, 1); assert.equal(generated, 0);
  } finally { await queue.close(); }
  allowed = false;
  const denied = createQueuedVideoGeneration({ store: memoryStore([job]),
    authorize: async () => { throw new Error('revoked'); },
    verify: async () => { checked++; }, execute: async () => { generated++; return ref; } });
  try {
    await assert.rejects(denied.retry('job'), { code: 'MEDIA_JOB_FAILED' });
    assert.equal(checked, 1); assert.equal(generated, 0);
  } finally { await denied.close(); }
});

test('待機中に権限を失った動画は生成を開始しない', async () => {
  let generated = false;
  const queue = createQueuedVideoGeneration({ store: memoryStore(),
    authorize: async () => { throw new Error('revoked'); }, verify: async () => {},
    execute: async () => { generated = true; return ref; } });
  try {
    await assert.rejects(queue.generate({ prompt: 'synthetic' }), { code: 'MEDIA_JOB_FAILED' });
    assert.equal(generated, false);
  } finally { await queue.close(); }
});

test('動画ジョブの取消は実行へ伝わり、成功として保存されない', async () => {
  let entered;
  const started = new Promise(resolve => { entered = resolve; });
  const queue = createQueuedVideoGeneration({ store: memoryStore(), authorize: async () => {},
    verify: async () => {}, async execute(_request, { signal }) {
      entered();
      await new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    } });
  const controller = new AbortController();
  try {
    const result = queue.generate({ prompt: 'synthetic' }, { signal: controller.signal });
    await started; controller.abort();
    await assert.rejects(result, { code: 'MEDIA_JOB_CANCELLED' });
    assert.equal((await queue.jobs())[0].status, 'cancelled');
  } finally { await queue.close(); }
});

test('動画ジョブは画像の台帳と分離して保存し、再起動後に成果を参照できる', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const ports = { directory: isolated.root, authorize: async () => {}, verify: async () => {}, execute: async () => ref };
  const first = createQueuedVideoGeneration(ports);
  let reopened;
  try {
    assert.deepEqual(await first.generate({ prompt: 'synthetic' }), ref);
    await first.close();
    assert.deepEqual((await createMediaJobStorage({ directory: isolated.root }).read()).jobs, []);
    reopened = createQueuedVideoGeneration(ports);
    const [job] = await reopened.jobs();
    assert.equal(job.status, 'completed'); assert.deepEqual(job.checkpoints.video, ref);
  } finally { await first.close(); await reopened?.close(); isolated.cleanup(); }
});

test('動画は並列枠まで追加し、待機ジョブを実行前に取り消せる', async () => {
  let release, entered;
  const allStarted = new Promise(resolve => { entered = resolve; });
  const hold = new Promise(resolve => { release = resolve; });
  const started = [];
  const queue = createQueuedVideoGeneration({ store: memoryStore(), authorize: async () => {}, verify: async () => {},
    async execute(request) { started.push(request.index); if (started.length === 4) entered(); await hold; return ref; } });
  try {
    const entries = [];
    for (let index = 0; index < 5; index++) entries.push(await queue.enqueue({ index }));
    await allStarted;
    assert.equal((await queue.cancel(entries[4].id)).status, 'cancelled');
    release();
    for (let i = 0; i < 100 && (await queue.jobs()).filter(job => job.status === 'completed').length < 4; i++) {
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.deepEqual(started, [0, 1, 2, 3]);
    assert.equal((await queue.jobs()).filter(job => job.status === 'completed').length, 4);
  } finally { release(); await queue.close(); }
});
