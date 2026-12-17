import test from 'node:test';
import assert from 'node:assert/strict';
import { captureGuiAccessibilityAudit, assessGuiAccessibilityAudit } from '../../src/electron/gui-smoke-accessibility.js';
import { assessGuiDialogAccessibilityAudit } from '../../src/electron/gui-smoke-dialog-accessibility.js';

const nodes = [
  { role: { value: 'navigation' }, name: { value: 'Projects' } },
  { role: { value: 'button' }, name: { value: 'Open' }, backendDOMNodeId: 4 },
];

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
