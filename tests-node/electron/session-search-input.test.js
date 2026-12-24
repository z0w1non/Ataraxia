import test from 'node:test';
import assert from 'node:assert/strict';
import { connectSessionSearchInput } from '../../src/electron/session-search-input.js';

function createInput() {
  let handler;
  return { input: { value: '', addEventListener(name, callback) { assert.equal(name, 'input'); handler = callback; } },
    emit() { handler(); } };
}

function createTimers() {
  let nextId = 0;
  const timers = new Map();
  return {
    timers,
    setTimer(callback, delay) { const id = ++nextId; timers.set(id, { callback, delay }); return id; },
    clearTimer(id) { timers.delete(id); },
    runNext() { const [id, timer] = timers.entries().next().value; timers.delete(id); timer.callback(); },
  };
}

test('連続入力は前の検索を取り消し、最新queryだけを遅延実行する', () => {
  const { input, emit } = createInput();
  const timers = createTimers();
  const started = [];
  const completed = [];
  connectSessionSearchInput({ input, beforeSearch: (query) => { started.push(query); return started.length; },
    search: (query, revision) => completed.push({ query, revision }), delayMs: 140,
    setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  input.value = 'A'; emit();
  input.value = 'At'; emit();
  input.value = 'Ata'; emit();
  assert.deepEqual(started, ['A', 'At', 'Ata']);
  assert.deepEqual(completed, []);
  assert.equal(timers.timers.size, 1);
  assert.equal([...timers.timers.values()][0].delay, 140);
  timers.runNext();
  assert.deepEqual(completed, [{ query: 'Ata', revision: 3 }]);
});

test('検索語を消すと待機せず即時に空queryを適用する', () => {
  const { input, emit } = createInput();
  const timers = createTimers();
  const completed = [];
  connectSessionSearchInput({ input, beforeSearch: (query) => query, search: (query) => completed.push(query),
    setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  input.value = 'long query'; emit();
  input.value = ''; emit();
  assert.deepEqual(completed, ['']);
  assert.equal(timers.timers.size, 0);
});

test('一覧を再描画すると待機中の古い検索を取り消せる', () => {
  const { input, emit } = createInput();
  const timers = createTimers();
  const completed = [];
  const cancel = connectSessionSearchInput({ input, beforeSearch: (query) => query,
    search: (query) => completed.push(query), setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  input.value = 'old'; emit();
  cancel();
  assert.equal(timers.timers.size, 0);
  assert.deepEqual(completed, []);
  input.value = ''; emit();
  assert.deepEqual(completed, ['']);
});

test('検索の期限直前の再入力は期限を延長し、取消後は実行しない', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { input, emit } = createInput();
  const completed = [];
  const cancel = connectSessionSearchInput({ input, beforeSearch: (query) => query,
    search: (query, revision) => completed.push([query, revision]), delayMs: 140 });
  input.value = 'old'; emit();
  t.mock.timers.tick(139);
  assert.deepEqual(completed, []);
  input.value = 'new'; emit();
  t.mock.timers.tick(1);
  assert.deepEqual(completed, []);
  t.mock.timers.tick(138);
  assert.deepEqual(completed, []);
  t.mock.timers.tick(1);
  assert.deepEqual(completed, [['new', 'new']]);
  input.value = 'cancelled'; emit();
  cancel();
  t.mock.timers.tick(140);
  assert.deepEqual(completed, [['new', 'new']]);
});
