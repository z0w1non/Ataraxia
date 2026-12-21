import test from 'node:test';
import assert from 'node:assert/strict';
import { captureGuiAccessibilityAudit, assessGuiAccessibilityAudit, assessGuiAccessibleNames } from '../../src/electron/gui-smoke-accessibility.js';
import { assessGuiDialogAccessibilityAudit } from '../../src/electron/gui-smoke-dialog-accessibility.js';

const nodes = [
  { role: { value: 'navigation' }, name: { value: 'Projects' } },
  { role: { value: 'button' }, name: { value: 'Open' }, backendDOMNodeId: 4 },
];

test('表示名の合否はDOMと実ツリーと全ダイアログの証拠を必要とする', () => {
  const view = { inspectedCount: 1, unnamed: [], navigationLandmarks: { count: 1, unnamedCount: 0 } };
  const dom = { mainView: { unnamed: [] }, settingsView: { unnamed: [] }, mountedDom: { unnamed: [] }, viewRestored: true };
  const ax = { mainView: view, settingsView: view, expectedDialogIds: ['a', 'b'],
    expectedConfirmationDialogIds: ['b'], dialogs: ['a', 'b'].map((id) => ({ id, dialogCount: 1,
      dialogNames: ['Dialog'], unnamedDialogs: [], interactive: { unnamed: [] } })),
    confirmationDialogs: [{ id: 'b', initialFocusIsCancel: true, escapeCloses: true }] };
  assert.equal(assessGuiAccessibleNames(dom, ax), true);
  for (const change of [
    (d) => { d.viewRestored = false; }, (d) => { d.mountedDom.unnamed.push('button'); },
    (_, a) => { a.settingsView.navigationLandmarks.count = 0; },
    (_, a) => { a.dialogs[1].id = 'a'; }, (_, a) => { a.confirmationDialogs[0].escapeCloses = false; },
  ]) {
    const d = structuredClone(dom), a = structuredClone(ax);
    change(d, a);
    assert.equal(assessGuiAccessibleNames(d, a), false);
  }
  assert.equal(assessGuiAccessibleNames({}, {}), false);
});

test('アクセシビリティ監査は取得後に自分の接続だけを解放する', async () => {
  const calls = [];
  let attached = false;
  const debuggerSession = { isAttached: () => attached, attach: (version) => { attached = true; calls.push(version); },
    detach: () => { attached = false; calls.push('detach'); }, sendCommand: async (command) => {
      calls.push(command); return command === 'Accessibility.getFullAXTree' ? { nodes } : {};
    } };
  const audit = await captureGuiAccessibilityAudit({ debugger: debuggerSession });
  assert.deepEqual(calls, ['1.3', 'Accessibility.enable', 'Accessibility.getFullAXTree', 'Accessibility.disable', 'detach']);
  assert.equal(assessGuiAccessibilityAudit({ mainView: audit, settingsView: audit }), true);
  assert.equal(assessGuiAccessibilityAudit({ mainView: audit }), false);
  assert.equal(assessGuiAccessibilityAudit({ mainView: audit, settingsView: { ...audit,
    navigationLandmarks: { count: 0, unnamedCount: 0 } } }), false);
});

test('取得失敗時も既存のデバッガ接続は切断しない', async () => {
  const calls = [];
  const debuggerSession = { isAttached: () => true, detach: () => calls.push('detach'),
    sendCommand: async (command) => { calls.push(command); if (command.endsWith('getFullAXTree')) throw new Error('failed'); } };
  await assert.rejects(() => captureGuiAccessibilityAudit({ debugger: debuggerSession }), /failed/u);
  assert.deepEqual(calls, ['Accessibility.enable', 'Accessibility.getFullAXTree', 'Accessibility.disable']);
});

test('全ダイアログと確認取消の監査結果をID単位で照合する', () => {
  const audit = { expectedDialogIds: ['a', 'b'], expectedConfirmationDialogIds: ['b'],
    dialogs: ['a', 'b'].map((id) => ({ id, dialogCount: 1, dialogNames: ['Dialog'], unnamedDialogs: [],
      interactive: { inspectedCount: 1, unnamed: [] } })),
    confirmationDialogs: [{ id: 'b', initialFocusIsCancel: true, escapeCloses: true }] };
  assert.equal(assessGuiDialogAccessibilityAudit(audit), true);
  const missing = structuredClone(audit);
  missing.dialogs[1].id = 'a';
  assert.equal(assessGuiDialogAccessibilityAudit(missing), false);
  missing.dialogs[1].id = 'b';
  missing.confirmationDialogs[0].escapeCloses = false;
  assert.equal(assessGuiDialogAccessibilityAudit(missing), false);
  assert.equal(assessGuiDialogAccessibilityAudit({}), false);
});

test('代表監査は全DOM記録と構造別実ツリーおよび全確認操作を照合する', () => {
  const audit = {
    dialogProbeMode: 'representative',
    expectedDialogIds: ['a', 'b', 'confirm'],
    expectedConfirmationDialogIds: ['confirm'],
    dialogProbeRecords: [
      { id: 'a', signature: 'form', valid: true },
      { id: 'b', signature: 'form', valid: true },
      { id: 'confirm', signature: 'confirm', valid: true, confirmation: true },
    ],
    dialogs: ['a', 'confirm'].map((id) => ({ id, dialogCount: 1, dialogNames: ['Dialog'],
      unnamedDialogs: [], interactive: { unnamed: [] } })),
    confirmationDialogs: [{ id: 'confirm', initialFocusIsCancel: true, escapeCloses: true }],
  };
  assert.equal(assessGuiDialogAccessibilityAudit(audit), true);
  const invalid = structuredClone(audit);
  invalid.dialogProbeRecords[1].valid = false;
  assert.equal(assessGuiDialogAccessibilityAudit(invalid), false);
  invalid.dialogProbeRecords[1].valid = true;
  invalid.dialogProbeRecords[1].signature = 'different';
  assert.equal(assessGuiDialogAccessibilityAudit(invalid), false);
  delete invalid.dialogProbeMode;
  assert.equal(assessGuiDialogAccessibilityAudit(invalid), false);
});
