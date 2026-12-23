import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { isRunningProcess } from '../support/process-running.js';
import { waitForChildOutputMarker } from '../support/wait-for-child-output.js';

test('Linuxの終了済みゾンビと稼働中プロセスを区別する', () => {
  const options = { platform: 'linux', kill: () => {}, readStat: () => '123 (name with ) spaces) Z 1 2 3' };
  assert.equal(isRunningProcess(123, options), false);
  assert.equal(isRunningProcess(123, { ...options, readStat: () => '123 (name) S 1 2 3' }), true);
  assert.equal(isRunningProcess(123, { ...options, platform: 'darwin' }), true);
  assert.equal(isRunningProcess(123, { ...options, readStat: () => { throw new Error('unavailable'); } }), true);
});

test('合成子プロセスの出力通知は分割・終了・期限で購読を解除する', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.exitCode = null;
  child.signalCode = null;
  const ready = waitForChildOutputMarker(child, 'READY', 100);
  child.stdout.emit('data', Buffer.from('RE'));
  child.stdout.emit('data', Buffer.from('ADY'));
  await ready;
  assert.equal(child.stdout.listenerCount('data'), 0);
  assert.equal(child.listenerCount('exit'), 0);
  const exited = waitForChildOutputMarker(child, 'READY', 100);
  child.emit('exit', 1);
  await assert.rejects(exited, /終了/u);
  const timeout = waitForChildOutputMarker(child, 'READY', 100);
  t.mock.timers.tick(100);
  await assert.rejects(timeout, /期限/u);
  assert.equal(child.stdout.listenerCount('data'), 0);
  assert.equal(child.listenerCount('exit'), 0);
});
