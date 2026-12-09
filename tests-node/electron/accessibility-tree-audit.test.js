import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeAccessibilityTree, summarizeDialogAccessibilityTree, summarizeNavigationLandmarks } from '../../src/electron/accessibility-tree-audit.js';

test('Chromium accessibility treeの実公開role/nameから操作対象の無名要素を報告する', () => {
  const result = summarizeAccessibilityTree([
    { role: { value: 'button' }, name: { value: 'Save project' }, ignored: false, backendDOMNodeId: 11 },
    { role: { value: 'button' }, name: { value: '' }, ignored: false, backendDOMNodeId: 12 },
    { role: { value: 'textbox' }, name: { value: 'Request' }, ignored: false, backendDOMNodeId: 13 },
    { role: { value: 'generic' }, name: { value: '' }, ignored: false, backendDOMNodeId: 14,
      properties: [{ name: 'focusable', value: { value: true } }] },
    { role: { value: 'button' }, name: { value: '' }, ignored: true, backendDOMNodeId: 15 },
    { role: { value: 'paragraph' }, name: { value: '' }, ignored: false, backendDOMNodeId: 16 },
  ]);
  assert.deepEqual(result, {
    inspectedCount: 4,
    unnamed: [{ role: 'button', backendDOMNodeId: 12 }, { role: 'generic', backendDOMNodeId: 14 }],
  });
});

test('Chromium accessibility監査は不正なtreeを合格扱いしない', () => {
  assert.throws(() => summarizeAccessibilityTree(null), /accessibility tree/u);
  assert.throws(() => summarizeAccessibilityTree([{ role: { value: 'button' }, ignored: false }]), /accessibility node/u);
});

test('Chromium accessibility treeのnavigation landmark数と名前付き状態を集計する', () => {
  assert.deepEqual(summarizeNavigationLandmarks([
    { role: { value: 'navigation' }, name: { value: 'Projects and sessions' }, ignored: false },
    { role: { value: 'navigation' }, name: { value: '' }, ignored: false },
    { role: { value: 'navigation' }, name: { value: '' }, ignored: true },
    { role: { value: 'main' }, name: { value: '' }, ignored: false },
  ]), { count: 2, namedCount: 1, unnamedCount: 1 });
  assert.throws(() => summarizeNavigationLandmarks(null), /accessibility tree/u);
});

test('実表示dialogのChromium role/nameを検査し、無名または欠落を識別する', () => {
  assert.deepEqual(summarizeDialogAccessibilityTree([
    { role: { value: 'dialog' }, name: { value: 'Delete project' }, ignored: false },
    { role: { value: 'dialog' }, name: { value: '' }, ignored: false },
    { role: { value: 'dialog' }, name: { value: 'Hidden' }, ignored: true },
  ]), { dialogCount: 2, dialogNames: ['Delete project'],
    unnamedDialogs: [{ role: 'dialog', backendDOMNodeId: undefined }],
    interactive: { inspectedCount: 0, unnamed: [] } });
  const controls = summarizeDialogAccessibilityTree([
    { role: { value: 'dialog' }, name: { value: 'Delete project' }, ignored: false },
    { role: { value: 'button' }, name: { value: 'Projectを削除する' }, ignored: false, backendDOMNodeId: 11 },
    { role: { value: 'textbox' }, name: { value: '' }, ignored: false, backendDOMNodeId: 12 },
  ]);
  assert.deepEqual(controls.interactive.unnamed, [{ role: 'textbox', backendDOMNodeId: 12 }]);
  assert.deepEqual(summarizeDialogAccessibilityTree([]), { dialogCount: 0, dialogNames: [],
    unnamedDialogs: [], interactive: { inspectedCount: 0, unnamed: [] } });
});
