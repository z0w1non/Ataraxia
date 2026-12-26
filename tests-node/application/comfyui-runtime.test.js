import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createComfyUiRuntime } from '../../src/composition/comfyui-runtime.js';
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
        createServerImpl: () => {
          const server = new EventEmitter();
          server.listen = (_port, host, callback) => { assert.equal(host, '127.0.0.1'); server.listening = true; queueMicrotask(callback); };
          server.address = () => ({ port: 12345 });
          server.close = callback => { server.listening = false; callback(); };
          return server;
        },
        spawnImpl: (_file, argv, options) => {
          launches++; args = argv; assert.equal(options.shell, false);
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
    assert.equal(args[args.indexOf('--listen') + 1], '127.0.0.1');
    await runtime.lifecycle.stop('comfyui-nvidia');
    assert.equal(stops, 1);
    assert.equal(await runtime.verifyConnection(connection), false);
  } finally { isolated.cleanup(); }
});
