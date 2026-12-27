import test from 'node:test';
import assert from 'node:assert/strict';
import { connectProjectAccordion, captureProjectListView, restoreProjectListPosition } from '../../src/electron/project-accordion.js';

test('Projectアコーディオンは開閉操作と一覧の可視状態を同期する', () => {
  const listeners = new Map();
  const attributes = new Map();
  const trigger = {
    addEventListener(name, handler) { listeners.set(name, handler); },
    setAttribute(name, value) { attributes.set(name, value); },
    getAttribute(name) { return attributes.get(name) ?? null; },
  };
  const panel = { hidden: true };
  connectProjectAccordion(trigger, panel, true);
  assert.equal(attributes.get('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  listeners.get('click')();
  assert.equal(attributes.get('aria-expanded'), 'false');
  assert.equal(panel.hidden, true);
  listeners.get('click')();
  assert.equal(attributes.get('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
});

test('一覧の再描画は同じ対象の開閉・位置・キーボードフォーカスを復元する', () => {
  const body = {}, panel = { scrollTop: 40, ownerDocument: { body, activeElement: body },
    getBoundingClientRect: () => ({ top: 100, bottom: 300 }) };
  let top = 120, focused = false;
  const row = { dataset: { projectName: 'sample' }, querySelector: () => trigger, querySelectorAll: () => [session] };
  const trigger = { dataset: {}, getAttribute: () => 'false', getBoundingClientRect: () => ({ top: 80, bottom: 100, height: 20 }),
    closest: () => row, matches: () => true };
  const session = { dataset: { sessionId: 'session' }, getBoundingClientRect: () => ({ top, bottom: top + 20, height: 20 }),
    closest: () => row, matches: () => true, focus: options => { assert.equal(options.preventScroll, true); focused = true; } };
  const list = { querySelectorAll: selector => selector === '[data-project-row]' ? [row] : [trigger, session], contains: () => true };
  panel.ownerDocument.activeElement = session;
  const view = captureProjectListView(panel, list);
  assert.equal(view.expanded.get('sample'), false);
  assert.deepEqual(view.anchor, { project: 'sample', session: 'session', offset: 20 });
  assert.deepEqual(view.focus, { project: 'sample', session: 'session' });
  panel.ownerDocument.activeElement = body; top = 170;
  assert.equal(restoreProjectListPosition(panel, list, view), true);
  assert.equal(panel.scrollTop, 90); assert.equal(focused, true);
  panel.ownerDocument.activeElement = {}; focused = false;
  restoreProjectListPosition(panel, list, { focus: view.focus });
  assert.equal(focused, false);
  assert.equal(restoreProjectListPosition(panel, { querySelectorAll: () => [] }, view), false);
});
