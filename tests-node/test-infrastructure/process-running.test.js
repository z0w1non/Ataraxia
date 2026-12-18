import test from 'node:test';
import assert from 'node:assert/strict';
import { isRunningProcess } from '../support/process-running.js';

test('Linuxの終了済みゾンビと稼働中プロセスを区別する', () => {
  const options = { platform: 'linux', kill: () => {}, readStat: () => '123 (name with ) spaces) Z 1 2 3' };
  assert.equal(isRunningProcess(123, options), false);
  assert.equal(isRunningProcess(123, { ...options, readStat: () => '123 (name) S 1 2 3' }), true);
  assert.equal(isRunningProcess(123, { ...options, platform: 'darwin' }), true);
  assert.equal(isRunningProcess(123, { ...options, readStat: () => { throw new Error('unavailable'); } }), true);
});
