import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { createHoverStateWaitSource } from '../../src/electron/gui-smoke-shared-hover.js';

function fixture() {
  const frames = new Map(), timers = new Map();
  let next = 0;
  const context = { ready: false,
    requestAnimationFrame(callback) { frames.set(++next, callback); return next; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(callback, delay) { timers.set(++next, { callback, delay }); return next; },
    clearTimeout(id) { timers.delete(id); },
  };
  return { context, frames, timers };
}

test('ホバー状態待機は成立時に期限と次フレームを解除する', async () => {
  const { context, frames, timers } = fixture();
  const result = runInNewContext(createHoverStateWaitSource('ready', 5000), context);
  assert.equal(timers.size, 1);
  const [id, frame] = [...frames][0]; frames.delete(id); context.ready = true; frame();
  assert.equal(await result, true);
  assert.equal(frames.size, 0);
  assert.equal(timers.size, 0);
});

test('ホバー状態待機は期限で失敗し次フレームを解除する', async () => {
  const { context, frames, timers } = fixture();
  const result = runInNewContext(createHoverStateWaitSource('ready', 25), context);
  const [{ callback, delay }] = timers.values();
  assert.equal(delay, 25); callback();
  await assert.rejects(result, /Hover audit view did not open/u);
  assert.equal(frames.size, 0);
  assert.equal(timers.size, 0);
  assert.throws(() => createHoverStateWaitSource('', 1), TypeError);
  assert.throws(() => createHoverStateWaitSource('ready', 0), TypeError);
});
