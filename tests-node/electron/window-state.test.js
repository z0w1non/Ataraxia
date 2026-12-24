import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createWindowStatePersistence, resolveWindowState } from '../../src/electron/window-state.js';

const primary = { id: 1, isPrimary: true, workArea: { x: 0, y: 0, width: 1920, height: 1080 } };
const defaults = { x: 320, y: 115, width: 1280, height: 850 };
const state = (bounds, maximized = false) => ({ schema_version: 1, bounds, maximized });

test('Electronの主画面IDを使い、副画面が先に列挙されても既定位置は主画面に置く', () => {
  const secondary = { id: 2, workArea: { x: -1920, y: 0, width: 1920, height: 1080 } };
  const actualPrimary = { id: 1, workArea: primary.workArea };
  assert.deepEqual(resolveWindowState(null, [secondary, actualPrimary], defaults, 1).bounds, defaults);
  assert.deepEqual(resolveWindowState(state({ x: -1400, y: 80, width: 1100, height: 760 }),
    [secondary, actualPrimary], defaults, 1).bounds, { x: -1400, y: 80, width: 1100, height: 760 });
});

test('有効な位置と大きさを保持し、最大化状態も復元する', () => {
  const saved = state({ x: 120, y: 80, width: 1100, height: 760 }, true);
  assert.deepEqual(resolveWindowState(saved, [primary], defaults), {
    bounds: saved.bounds, maximized: true, minWidth: 1024, minHeight: 720,
  });
});

test('画面外の保存位置は主画面内の既定位置へ戻す', () => {
  const result = resolveWindowState(state({ x: 6000, y: -4000, width: 1280, height: 850 }), [primary], defaults);
  assert.deepEqual(result.bounds, defaults);
  assert.equal(result.maximized, false);
});

test('無効なスキーマ、有限でない座標、極端または小さすぎる寸法は既定値へ戻す', () => {
  for (const saved of [
    { ...state(defaults), schema_version: 2 },
    state({ ...defaults, x: Number.NaN }),
    state({ ...defaults, y: Number.POSITIVE_INFINITY }),
    state({ ...defaults, width: 0 }),
    state({ ...defaults, width: 64000 }),
    state({ ...defaults, height: 100 }),
  ]) {
    assert.deepEqual(resolveWindowState(saved, [primary], defaults).bounds, defaults);
  }
});

test('一部しか見えずタイトルバーを操作できない位置は既定位置へ戻す', () => {
  const result = resolveWindowState(state({ x: -1250, y: -820, width: 1280, height: 850 }), [primary], defaults);
  assert.deepEqual(result.bounds, defaults);
});

test('画面内へはみ出した有効なウィンドウはwork area内へ収める', () => {
  const result = resolveWindowState(state({ x: 1700, y: 760, width: 1100, height: 760 }), [primary], defaults);
  assert.deepEqual(result.bounds, { x: 820, y: 320, width: 1100, height: 760 });
});

test('接続中の副画面が保存位置を覆う場合はその画面上の位置を保つ', () => {
  const secondary = { id: 2, isPrimary: false, workArea: { x: -1600, y: 0, width: 1600, height: 900 } };
  const bounds = { x: -1400, y: 80, width: 1100, height: 760 };
  assert.deepEqual(resolveWindowState(state(bounds), [primary, secondary], defaults).bounds, bounds);
});

test('保存値がなくても主画面が小さい場合はwork areaに収まる大きさと位置を選ぶ', () => {
  const small = { id: 3, isPrimary: true, workArea: { x: 0, y: 0, width: 800, height: 500 } };
  assert.deepEqual(resolveWindowState(null, [small], defaults), {
    bounds: { x: 0, y: 0, width: 800, height: 500 }, maximized: false, minWidth: 800, minHeight: 500,
  });
});

test('位置・サイズ変更はまとめて保存し、閉じるときに保留分を即時保存する', async () => {
  const window = Object.assign(new EventEmitter(), {
    getNormalBounds: () => ({ x: 40, y: 50, width: 1000, height: 700 }),
    isMaximized: () => false,
  });
  const saved = [];
  let scheduled;
  const persistence = createWindowStatePersistence({ window, save: async (value) => saved.push(value),
    schedule: (callback, delay) => { assert.equal(delay, 250); scheduled = callback; return 1; }, cancel: () => {} });
  window.emit('move');
  window.emit('resize');
  assert.equal(saved.length, 0);
  scheduled();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(saved.length, 1);
  window.emit('close');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.at(-1), { schema_version: 1,
    bounds: { x: 40, y: 50, width: 1000, height: 700 }, maximized: false });
  assert.equal(typeof scheduled, 'function');
  assert.equal(typeof persistence.persist, 'function');
});

test('位置保存は最終操作から250ms待ち、終了時は保留タイマーを解除する', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let x = 0;
  const window = Object.assign(new EventEmitter(), {
    getNormalBounds: () => ({ x, y: 0, width: 1000, height: 700 }),
    isMaximized: () => false,
  });
  const saved = [];
  let notify;
  const nextSave = () => new Promise((resolve) => { notify = resolve; });
  const persistence = createWindowStatePersistence({ window, save: async (value) => {
    saved.push(value);
    notify?.();
  } });
  window.emit('move');
  t.mock.timers.tick(249);
  assert.equal(saved.length, 0);
  x = 20;
  window.emit('resize');
  t.mock.timers.tick(1);
  await Promise.resolve();
  assert.equal(saved.length, 0);
  const first = nextSave();
  t.mock.timers.tick(249);
  await first;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].bounds.x, 20);
  x = 40;
  window.emit('move');
  const closing = nextSave();
  window.emit('close');
  await closing;
  assert.equal(saved.length, 2);
  assert.equal(saved[1].bounds.x, 40);
  t.mock.timers.tick(250);
  await Promise.resolve();
  assert.equal(saved.length, 2);
  assert.equal(typeof persistence.persist, 'function');
});

test('保存エラーは通知し、移動イベントから未処理拒否を起こさない', async () => {
  const window = Object.assign(new EventEmitter(), {
    getNormalBounds: () => ({ x: 0, y: 0, width: 1000, height: 700 }), isMaximized: () => false,
  });
  const errors = [];
  const persistence = createWindowStatePersistence({ window, save: async () => { throw new Error('disk full'); },
    onError: (error) => errors.push(error.message) });
  await persistence.persist();
  assert.deepEqual(errors, ['disk full']);
});
