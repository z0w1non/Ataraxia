import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { waitForElectronRuntimeReady } from '../support/wait-for-electron-runtime-ready.js';

function createProcess() {
  return Object.assign(new EventEmitter(), { stdout: new PassThrough() });
}

test('Electron準備通知は分割された行と他ロールの出力を処理して対象だけを待つ', async () => {
  const child = createProcess();
  const ready = waitForElectronRuntimeReady(child, 'primary');
  child.stdout.write('{"runtimeSmoke":"ready","role":"independent"}\nnoise\n{"runtimeSmoke":');
  child.stdout.write('"ready","role":"primary"}\n');
  assert.equal((await ready).role, 'primary');
  assert.equal(child.stdout.listenerCount('data'), 0);
  assert.equal(child.listenerCount('exit'), 0);
});

test('Electron準備前の終了と起動失敗を通知して購読を解除する', async () => {
  for (const [event, value, message] of [['exit', 1, /終了/u], ['error', new Error('spawn failed'), /spawn failed/u]]) {
    const child = createProcess();
    let exit;
    const ready = waitForElectronRuntimeReady(child, 'primary', { onEarlyExit(value) { exit = value; } });
    child.emit(event, value);
    await assert.rejects(ready, message);
    if (event === 'exit') assert.deepEqual(exit, { code: 1, signal: undefined });
    assert.equal(child.stdout.listenerCount('data'), 0);
    assert.equal(child.listenerCount('exit'), 0);
  }
});

test('準備通知の期限超過を失敗として扱い購読を解除する', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const child = createProcess();
  const ready = waitForElectronRuntimeReady(child, 'primary', { timeoutMs: 10 });
  t.mock.timers.tick(10);
  await assert.rejects(ready, /期限/u);
  assert.equal(child.stdout.listenerCount('data'), 0);
  assert.equal(child.listenerCount('exit'), 0);
});
