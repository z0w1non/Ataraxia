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

test('表示中の操作は実操作か明示的な検査で確認し未確認を残さない', () => {
  const previous = { document: globalThis.document, window: globalThis.window };
  const control = { id: 'row', tagName: 'BUTTON', isConnected: true, disabled: false, hidden: false,
    readOnly: false, parentElement: null, classList: [], getAttribute: () => null,
    getAttributeNames: () => [], closest: () => null, matches: () => false, checkVisibility: () => true };
  try {
    globalThis.document = { querySelectorAll: () => [control], addEventListener() {} };
    globalThis.window = {};
    installGuiSmokeOperationAudit();
    assert.equal(window.__ataraxiaGuiSmokeOperationCoverage().unverifiedVisibleEnabledControlCount, 1);
    assert.throws(() => window.__ataraxiaGuiSmokeMarkInspected(control, 'row-identity', false));
    window.__ataraxiaGuiSmokeMarkInspected(control, 'row-identity', true);
    const coverage = window.__ataraxiaGuiSmokeOperationCoverage();
    assert.equal(coverage.unoperatedVisibleEnabledControlCount, 1);
    assert.equal(coverage.unverifiedVisibleEnabledControlCount, 0);
  } finally { Object.assign(globalThis, previous); }
});
