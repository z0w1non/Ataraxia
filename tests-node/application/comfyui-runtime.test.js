import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createComfyUiRuntime, createManagedComfyService } from '../../src/composition/comfyui-runtime.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('所有 ComfyUI だけをループバックで起動し、終了時は所有ハンドルだけを停止する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const base = path.join(isolated.root, 'installation'), portable = path.join(base, 'ComfyUI_windows_portable');
    await mkdir(path.join(portable, 'python_embeded'), { recursive: true });
    await mkdir(path.join(portable, 'ComfyUI'));
    await writeFile(path.join(portable, 'python_embeded', 'python.exe'), 'synthetic');
    await writeFile(path.join(portable, 'ComfyUI', 'main.py'), 'synthetic');
    let launches = 0, stops = 0, permission = false, args;
    const runtime = createComfyUiRuntime({ installer: { inspect: async () => ({ directory: base, version: 'test' }) },
      workspace: path.join(isolated.root, 'workspace'), authorize: async () => permission,
      processPorts: {
        gpuId: 'GPU-test', memoryMode: 'low_memory',
        createServerImpl: () => {
          const server = new EventEmitter();
          server.listen = (_port, host, callback) => { assert.equal(host, '127.0.0.1'); server.listening = true; queueMicrotask(callback); };
          server.address = () => ({ port: 12345 });
          server.close = callback => { server.listening = false; callback(); };
          return server;
        },
        spawnImpl: (_file, argv, options) => {
          launches++; args = argv; assert.equal(options.shell, false);
          assert.equal(options.env.CUDA_VISIBLE_DEVICES, 'GPU-test');
          const child = new EventEmitter(); child.pid = 123; child.exitCode = null; child.signalCode = null;
          queueMicrotask(() => child.emit('spawn')); return child;
        },
        inspectPort: async ({ pid }) => pid === 123 ? 'owned' : 'foreign',
        fetchImpl: async url => {
          assert.equal(url, 'http://127.0.0.1:12345/system_stats');
          return Response.json({ devices: [] });
        },
        terminate: async child => { stops++; child.exitCode = 0; child.emit('exit', 0); }
      } });
    await assert.rejects(runtime.ensure());
    assert.equal(launches, 0);
    permission = true;
    const connection = await runtime.ensure();
    assert.equal(await runtime.verifyConnection(connection), true);
    assert.ok(args.includes('--offline') && args.includes('--disable-all-custom-nodes') && args.includes('--disable-auto-launch'));
    assert.ok(args.includes('--disable-dynamic-vram') && args.includes('--lowvram') && args.includes('--cpu-vae'));
    assert.equal(args[args.indexOf('--listen') + 1], '127.0.0.1');
    await runtime.lifecycle.stop('comfyui-nvidia');
    assert.equal(stops, 1);
    assert.equal(await runtime.verifyConnection(connection), false);
  } finally { isolated.cleanup(); }
});

test('省メモリ設定の変更は所有バックエンドの明示再起動後に適用する', async () => {
  let mode = 'automatic';
  const launches = [];
  const manager = createManagedComfyService({ getMemoryMode: () => mode, selectGpu: async () => 'GPU-test',
    createRuntime: (gpu, memoryMode) => {
      launches.push({ gpu, memoryMode });
      return { lifecycle: { status: () => ({ state: 'waiting' }), stop: async () => {} },
        ensure: async () => ({}), verifyConnection: async () => true };
    } });
  await manager.start(); mode = 'low_memory';
  await assert.rejects(manager.acquire('GPU-test'), { code: 'MEDIA_BACKEND_MODE_CHANGED' });
  assert.equal(launches.length, 1);
  await manager.restart();
  assert.deepEqual(launches.map(item => item.memoryMode), ['automatic', 'low_memory']);
  await manager.close();
});

test('手動起動と生成リースは所有バックエンドを共有する', async () => {
  let starts = 0, stops = 0;
  const manager = createManagedComfyService({
    selectGpu: async () => 'GPU-test',
    createRuntime: () => {
      let state = 'stopped';
      const connection = { url: 'http://127.0.0.1:1234' };
      return {
        lifecycle: { status: () => ({ state }), stop: async () => { stops++; state = 'stopped'; } },
        ensure: async () => { if (state === 'stopped') starts++; state = 'waiting'; return connection; },
        verifyConnection: value => value === connection
      };
    }
  });
  await manager.start();
  const first = await manager.acquire('GPU-test');
  const second = await manager.acquire('GPU-test');
  assert.equal(first.verifyConnection(first.connection), true);
  await assert.rejects(manager.stop(), { code: 'MEDIA_BACKEND_BUSY' });
  await assert.rejects(manager.restart(), { code: 'MEDIA_BACKEND_BUSY' });
  await assert.rejects(manager.acquire('GPU-other'), { code: 'MEDIA_BACKEND_BUSY' });
  await first.release(); await first.release(); await second.release();
  assert.equal(manager.status().manual, true);
  assert.equal(stops, 0);
  await manager.restart();
  assert.equal(starts, 2); assert.equal(stops, 1);
  await manager.close();
  assert.equal(stops, 2);
  const automatic = await manager.acquire('GPU-test');
  await automatic.release();
  assert.equal(stops, 3);
  assert.equal(manager.status().state, 'stopped');
});

test('起動失敗した自動バックエンドを解放する', async () => {
  let stops = 0;
  const manager = createManagedComfyService({
    selectGpu: async () => 'GPU-test',
    createRuntime: () => ({
      lifecycle: { status: () => ({ state: 'failed' }), stop: async () => { stops++; } },
      ensure: async () => { throw new Error('unavailable'); }
    })
  });
  await assert.rejects(manager.acquire('GPU-test'), /unavailable/u);
  assert.equal(stops, 1);
  assert.equal(manager.status().state, 'stopped');
  await assert.rejects(manager.acquire('../gpu'), TypeError);
  assert.equal(stops, 1);
});

test('手動バックエンドのモデル解放は全生成リースの終了後に一度だけ行う', async () => {
  const calls = [], connection = {};
  const manager = createManagedComfyService({ selectGpu: async () => 'GPU-test',
    createRuntime: () => ({ lifecycle: { status: () => ({ state: 'waiting' }), stop: async () => calls.push('stop') },
      ensure: async () => connection, verifyConnection: async () => true,
      unload: async value => { assert.equal(value, connection); calls.push('unload'); } }) });
  await manager.start();
  const first = await manager.acquire('GPU-test', { unloadAfter: true });
  const second = await manager.acquire('GPU-test');
  await first.release(); assert.deepEqual(calls, []);
  await second.release(); assert.deepEqual(calls, ['unload']);
  assert.equal(manager.status().manual, true);
  await manager.close();
});
