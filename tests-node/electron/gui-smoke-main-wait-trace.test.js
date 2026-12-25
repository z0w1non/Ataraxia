import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInThisContext } from 'node:vm';
import { findMainGuiWaitKeys, installMainGuiWaitTrace } from '../../src/electron/gui-smoke-main-wait-trace.js';

const root = path.resolve('synthetic-root');
const main = path.join(root, 'src', 'electron', 'main.js');
const other = path.join(root, 'src', 'electron', 'other.js');
const key = 'src/electron/main.js:1';

test('許可された位置だけを抽出し、本文や領域外の位置を返さない', () => {
  const stack = [
    'Error: private text',
    '    at secret (' + main + ':1:9)',
    '    at ' + pathToFileURL(other).href + ':2:1',
    '    at ' + path.join(root, '..', 'outside.js') + ':1:2',
    '    at ' + main + ':1:3',
    '    at ' + main + ':99:1',
  ].join('\n');
  assert.deepEqual(findMainGuiWaitKeys(stack, root, new Set([key])), [key]);
  assert.deepEqual(findMainGuiWaitKeys(null, root, new Set([key])), []);
});

test('無効時は何も変更せず、不正な設定は有効化前に拒否する', () => {
  const original = globalThis.setTimeout;
  assert.equal(installMainGuiWaitTrace(), null);
  assert.equal(globalThis.setTimeout, original);
  for (const options of [
    { allowedKeys: ['../private:1'] }, { allowedKeys: [key], maxCaptures: 0 },
    { allowedKeys: [key], maxKeys: 5001 }, { allowedKeys: [key], root: '.' },
  ]) {
    assert.throws(() => installMainGuiWaitTrace({ enabled: true, root, emit() {}, ...options }), TypeError);
    assert.equal(globalThis.setTimeout, original);
  }
});

test('生成位置を一度だけ通知し、引数と戻り値を保持して解除する', () => {
  const original = globalThis.setTimeout, originalInterval = globalThis.setInterval;
  const calls = [], messages = [], receiver = {};
  const sentinel = {};
  globalThis.setTimeout = function (...args) { calls.push([this, args]); return sentinel; };
  const fake = globalThis.setTimeout;
  let trace;
  try {
    trace = installMainGuiWaitTrace({ enabled: true, root, allowedKeys: [key], emit: (message) => messages.push(message) });
    const schedule = runInThisContext('(function (receiver, callback) { return setTimeout.call(receiver, callback, 42, "private"); })', { filename: main });
    const callback = () => {};
    assert.equal(schedule(receiver, callback), sentinel);
    assert.equal(schedule(receiver, callback), sentinel);
    assert.deepEqual(calls, [[receiver, [callback, 42, 'private']], [receiver, [callback, 42, 'private']]]);
    assert.equal(messages.length, 1);
    assert.deepEqual(JSON.parse(messages[0].slice('GUI_WAIT_TRACE_HIT:'.length)), { keys: [key], dropped: false });
    assert.deepEqual(trace.snapshot().keys, [key]);
    trace.dispose();
    trace.dispose();
    assert.equal(globalThis.setTimeout, fake);
    assert.equal(globalThis.setInterval, originalInterval);
  } finally {
    trace?.dispose();
    globalThis.setTimeout = original;
    globalThis.setInterval = originalInterval;
  }
});

test('通知失敗と上限はタイマーの例外を隠さず、解除は他の変更を上書きしない', () => {
  const original = globalThis.setTimeout, originalInterval = globalThis.setInterval;
  const failure = new Error('timer failed'), replacement = () => {};
  let trace;
  globalThis.setTimeout = () => { throw failure; };
  try {
    trace = installMainGuiWaitTrace({ enabled: true, root, allowedKeys: [key], maxCaptures: 1,
      emit() { throw new Error('sink failed'); } });
    const schedule = runInThisContext('(function () { return setTimeout(() => {}, 1); })', { filename: main });
    assert.throws(schedule, (error) => error === failure);
    assert.throws(schedule, (error) => error === failure);
    assert.equal(trace.snapshot().dropped, true);
    assert.equal(trace.snapshot().captures, 1);
    globalThis.setTimeout = replacement;
    trace.dispose();
    assert.equal(globalThis.setTimeout, replacement);
    assert.equal(globalThis.setInterval, originalInterval);
  } finally {
    trace?.dispose();
    globalThis.setTimeout = original;
    globalThis.setInterval = originalInterval;
  }
});

test('異なる候補の上限を超えると欠落を通知する', () => {
  const original = globalThis.setInterval;
  const messages = [];
  globalThis.setInterval = () => 123;
  let trace;
  try {
    trace = installMainGuiWaitTrace({ enabled: true, root, allowedKeys: [key, 'src/electron/other.js:1'],
      maxKeys: 1, emit: (message) => messages.push(JSON.parse(message.slice('GUI_WAIT_TRACE_HIT:'.length))) });
    const schedule = '(function () { return setInterval(() => {}, 1); })';
    assert.equal(runInThisContext(schedule, { filename: main })(), 123);
    assert.equal(runInThisContext(schedule, { filename: other })(), 123);
    assert.deepEqual(messages, [{ keys: [key], dropped: false }, { keys: [], dropped: true }]);
    assert.equal(trace.snapshot().dropped, true);
  } finally {
    trace?.dispose();
    globalThis.setInterval = original;
  }
});
