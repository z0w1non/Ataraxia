import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaGpuLeases } from '../../src/application/media-gpu-leases.js';
import { createManagedComfyDeviceService } from '../../src/composition/comfyui-runtime.js';
import { createQueuedImageGeneration } from '../../src/composition/queued-image-generation.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { readFile } from 'node:fs/promises';

test('終了は起動待ちを取消し、取得済みGPUも所有範囲で停止する', { timeout: 5000 }, async () => {
  const stopped = [];
  let started;
  const entering = new Promise(resolve => { started = resolve; });
  const manager = createManagedComfyDeviceService({ selectGpu: async () => 'GPU-a', createRuntime: id => ({
    lifecycle: { status: () => ({ state: 'waiting' }), stop: async () => { stopped.push(id); } },
    ensure: ({ signal }) => id === 'GPU-a' ? Promise.resolve({ id }) : new Promise((resolve, reject) => {
      started(); signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
    verifyConnection: () => true
  }) });
  const lease = await manager.acquire('GPU-a');
  const pending = manager.acquire('GPU-b');
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  await entering;
  await manager.close();
  await rejected;
  await lease.release();
  await manager.close();
  assert.deepEqual(stopped.sort(), ['GPU-a', 'GPU-b']);
  await assert.rejects(manager.acquire('GPU-a'), { name: 'AbortError' });
});

test('異なるGPUの起動は並行し、起動中の全体停止を拒否する', { timeout: 5000 }, async () => {
  const entered = new Map(), finish = new Map();
  const started = id => new Promise(resolve => entered.set(id, resolve));
  const aStarted = started('GPU-a'), bStarted = started('GPU-b');
  const manager = createManagedComfyDeviceService({ selectGpu: async () => 'GPU-a', createRuntime: id => ({
    lifecycle: { status: () => ({ state: 'stopped' }), stop: async () => {} },
    ensure: () => new Promise(resolve => { finish.set(id, () => resolve({ id })); entered.get(id)(); }),
    verifyConnection: value => value.id === id,
  }) });
  const a = manager.acquire('GPU-a'), b = manager.acquire('GPU-b');
  let timer;
  try {
    await aStarted;
    await Promise.race([bStarted, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('second GPU blocked')), 1000); })]);
    await assert.rejects(manager.stop(), { code: 'MEDIA_BACKEND_BUSY' });
  } finally {
    clearTimeout(timer);
    for (const release of finish.values()) release();
    // 直列実装でも残った起動を完了させて所有処理を解放する。
    await new Promise(resolve => setImmediate(resolve));
    for (const release of finish.values()) release();
    const leases = await Promise.allSettled([a, b]);
    for (const lease of leases) if (lease.status === 'fulfilled') await lease.value.release();
    await manager.close();
  }
});

test('GPU管理実測入口は明示許可、期限、所有領域と接続解放を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-managed-gpu-service.js', import.meta.url), 'utf8');
  for (const required of ['--approved-managed-gpu-smoke', 'AbortSignal.timeout(240000)', 'authorize: async () => false',
    'lease.release()', 'reservation.release()', 'isSymbolicLink()', 'await inspect(directory)']) assert.ok(source.includes(required));
});

test('GPU予約は別GPUを選び、同じGPUの待機を取消・解放できる', async () => {
  const assessment = { status: 'available', gpu_ids: ['GPU-a', 'GPU-b'],
    checks: [{ kind: 'ram', status: 'available', free_bytes: 100 }] };
  const pool = createMediaGpuLeases({ checkCapacity: async () => assessment });
  const request = { paths: {}, requirements: { ram_bytes: 30 } };
  const first = await pool.acquire(request), second = await pool.acquire(request);
  assert.equal(first.gpuId, 'GPU-a'); assert.equal(second.gpuId, 'GPU-b');
  const controller = new AbortController(), pending = pool.acquire(request, { signal: controller.signal });
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  const waiting = pool.acquire(request);
  await first.release(); await first.release();
  const third = await waiting; assert.equal(third.gpuId, 'GPU-a');
  await second.release(); await third.release();
});

test('GPU予約はRAMを二重割当せず、容量と取消を再確認する', async () => {
  let free = 50;
  const pool = createMediaGpuLeases({ checkCapacity: async () => ({ status: 'available',
    gpu_ids: ['GPU-a', 'GPU-b'], checks: [{ kind: 'ram', status: 'available', free_bytes: free }] }) });
  const request = { paths: {}, requirements: { ram_bytes: 30 } };
  const first = await pool.acquire(request);
  let ready = false;
  const next = pool.acquire(request).then(value => { ready = true; return value; });
  await new Promise(resolve => setImmediate(resolve)); assert.equal(ready, false);
  free = 100; await first.release();
  const second = await next; await second.release();
});

test('管理バックエンドはGPUごとに所有し、実行中の全体停止を拒否する', async () => {
  const events = [];
  const manager = createManagedComfyDeviceService({ selectGpu: async () => 'GPU-a', createRuntime: id => ({
    lifecycle: { status: () => ({ state: 'waiting' }), stop: async () => { events.push('stop:' + id); } },
    ensure: async () => { events.push('start:' + id); return { id }; },
    verifyConnection: connection => connection.id === id
  }) });
  await manager.start();
  const a = await manager.acquire('GPU-a'), b = await manager.acquire('GPU-b');
  assert.equal(a.verifyConnection(a.connection), true); assert.equal(b.verifyConnection(b.connection), true);
  assert.equal(manager.status().activeGenerations, 2);
  await assert.rejects(manager.stop(), { code: 'MEDIA_BACKEND_BUSY' });
  await a.release(); await b.release();
  assert.equal(manager.status().manual, true);
  await manager.stop();
  assert.equal(manager.status().state, 'stopped');
  assert.deepEqual(events.filter(item => item.startsWith('stop:')).sort(), ['stop:GPU-a', 'stop:GPU-b']);
});

test('永続画像キューは二つのGPUで並行し、予約待ちの取消では生成しない', { timeout: 10000 }, async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const pool = createMediaGpuLeases({ checkCapacity: async () => ({ status: 'available',
    gpu_ids: ['GPU-a', 'GPU-b'], checks: [{ kind: 'ram', status: 'available', free_bytes: 100 }] }) });
  const entered = [], finish = new Map();
  let bothStarted;
  const started = new Promise(resolve => { bothStarted = resolve; });
  const images = { list: async () => [], read: async () => ({}), exportTo: async () => {},
    async generate(request, { signal }) {
      const lease = await pool.acquire({ paths: {}, requirements: { ram_bytes: 10 } }, { signal });
      try {
        entered.push([request.prompt, lease.gpuId]);
        if (entered.length === 2) bothStarted();
        await new Promise((resolve, reject) => {
          finish.set(request.prompt, resolve);
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
        return { id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
      } finally { await lease.release(); }
    } };
  const queue = createQueuedImageGeneration({ directory: isolated.root, images, concurrency: 4 });
  try {
    const jobs = [];
    for (const prompt of ['first', 'second', 'third']) jobs.push(await queue.enqueue({ prompt }));
    let timer;
    try { await Promise.race([started, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('start timeout')), 2000); })]); }
    finally { clearTimeout(timer); }
    assert.deepEqual(entered.map(item => item[1]).sort(), ['GPU-a', 'GPU-b']);
    await queue.cancelJob(jobs[2].id);
    finish.get('first')(); finish.get('second')();
    for (let i = 0; i < 200; i++) {
      const records = await queue.jobs();
      if (records.every(item => ['completed', 'cancelled'].includes(item.status))) break;
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.deepEqual((await queue.jobs()).map(item => item.status), ['completed', 'completed', 'cancelled']);
    assert.equal(entered.length, 2);
  } finally { await queue.close(); isolated.cleanup(); }
});
