import test from 'node:test';
import assert from 'node:assert/strict';
import { createReactList, isProjectRefreshRoot } from '../../src/electron/react-list.js';

test('一覧は行の順序と描画先を保ち、更新と破棄を同期する', () => {
  const calls = [];
  const list = {};
  const view = createReactList(list, {
    createRoot: (target) => { assert.equal(target, list); return {
      render: (value) => calls.push(value), unmount: () => calls.push('破棄'),
    }; },
    createElement: (type, props, children) => ({ type, props, children }),
    flushSync: (fn) => fn(),
  });
  const rows = [{ type: 'li', props: { 'data-list-key': 'b' } }, { type: 'li', props: { 'data-list-key': 'a' } }];
  view.updateElements(rows);
  assert.equal(calls[0], rows);
  assert.equal(view.update, undefined, '旧populate方式を公開しない');
  view.updateElements([]);
  view.dispose();
  view.dispose();
  assert.deepEqual(calls.slice(1), [[], '破棄']);
  assert.throws(() => view.updateElements([]), /破棄/u);
});

test('一覧更新は開いているdialogのReact描画を保持する', () => {
  const list = {};
  const owner = { open: false, matches: () => true };
  const dialog = { closest: () => owner };
  const projectList = { contains: (node) => node === list };
  const dialogLayer = { contains: (node) => node === dialog };
  assert.equal(isProjectRefreshRoot(list, projectList, dialogLayer), true);
  assert.equal(isProjectRefreshRoot(dialog, projectList, dialogLayer), true);
  owner.open = true;
  assert.equal(isProjectRefreshRoot(dialog, projectList, dialogLayer), false);
  owner.open = false;
  owner.matches = () => false;
  assert.equal(isProjectRefreshRoot(dialog, projectList, dialogLayer), false, '固定dialogの描画を破棄しない');
  assert.equal(isProjectRefreshRoot({}, projectList, dialogLayer), false);
});

test('宣言的な行も同じ一覧の所有境界で更新し、破棄後は拒否する', () => {
  const calls = [];
  const view = createReactList({}, { createRoot: () => ({ render: (rows) => calls.push(rows), unmount() {} }),
    createElement() {}, flushSync: (run) => run() });
  const rows = [{ key: 'attachment' }];
  view.updateElements(rows);
  assert.equal(calls[0], rows);
  assert.throws(() => view.updateElements(null), TypeError);
  view.dispose();
  assert.throws(() => view.updateElements(rows), /破棄/u);
});
