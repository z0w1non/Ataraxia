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
  Object.assign(globalThis, { document, requestAnimationFrame: (callback) => setTimeout(callback, 0),
    cancelAnimationFrame: clearTimeout });
  try {
    await assert.rejects(inspectGuiViewTransitions(async () => {
      assert.equal(panel.hidden, false);
      assert.equal(document.activeElement, search);
      throw new Error('settings inspection failed');
    }), /settings inspection failed/u);
    assert.equal(panel.hidden, true);
    assert.equal(sidebar.hidden, false);
    assert.equal(document.activeElement, request);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  } finally { Object.assign(globalThis, previous); }
});
