import test from 'node:test';
import assert from 'node:assert/strict';
import { createMenuOperation, executeMenuOperation, isMenuOperationAvailable, resolveMenuNavigation } from '../../src/electron/ui-menu-operation.js';

test('操作は対象と利用条件を実行直前に確認する', () => {
  const calls = [];
  let available = true;
  const target = { projectName: 'project', sessionId: 'session' };
  const operation = createMenuOperation({ id: 'rename', label: '名前変更', icon: 'rename-session', target,
    available: () => available, confirmation: 'dialog', run: (...args) => calls.push(args) });
  target.sessionId = 'other';
  const isCurrent = (value) => value.projectName === 'project' && value.sessionId === 'session';
  assert.equal(isMenuOperationAvailable(operation, () => false), false);
  assert.equal(executeMenuOperation(operation, { isCurrent: () => false }), false);
  available = false;
  assert.equal(executeMenuOperation(operation, { isCurrent }), false);
  available = true;
  executeMenuOperation(operation, { isCurrent, button: 'button', trigger: 'trigger' });
  assert.deepEqual(calls, [['button', 'trigger']]);
  assert.equal(operation.confirmation, 'dialog');
  assert.equal(operation.shortcut, null);
  assert.throws(() => createMenuOperation({ id: '', label: 'test', target }), TypeError);
});

test('メニューの矢印と先頭末尾は循環し未知のキーは処理しない', () => {
  assert.equal(resolveMenuNavigation('ArrowDown', 2, 3), 0);
  assert.equal(resolveMenuNavigation('ArrowUp', 0, 3), 2);
  assert.equal(resolveMenuNavigation('ArrowUp', -1, 3), 2);
  assert.equal(resolveMenuNavigation('Home', 2, 3), 0);
  assert.equal(resolveMenuNavigation('End', 0, 3), 2);
  assert.equal(resolveMenuNavigation('Enter', 0, 3), null);
  assert.equal(resolveMenuNavigation('ArrowDown', 0, 0), null);
});
