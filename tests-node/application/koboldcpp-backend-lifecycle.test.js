import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createKoboldCppProcessApplication } from '../../src/application/koboldcpp-process-application.js';
import { createKoboldCppBackendLifecycle } from '../../src/application/koboldcpp-backend-lifecycle.js';

function fixture({ ready = async () => {}, authorize = () => true, installed = true } = {}) {
  const events = [];
  let exit;
  const service = createKoboldCppProcessApplication({
    pathApi: path.win32,
    getInstallation: async () => installed ? { executablePath: 'C:/runtime/koboldcpp.exe' } : null,
    ensureInstallation: async () => { events.push('existing preparation'); return { executablePath: 'C:/runtime/koboldcpp.exe' }; },
    getSettings: async () => ({ server: { port: 5001 }, paths: { model_file: 'C:/models/model.gguf', model_directories: ['C:/models'] },
      request_parameters: { context_size: 8192 }, startup_parameters: [] }),
    getModelDirectory: async () => 'C:/models',
    startProcess: async () => { events.push('start'); return { pid: 42, onExit: (handler) => { exit = handler; } }; },
    waitUntilReady: ready,
    stopProcess: async () => { events.push('stop'); },
    writeLog: async () => {},
  });
  const app = createKoboldCppBackendLifecycle({ processApplication: service,
    inspectInstallation: async () => installed ? {} : null, authorize });
  return { app, service, events, exit: (...args) => exit?.(...args) };
}

test('既存KoboldCppサービスを唯一のプロセス所有者として起動・停止する', async () => {
  const { app, service, events, exit } = fixture();
  assert.equal((await app.inspect()).condition, 'available');
  const [first, second] = await Promise.all([app.start(), app.start()]);
  assert.deepEqual(first, { state: 'running', pid: 42, port: 5001 });
  assert.deepEqual(second, first);
  assert.deepEqual(app.getStatus(), service.getStatus());
  assert.equal(app.getLifecycleStatus().state, 'waiting');
  assert.equal(app.getLifecycleStatus().owned, true);
  exit(17, null);
  assert.equal(app.getStatus().state, 'stopped');
  await app.start();
  assert.deepEqual(await app.stop(), { state: 'stopped' });
  assert.deepEqual(events, ['start', 'start', 'stop']);
});

test('所有中の生成数は同時実行と停止で更新され、停止前の解放は次の起動に影響しない', async () => {
  const { app } = fixture();
  assert.equal(app.getOwnedEndpoint(), null);
  await app.start();
  assert.deepEqual(app.getOwnedEndpoint(), { host: '127.0.0.1', port: 5001 });
  const first = app.beginGeneration();
  const second = app.beginGeneration();
  assert.equal(app.getLifecycleStatus().state, 'generating');
  assert.equal(app.getLifecycleStatus().activeGenerations, 2);
  first(); first();
  assert.equal(app.getLifecycleStatus().activeGenerations, 1);
  await app.stop();
  assert.equal(app.getOwnedEndpoint(), null);
  await app.start();
  const third = app.beginGeneration();
  second();
  assert.equal(app.getLifecycleStatus().activeGenerations, 1);
  third();
  assert.equal(app.getLifecycleStatus().state, 'waiting');
  await app.stop();
});

test('異常終了後の再起動は旧生成の解放を新しいプロセスに反映しない', async () => {
  const { app, exit } = fixture();
  await app.start();
  const oldRelease = app.beginGeneration();
  exit(17, null);
  assert.equal(app.getOwnedEndpoint(), null);
  await app.recover();
  const release = app.beginGeneration();
  oldRelease();
  assert.equal(app.getLifecycleStatus().activeGenerations, 1);
  release();
  await app.stop();
});

test('既存の準備・診断・拒否の契約を保持する', async () => {
  const missing = fixture({ installed: false });
  assert.equal((await missing.app.inspect()).condition, 'uninstalled');
  await missing.app.start();
  await missing.app.stop();
  assert.deepEqual(missing.events, ['existing preparation', 'start', 'stop']);
  const denied = fixture({ authorize: () => false });
  await assert.rejects(denied.app.start(), { code: 'BACKEND_APPROVAL_REQUIRED' });
  assert.deepEqual(denied.events, []);
  const failed = fixture({ ready: async () => { throw new Error('synthetic failure'); } });
  await assert.rejects(failed.app.start(), (error) => error.startupFailure?.reason === 'unknown');
  assert.equal(failed.app.getLifecycleStatus().state, 'failed');
  assert.deepEqual(failed.events, ['start', 'stop']);
});

test('実行中のバックエンド検査は準備確認の失敗を伝え、再起動しない', async () => {
  let probes = 0;
  const { app, events } = fixture({ ready: async () => {
    if (++probes > 1) throw Object.assign(new Error('unavailable'), { code: 'KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN' });
  } });
  await app.start();
  await assert.rejects(app.inspect(), { code: 'KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN' });
  assert.deepEqual(events, ['start']);
  await app.stop();
});

test('起動中の停止は既存サービスへ伝播し、所有プロセスを一度だけ停止する', async () => {
  let entered;
  const waiting = new Promise((resolve) => { entered = resolve; });
  const { app, events } = fixture({ ready: ({ signal }) => new Promise((_, reject) => {
    entered();
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }) });
  const starting = app.start();
  await waiting;
  assert.equal(app.getLifecycleStatus().state, 'starting');
  const stopped = app.stop();
  assert.equal((await starting).cancelled, true);
  assert.deepEqual(await stopped, { state: 'stopped' });
  assert.deepEqual(events, ['start', 'stop']);
});

test('管理台帳の状態を公開し、再起動と復旧は所有サービスを使う', async () => {
  const { service, events } = fixture();
  let condition = 'corrupt';
  const app = createKoboldCppBackendLifecycle({ processApplication: service, authorize: () => true,
    inspectInstallation: async () => null,
    inspectInstallationState: async () => ({ condition, installation: condition === 'available' ? {} : null }) });
  assert.equal((await app.inspect()).condition, 'corrupt');
  condition = 'available';
  await app.start();
  await app.restart();
  await app.stop();
  await app.recover();
  await app.stop();
  assert.deepEqual(events, ['start', 'stop', 'start', 'stop', 'start', 'stop']);
});
