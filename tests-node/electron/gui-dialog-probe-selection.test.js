import test from 'node:test';
import assert from 'node:assert/strict';
import { selectDialogAccessibilityProbes } from '../../src/electron/gui-dialog-probe-selection.js';

test('同じ構造は代表を選び、確認と異なる構造は個別に検査する', () => {
  const records = [
    { id: 'a', signature: 'form', valid: true },
    { id: 'b', signature: 'form', valid: true },
    { id: 'confirm', signature: 'form', valid: true, confirmation: true },
    { id: 'other', signature: 'list', valid: true },
  ];
  assert.deepEqual(selectDialogAccessibilityProbes(records), ['a', 'confirm', 'other']);
  assert.deepEqual(selectDialogAccessibilityProbes(records, 'full'), ['a', 'b', 'confirm', 'other']);
});

test('未確認の名前、重複ID、未知のモードは代表化しない', () => {
  assert.throws(() => selectDialogAccessibilityProbes([{ id: 'a', signature: 'form', valid: false }]));
  assert.throws(() => selectDialogAccessibilityProbes([
    { id: 'a', signature: 'form', valid: true }, { id: 'a', signature: 'form', valid: true },
  ]));
  assert.throws(() => selectDialogAccessibilityProbes([{ id: 'a', signature: 'form', valid: true }], 'unknown'));
});
