import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGuiViewTransitions } from '../../src/electron/gui-smoke-view-transitions.js';

test('設定検査が失敗しても会話画面とフォーカスを復元する', async () => {
  const panel = { id: 'settings-panel', hidden: true };
  const sidebar = { hidden: false, getClientRects() { return this.hidden ? [] : [{}]; } };
  const search = { id: 'settings-search' }, request = { id: 'conversation-request' };
  const sessionSearch = { id: 'project-session-search' };
  const toggle = { attributes: { 'aria-controls': panel.id, 'aria-expanded': 'false' },
    getAttribute(key) { return this.attributes[key]; },
    click() { panel.hidden = false; sidebar.hidden = true; this.attributes['aria-expanded'] = 'true'; document.activeElement = search; } };
  const close = { click() { panel.hidden = true; sidebar.hidden = false; toggle.attributes['aria-expanded'] = 'false'; document.activeElement = request; } };
  const controls = new Map([['#settings-panel', panel], ['#settings-view-toggle', toggle], ['#settings-close', close],
    ['#project-sidebar', sidebar], ['#settings-search', search], ['#conversation-request', request],
    ['#project-session-search', sessionSearch]]);
  const document = { activeElement: request, querySelector: (selector) => controls.get(selector) };
  const previous = { document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame };
  const frames = new Set();
  let nextFrame = 0;
  Object.assign(globalThis, { document, requestAnimationFrame: (callback) => {
    const frame = ++nextFrame;
    frames.add(frame);
    queueMicrotask(() => { if (frames.delete(frame)) callback(); });
    return frame;
  }, cancelAnimationFrame: (frame) => frames.delete(frame) });
  try {
    await assert.rejects(inspectGuiViewTransitions(async () => {
      assert.equal(panel.hidden, false);
      assert.equal(document.activeElement, search);
      throw new Error('settings inspection failed');
    }, async (predicate) => predicate()), /settings inspection failed/u);
    assert.equal(panel.hidden, true);
    assert.equal(sidebar.hidden, false);
    assert.equal(document.activeElement, request);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(frames.size, 0);
  } finally { Object.assign(globalThis, previous); }
});

test('画面遷移は要素の差替えとフォーカス成立を待ち、現在の要素を使う', async () => {
  const elements = new Map();
  const document = { activeElement: null, querySelector: (selector) => elements.get(selector.slice(1)) };
  const request = { id: 'conversation-request', disabled: false };
  const search = { id: 'settings-search' };
  const sidebar = { hidden: false, getClientRects() { return this.hidden ? [] : [{}]; } };
  const toggle = { expanded: false, getAttribute(name) {
    return name === 'aria-controls' ? 'settings-panel' : String(this.expanded);
  }, click() { queueMicrotask(() => {
    elements.set('settings-panel', { id: 'settings-panel', hidden: false });
    elements.set('settings-search', { ...search });
    sidebar.hidden = true;
    toggle.expanded = true;
    document.activeElement = elements.get('settings-search');
  }); } };
  const close = { click() { queueMicrotask(() => {
    elements.set('settings-panel', { id: 'settings-panel', hidden: true });
    sidebar.hidden = false;
    toggle.expanded = false;
    document.activeElement = request;
  }); } };
  for (const [id, element] of Object.entries({ 'settings-panel': { id: 'settings-panel', hidden: true },
    'settings-view-toggle': toggle, 'settings-close': close, 'project-sidebar': sidebar,
    'settings-search': search, 'conversation-request': request, 'project-session-search': { id: 'project-session-search' } })) {
    elements.set(id, element);
  }
  document.activeElement = request;
  const previous = globalThis.document;
  globalThis.document = document;
  let waits = 0;
  try {
    const result = await inspectGuiViewTransitions(async () => {
      assert.equal(document.activeElement, elements.get('settings-search'));
    }, async (predicate, options) => {
      waits++;
      assert.deepEqual(options.events, ['focusin']);
      assert.equal(Boolean(predicate()), false);
      await Promise.resolve();
      assert.equal(Boolean(predicate()), true);
    });
    assert.equal(waits, 2);
    assert.equal(result.viewTransitionFocusValid, true);
    assert.equal(result.viewRestored, true);
  } finally { globalThis.document = previous; }
});
