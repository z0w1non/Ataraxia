import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelAvailabilityMonitor, createModelUnavailableNotice } from '../../src/electron/model-availability-monitor.js';

test('未接続の通知は確認後に一度表示し、再接続後は再通知できる', () => {
  let count = 0;
  const update = createModelUnavailableNotice(() => count++);
  const state = { available: false, relevant: true, checked: false };
  update(state); assert.equal(count, 0);
  state.checked = true; update(state); update(state); assert.equal(count, 1);
  state.available = true; update(state);
  state.available = false; update(state); assert.equal(count, 2);
  state.relevant = false; update(state);
  state.relevant = true; update(state); assert.equal(count, 3);
});

test('接続先変更後は古い確認結果を捨て、切断と再接続を通知する', async () => {
  const pending = [], changes = [], timers = [];
  const monitor = createModelAvailabilityMonitor({ check: () => new Promise(resolve => pending.push(resolve)),
    onChange: value => changes.push(value), schedule: callback => { timers.push(callback); return callback; }, cancel() {} });
  const old = monitor.refresh();
  const newer = monitor.refresh(true);
  pending[1](false); await newer;
  pending[0](true); await old;
  assert.deepEqual(changes, []);
  timers.at(-1)(); pending[2](true); await new Promise(resolve => setImmediate(resolve));
  const invalidate = monitor.refresh(true);
  assert.deepEqual(changes, [true, false]);
  monitor.dispose(); pending[3](true); await invalidate;
  assert.deepEqual(changes, [true, false]);
});
