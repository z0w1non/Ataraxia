import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionGoalBindingsUi } from '../../src/electron/session-goal-bindings-ui.js';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.events = new Map(); this.value = ''; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = [...items]; }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, fn) { this.events.set(name, fn); }
  click() { if (!this.disabled) this.events.get('click')?.(); }
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('根拠対応の画面は明示保存のみ行い既存の検証対応を保持する', async () => {
  const calls = [], existing = { id: 'cmd', criterionId: 'condition:0', kind: 'verification' };
  const ui = createSessionGoalBindingsUi({ document: { createElement: tag => new Element(tag) }, api: {
    get: async () => ({ revision: 2, version: 'v', bindings: [existing] }),
    save: async (...args) => { calls.push(args); return { revision: 2, version: 'next', bindings: args[2].bindings }; },
  } });
  await ui.load('p', 's', { revision: 2, goal: { original: 'Report', conditions: ['Check'], constraints: [] } });
  const [, , rows, add, save] = ui.panel.children;
  add.click();
  const [row] = rows.children;
  row.children[1].children[0].value = 'report.md';
  row.children[2].children[0].value = 'a'.repeat(64);
  assert.equal(calls.length, 0);
  save.click(); await settle();
  assert.deepEqual(calls[0].slice(0, 2), ['p', 's']);
  assert.equal(calls[0][2].version, 'v');
  assert.deepEqual(calls[0][2].bindings[0], existing);
  assert.equal(calls[0][2].bindings[1].path, 'report.md');
  await ui.load();
  assert.equal(ui.panel.hidden, true);
});
