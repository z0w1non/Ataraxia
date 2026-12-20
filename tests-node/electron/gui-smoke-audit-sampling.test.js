import test from 'node:test';
import assert from 'node:assert/strict';
import { installGuiSmokeOperationAudit } from '../../src/electron/gui-smoke-operation-audit.js';

test('操作監査は各要素の可視性を一度だけ読み無効状態と区別する', () => {
  const previous = { document: globalThis.document, window: globalThis.window };
  let reads = 0;
  const control = { id: 'example', tagName: 'BUTTON', isConnected: true, disabled: true, hidden: false,
    readOnly: false, parentElement: null, classList: [], getAttribute: () => null,
    getAttributeNames: () => [], closest: () => null, matches: () => false,
    checkVisibility: () => { reads++; return true; } };
  try {
    globalThis.document = { querySelectorAll: () => [control], addEventListener() {} };
    globalThis.window = {};
    installGuiSmokeOperationAudit();
    const result = window.__ataraxiaGuiSmokeOperationCoverage();
    assert.equal(reads, 1);
    assert.equal(result.controls[0].operationState, 'disabled');
    assert.equal(result.controls[0].visible, true);
    assert.deepEqual(result.controls[0].inspections, ['gui-smoke-disabled']);
    control.disabled = false;
    reads = 0;
    const visible = window.__ataraxiaGuiSmokeOperationCoverage().controls[0];
    assert.equal(reads, 1);
    assert.equal(visible.operationState, 'visible');
  } finally { Object.assign(globalThis, previous); }
});
