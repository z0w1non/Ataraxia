import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createManagedVoicevoxRuntime, createManagedVoicevoxPort } from '../../src/composition/voicevox-runtime.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('所有 VOICEVOX だけを起動し、待受先を検証して停止する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let launches = 0, stops = 0, installed = false, owned = true;
  try {
    const dir = path.join(isolated.root, 'windows-cpu');
    await mkdir(dir); await writeFile(path.join(dir, 'run.exe'), 'synthetic');
    const runtime = createManagedVoicevoxRuntime({ installer: { inspect: async () => installed ? { directory: isolated.root, version: 'test' } : null },
      processPorts: {
        createServerImpl: () => {
          const server = new EventEmitter();
          server.listen = (_port, host, cb) => { assert.equal(host, '127.0.0.1'); server.listening = true; queueMicrotask(cb); };
          server.address = () => ({ port: 12345 });
          server.close = cb => { server.listening = false; cb(); }; return server;
        },
        spawnImpl: (file, args, options) => {
          launches++; assert.equal(file, path.join(dir, 'run.exe')); assert.equal(options.shell, false);
          assert.deepEqual(args, ['--host', '127.0.0.1', '--port', '12345', '--disable_mutable_api']);
          const child = new EventEmitter(); child.pid = 123; child.exitCode = null; child.signalCode = null;
          queueMicrotask(() => child.emit('spawn')); return child;
        },
        inspectPort: async ({ pid }) => owned && pid === 123 ? 'owned' : 'foreign',
        fetchImpl: async url => { assert.equal(url, 'http://127.0.0.1:12345/version'); return Response.json('test'); },
        terminate: async child => { stops++; child.exitCode = 0; child.emit('exit', 0); }
      } });
    await assert.rejects(runtime.origin()); assert.equal(launches, 0);
    installed = true;
    const call = createManagedVoicevoxPort(runtime, ({ origin }) => async value => ({ origin, value }));
    assert.deepEqual(await call('synthetic'), { origin: 'http://127.0.0.1:12345', value: 'synthetic' });
    owned = false; await assert.rejects(runtime.origin()); owned = true;
    await runtime.close(); assert.equal(stops, 1);
  } finally { await isolated.cleanup(); }
});
