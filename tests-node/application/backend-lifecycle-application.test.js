import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackendLifecycleApplication } from '../../src/application/backend-lifecycle-application.js';
import { backendConditions, validateBackendDescriptor } from '../../src/domain/backend-lifecycle.js';

const descriptor = (mode = 'managed') => ({ id: 'example', mode, capabilities: ['image'],
  version: '1.2.3', storageRef: 'installation-1' });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
function fixture({ mode = 'managed', condition = 'available', authorize = () => true,
  timeoutMs = 1000, overrides = {} } = {}) {
  const calls = [];
  const callbacks = new Map();
  const port = {
    inspect: async () => ({ condition }),
    reserveEndpoint: async () => { calls.push('reserve'); return { port: 1234 }; },
    releaseEndpoint: async () => { calls.push('release'); },
    launch: async (_descriptor, endpoint) => { calls.push(['launch', endpoint.port]); return {}; },
    waitReady: async () => { calls.push('ready'); return true; },
    stop: async (handle) => { calls.push(['stop', handle]); },
    onExit: (handle, callback) => { callbacks.set(handle, callback); return () => callbacks.delete(handle); },
    probe: async () => { calls.push('probe'); return true; },
    ...overrides,
  };
  return { app: createBackendLifecycleApplication({ entries: [{ descriptor: descriptor(mode), port }],
    authorize, timeoutMs }), calls, callbacks, port };
}

test('登録の契約を検査し、すべての資産状態を区別する', async () => {
  assert.throws(() => validateBackendDescriptor({ ...descriptor(), mode: 'unknown' }), TypeError);
  assert.throws(() => validateBackendDescriptor({ ...descriptor(), capabilities: ['image', 'image'] }), TypeError);
  for (const condition of backendConditions) {
    const { app, calls } = fixture({ condition });
    assert.equal((await app.inspect('example')).condition, condition);
    if (!['available', 'update_available'].includes(condition)) {
      await assert.rejects(app.start('example'), { code: 'BACKEND_NOT_AVAILABLE' });
      assert.deepEqual(calls, []);
    }
  }
});

test('資産照合の期限とプロセス起動の期限を独立して適用する', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const entered = deferred(), inspection = deferred(), ready = deferred();
  const { port } = fixture();
  const app = createBackendLifecycleApplication({ entries: [{ descriptor: descriptor(), port: {
    ...port, inspect: async () => { entered.resolve(); return inspection.promise; },
    waitReady: async () => { ready.resolve(); return new Promise(() => {}); }
  } }], authorize: () => true, timeoutMs: 20, inspectionTimeoutMs: 1000 });
  const starting = app.start('example');
  await entered.promise;
  t.mock.timers.tick(40);
  inspection.resolve({ condition: 'available' });
  await ready.promise;
  const rejected = assert.rejects(starting, { code: 'BACKEND_TIMEOUT' });
  t.mock.timers.tick(20);
  await rejected;
});

test('管理下の起動は予約を引き継ぎ、重複起動せず、所有ハンドルだけを停止する', async () => {
  const { app, calls } = fixture();
  const [first, second] = await Promise.all([app.start('example'), app.start('example')]);
  assert.equal(first.state, 'waiting');
  assert.equal(second.owned, true);
  assert.deepEqual(calls, ['reserve', ['launch', 1234], 'release', 'ready']);
  const release = app.beginGeneration('example');
  const another = app.beginGeneration('example');
  assert.equal(app.status('example').activeGenerations, 2);
  release(); release();
  assert.equal(app.status('example').state, 'generating');
  another();
  assert.equal(app.status('example').state, 'waiting');
  assert.equal((await app.stop('example')).state, 'stopped');
  assert.equal(calls.filter((item) => Array.isArray(item) && item[0] === 'stop').length, 1);
});

test('外部起動とリモートは接続のみで、停止と再起動を拒否する', async () => {
  for (const mode of ['external', 'remote']) {
    const { app, calls } = fixture({ mode });
    assert.equal((await app.connect('example')).state, 'connected');
    assert.equal(app.status('example').owned, false);
    const release = app.beginGeneration('example');
    const another = app.beginGeneration('example');
    assert.equal(app.status('example').state, 'generating');
    assert.equal(app.status('example').activeGenerations, 2);
    release();
    assert.equal(app.status('example').state, 'generating');
    another();
    assert.equal(app.status('example').state, 'connected');
    await assert.rejects(app.start('example'), { code: 'BACKEND_NOT_OWNED' });
    await assert.rejects(app.stop('example'), { code: 'BACKEND_NOT_OWNED' });
    await assert.rejects(app.restart('example'), { code: 'BACKEND_NOT_OWNED' });
    await app.disconnect('example');
    assert.deepEqual(calls, ['probe']);
  }
  const { app } = fixture({ mode: 'remote', overrides: { probe: async () => false } });
  await assert.rejects(app.connect('example'), { code: 'BACKEND_NOT_READY' });
});

test('外部接続の検査中に取り消すと応答を待たず接続を中止する', async () => {
  const entered = deferred(), inspection = deferred();
  const { app, calls } = fixture({ mode: 'external', overrides: {
    inspect: async (_descriptor, { signal }) => { entered.resolve(signal); return inspection.promise; }
  } });
  const controller = new AbortController();
  const connecting = app.connect('example', { signal: controller.signal });
  const inspectionSignal = await entered.promise;
  controller.abort();
  await assert.rejects(connecting, { code: 'BACKEND_CANCELLED' });
  assert.equal(inspectionSignal.aborted, true);
  assert.equal(app.status('example').state, 'stopped');
  assert.deepEqual(calls, []);
  inspection.resolve({ condition: 'available' });
});

test('管理起動の準備待ちを取り消すと所有ハンドルを回収する', async () => {
  const entered = deferred(), readiness = deferred();
  const { app, calls } = fixture({ overrides: {
    waitReady: async (_handle, { signal }) => { entered.resolve(signal); return readiness.promise; }
  } });
  const controller = new AbortController();
  const starting = app.start('example', { signal: controller.signal });
  const signal = await entered.promise;
  controller.abort();
  await assert.rejects(starting, { code: 'BACKEND_CANCELLED' });
  assert.equal(signal.aborted, true);
  assert.equal(app.status('example').owned, false);
  assert.equal(calls.filter(item => Array.isArray(item) && item[0] === 'stop').length, 1);
  readiness.resolve(true);
});

test('承認拒否は起動・停止を実行せず、準備失敗は所有プロセスだけを回収する', async () => {
  const denied = fixture({ authorize: () => false });
  await assert.rejects(denied.app.start('example'), { code: 'BACKEND_APPROVAL_REQUIRED' });
  assert.deepEqual(denied.calls, []);
  const { app, calls } = fixture({ overrides: { waitReady: async () => false } });
  await assert.rejects(app.start('example'), { code: 'BACKEND_NOT_READY' });
  assert.equal(app.status('example').owned, false);
  assert.equal(calls.filter((item) => Array.isArray(item) && item[0] === 'stop').length, 1);
});

test('異常終了後に復旧し、古い生成の終了通知を新しい生成へ適用しない', async () => {
  const { app, callbacks } = fixture();
  await app.start('example');
  const oldRelease = app.beginGeneration('example');
  [...callbacks.values()][0]();
  assert.equal(app.status('example').state, 'failed');
  await app.recover('example');
  const currentRelease = app.beginGeneration('example');
  oldRelease();
  assert.equal(app.status('example').activeGenerations, 1);
  currentRelease();
  await app.restart('example');
  assert.equal(app.status('example').state, 'waiting');
  await app.stop('example');
});

test('停止失敗または停止待ちの期限超過では所有権を保持して再起動を防ぐ', async () => {
  const pending = deferred();
  const { app } = fixture({ timeoutMs: 25, overrides: { stop: () => pending.promise } });
  await app.start('example');
  await assert.rejects(app.stop('example'), { code: 'BACKEND_TIMEOUT' });
  assert.equal(app.status('example').owned, true);
  await assert.rejects(app.start('example'), { code: 'BACKEND_OPERATION_PENDING' });
  pending.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(app.status('example').owned, false);
});

test('起動の中断を無視したポートの遅いハンドルも回収する', async () => {
  const launch = deferred(), entered = deferred();
  const stopped = [];
  const { app } = fixture({ timeoutMs: 30, overrides: {
    launch: () => { entered.resolve(); return launch.promise; },
    stop: async (handle) => { stopped.push(handle); },
  } });
  const starting = app.start('example');
  await entered.promise;
  await assert.rejects(starting, { code: 'BACKEND_TIMEOUT' });
  await assert.rejects(app.start('example'), { code: 'BACKEND_OPERATION_PENDING' });
  const handle = {};
  launch.resolve(handle);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(stopped, [handle]);
  assert.equal(app.status('example').owned, false);
});

test('停止の承認がなければ起動待ちを取り消さず、承認後は所有プロセスを回収する', async () => {
  const entered = deferred(), ready = deferred();
  let allowed = false;
  const { app, calls } = fixture({ authorize: ({ action }) => action !== 'stop' || allowed,
    overrides: { waitReady: () => { entered.resolve(); return ready.promise; } } });
  const starting = app.start('example');
  const rejected = assert.rejects(starting, { code: 'BACKEND_CANCELLED' });
  await entered.promise;
  await assert.rejects(app.stop('example'), { code: 'BACKEND_APPROVAL_REQUIRED' });
  assert.equal(app.status('example').state, 'waiting');
  allowed = true;
  await app.stop('example');
  await rejected;
  ready.resolve(true);
  assert.equal(app.status('example').owned, false);
  assert.equal(calls.filter((item) => Array.isArray(item) && item[0] === 'stop').length, 1);
});

test('予約の期限超過後に届いた予約は解放し、起動しない', async () => {
  const reservation = deferred(), entered = deferred(), released = [];
  const { app, calls } = fixture({ timeoutMs: 30, overrides: {
    reserveEndpoint: () => { entered.resolve(); return reservation.promise; },
    releaseEndpoint: async (value) => { released.push(value); },
  } });
  const starting = app.start('example');
  await entered.promise;
  await assert.rejects(starting, { code: 'BACKEND_TIMEOUT' });
  const endpoint = { port: 4567 };
  reservation.resolve(endpoint);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(released, [endpoint]);
  assert.deepEqual(calls, []);
});

test('停止失敗では所有権を失わず、復旧前に明示停止が必要', async () => {
  const { app, port } = fixture({ overrides: { stop: async () => { throw new Error('stop failed'); } } });
  await app.start('example');
  await assert.rejects(app.stop('example'), /stop failed/u);
  assert.equal(app.status('example').owned, true);
  await assert.rejects(app.start('example'), { code: 'BACKEND_RECOVERY_REQUIRED' });
  await assert.rejects(app.recover('example'), { code: 'BACKEND_RECOVERY_REQUIRED' });
  port.stop = async () => {};
  await app.stop('example');
  assert.equal(app.status('example').owned, false);
});
