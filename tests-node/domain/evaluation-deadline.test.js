import test from 'node:test';
import assert from 'node:assert/strict';
import { createEvaluationWindow } from '../../scripts/evaluation-deadline.js';

test('タイマー通知が遅れても実時刻で期限を強制する', () => {
  let time = 10;
  const parent = new AbortController(), timer = new AbortController();
  const window = createEvaluationWindow(parent.signal, 20, { now: () => time, timeout: () => timer.signal });
  window.check();
  time = 30;
  assert.throws(window.check, { name: 'TimeoutError' });
  assert.equal(window.signal.aborted, true);
});

test('親の取消と無効な期間を扱う', () => {
  const parent = new AbortController();
  const window = createEvaluationWindow(parent.signal, 100, { timeout: () => new AbortController().signal });
  parent.abort(new Error('cancelled'));
  assert.throws(window.check, /cancelled/u);
  assert.throws(() => createEvaluationWindow(parent.signal, 0), TypeError);
});
