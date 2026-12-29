import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaResourceCoordinator } from '../../src/application/media-resource-coordinator.js';
import { createMediaJobQueue } from '../../src/application/media-job-queue.js';

test('同時常駐では容量確認済みの媒体を会話中に実行し、取消後も会話を維持する', async () => {
  let active = 0, revision = 0, jobs = [], enter;
  const events = [];
  const backend = {
    getLifecycleStatus: () => ({ state: active ? 'generating' : 'waiting', owned: true, activeGenerations: active }),
    beginGeneration() { active++; return () => { active--; }; },
    async stop() { events.push('stop'); }, async start() { events.push('start'); },
    async restart() {}, async recover() {}
  };
  const coordinator = createMediaResourceCoordinator({ getPolicy: () => 'concurrent', getIntent: () => '', confirm: async () => false });
  const conversation = coordinator.wrapBackend(backend), finish = conversation.beginGeneration();
  const entered = new Promise(resolve => { enter = resolve; });
  const queue = createMediaJobQueue({
    store: { async read() { return { revision, jobs: structuredClone(jobs) }; },
      async save(next, expected) { assert.equal(expected, revision); jobs = structuredClone(next); return ++revision; } },
    createId: () => 'concurrent-job', now: () => '2026-01-01T00:00:00.000Z',
    execute: async (_request, { signal }) => {
      const lease = await coordinator.acquireMedia({ capacity: 'available', signal });
      try {
        assert.equal(lease.offloaded, false); enter();
        await new Promise((_resolve, reject) => {
          if (signal.aborted) reject(signal.reason);
          else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      } finally { await lease.release(); }
    }
  });
  try {
    const job = await queue.enqueue({ prompt: 'synthetic' });
    await entered;
    assert.equal(active, 1);
    await queue.cancel(job.id);
    assert.equal((await queue.wait(job.id)).status, 'cancelled');
    assert.equal(active, 1); assert.deepEqual(events, []);
  } finally { finish(); await queue.close(); }
});

test('会話中は退避せず、画像取消と終了後に会話を復帰して明示再試行できる', async () => {
  let state = 'waiting', revision = 0, jobs = [], serial = 0;
  const events = [];
  const backend = {
    getLifecycleStatus: () => ({ state, owned: state !== 'stopped', activeGenerations: state === 'generating' ? 1 : 0 }),
    beginGeneration() {
      if (state !== 'waiting') throw Error('not ready');
      state = 'generating'; return () => { state = 'waiting'; };
    },
    async stop() { events.push('stop'); state = 'stopped'; },
    async start() { events.push('start'); state = 'waiting'; },
    async restart() {}, async recover() {}
  };
  const coordinator = createMediaResourceCoordinator({ getPolicy: () => 'generation_first',
    getIntent: () => 'unchanged', confirm: async () => false });
  const conversation = coordinator.wrapBackend(backend);
  const store = {
    async read() { return { revision, jobs: structuredClone(jobs) }; },
    async save(next, expected) {
      assert.equal(expected, revision); jobs = structuredClone(next); return ++revision;
    }
  };
  let entered;
  const started = () => new Promise(resolve => { entered = resolve; });
  const makeQueue = () => createMediaJobQueue({ store, createId: () => 'job-' + ++serial,
    now: () => '2026-01-01T00:00:00.000Z', execute: async (_request, { signal }) => {
      const lease = await coordinator.acquireMedia({ capacity: 'insufficient', signal });
      try {
        entered();
        await new Promise((_resolve, reject) => {
          if (signal.aborted) reject(signal.reason);
          else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      } finally { await lease.release(); }
    } });
  const finishConversation = conversation.beginGeneration();
  await assert.rejects(coordinator.acquireMedia({ capacity: 'insufficient' }), { code: 'MEDIA_RESOURCE_BUSY' });
  assert.deepEqual(events, []);
  finishConversation();
  const queue = makeQueue(), running = started();
  try {
    const job = await queue.enqueue({ prompt: 'synthetic' });
    await running;
    assert.throws(() => conversation.beginGeneration(), { code: 'MEDIA_RESOURCE_BUSY' });
    await queue.cancel(job.id);
    assert.equal((await queue.wait(job.id)).status, 'cancelled');
    assert.deepEqual(events, ['stop', 'start']);
    const resumed = conversation.beginGeneration(); resumed();
    await queue.close();
    const reopened = makeQueue();
    try {
      assert.equal((await reopened.list())[0].status, 'cancelled');
      assert.deepEqual(events, ['stop', 'start']);
      const restarted = started();
      await reopened.retry(job.id);
      await restarted;
      await reopened.close();
      assert.equal((await reopened.wait(job.id)).status, 'interrupted');
      assert.deepEqual(events, ['stop', 'start', 'stop', 'start']);
    } finally { await reopened.close(); }
  } finally { await queue.close(); }
});
