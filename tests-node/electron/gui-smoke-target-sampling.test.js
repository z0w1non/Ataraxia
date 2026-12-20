import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGuiTargetView } from '../../src/electron/gui-smoke-target-audit.js';

test('配置監査は同一要素のスタイルを一度取得し次回は差替えを再探索する', () => {
  const previousDocument = globalThis.document;
  const previousStyle = globalThis.getComputedStyle;
  let calls = 0;
  let button = makeButton('first');
  function makeButton(id) {
    return { id, className: '', textContent: id, getClientRects: () => [{}],
      getBoundingClientRect: () => ({ width: 20, height: 20 }) };
  }
  try {
    globalThis.document = { querySelectorAll: (selector) => selector === 'button' ? [button] : [] };
    globalThis.getComputedStyle = () => { calls++; return { visibility: 'visible', display: 'block' }; };
    assert.equal(inspectGuiTargetView().buttons.undersizedTargets[0].id, 'first');
    assert.equal(calls, 1);
    button = makeButton('replacement');
    assert.equal(inspectGuiTargetView().buttons.undersizedTargets[0].id, 'replacement');
    assert.equal(calls, 2);
  } finally {
    globalThis.document = previousDocument;
    globalThis.getComputedStyle = previousStyle;
  }
});
