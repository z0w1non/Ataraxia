import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettingsListReordering, moveSettingsListItem } from '../../src/electron/settings-list-reordering.js';

test('設定リストのドラッグと矢印キーは同じ順序を変更し、別リストの操作を受け付けない', () => {
  class Element {
    children = []; listeners = new Map(); attributes = {};
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(key, action) { this.listeners.set(key, action); }
    emit(key, event = {}) { this.listeners.get(key)?.(event); }
    querySelector() { return this.handle; }
    focus() { this.focused = true; }
  }
  const document = { createElement: () => new Element() };
  const rows = new Element(), values = ['A', 'B', 'C'];
  const order = createSettingsListReordering({ rows, document, move(from, to) {
    if (moveSettingsListItem(values, from, to)) moveSettingsListItem(rows.children, from, to);
  } });
  rows.children = values.map(() => {
    const row = new Element(); row.handle = order.decorate(row); return row;
  });
  const first = rows.children[0], last = rows.children[2];
  assert.equal(first.handle.textContent, undefined);
  assert.match(first.handle.attributes['data-tooltip'], /上下矢印キー/u);
  assert.equal(first.handle.attributes['aria-label'], first.handle.attributes['data-tooltip']);
  let prevented = false, transfer = { setData() {} };
  last.emit('drop', { preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
  first.handle.emit('dragstart', { dataTransfer: transfer });
  last.emit('dragover', { dataTransfer: transfer, preventDefault() { prevented = true; } });
  last.emit('drop', { preventDefault() {} });
  assert.deepEqual(values, ['B', 'C', 'A']);
  assert.equal(prevented, true);
  first.handle.emit('keydown', { key: 'ArrowUp', preventDefault() {} });
  assert.deepEqual(values, ['B', 'A', 'C']);
  assert.equal(first.handle.focused, true);
  assert.equal(moveSettingsListItem(values, -1, 0), false);
});
