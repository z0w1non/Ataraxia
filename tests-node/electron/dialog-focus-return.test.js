import test from 'node:test';
import assert from 'node:assert/strict';
import { connectDialogFocusReturn, DIALOG_FOCUS_RELEASE_DELAY_MS } from '../../src/electron/dialog-focus-return.js';

test('フォーカス参照の保持期限は最後の再試行より後にある', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dialog = control(), target = control();
  target.ownerDocument = dialog.ownerDocument;
  let available = false;
  connectDialogFocusReturn(dialog, () => available ? target : undefined);
  dialog.dispatch('close');
  setTimeout(() => { available = true; }, 700);
  t.mock.timers.tick(750);
  assert.equal(target.ownerDocument.activeElement, target);
  assert.ok(DIALOG_FOCUS_RELEASE_DELAY_MS > 750);
});

function control() {
  return { isConnected: true, disabled: false, handlers: new Map(),
    addEventListener(name, handler) { this.handlers.set(name, handler); },
    removeEventListener(name, handler) { if (this.handlers.get(name) === handler) this.handlers.delete(name); },
    dispatch(name) { this.handlers.get(name)?.(); },
    focus() { this.ownerDocument.activeElement = this; },
    ownerDocument: { activeElement: null } };
}

test('破棄後は保留中のフォーカス再試行を解除し、対象を解決しない', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dialog = control();
  const target = control();
  let resolutions = 0;
  const connection = connectDialogFocusReturn(dialog, () => { resolutions++; return target; });
  dialog.dispatch('close');
  connection.dispose();
  t.mock.timers.tick(1000);
  assert.equal(resolutions, 0);
  assert.equal(target.ownerDocument.activeElement, null);
});

test('dialog close resolves and focuses the intended connected control after native focus restoration', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dialog = control();
  const opener = control();
  const composer = control();
  let target = opener;
  connectDialogFocusReturn(dialog, () => target);
  dialog.dispatch('close');
  t.mock.timers.tick(60);
  assert.equal(opener.ownerDocument.activeElement, opener);
  target = composer;
  dialog.dispatch('close');
  t.mock.timers.tick(60);
  assert.equal(composer.ownerDocument.activeElement, composer);
});

test('dialog focus return does not focus a disconnected or disabled target', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dialog = control();
  const unavailable = control();
  unavailable.disabled = true;
  connectDialogFocusReturn(dialog, () => unavailable);
  dialog.dispatch('close');
  t.mock.timers.tick(60);
  assert.equal(unavailable.ownerDocument.activeElement, null);
});

test('dialog focus return resolves the target after asynchronous close work changes its enabled state', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dialog = control();
  const opener = control();
  const fallback = control();
  opener.ownerDocument = dialog.ownerDocument;
  fallback.ownerDocument = dialog.ownerDocument;
  connectDialogFocusReturn(dialog, () => opener.disabled ? fallback : opener);
  dialog.dispatch('close');
  opener.disabled = true;
  t.mock.timers.tick(60);
  assert.equal(dialog.ownerDocument.activeElement, fallback);
});

test('dialog close does not steal focus if the user moves to another control before restoration completes', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const focusHandlers = new Set();
  const inputHandlers = new Set();
  const document = { activeElement: null, body: {}, addEventListener(name, handler) {
    if (name === 'focusin') focusHandlers.add(handler); else inputHandlers.add(handler);
  }, removeEventListener(_name, handler) { focusHandlers.delete(handler); inputHandlers.delete(handler); } };
  const dialog = control();
  dialog.ownerDocument = document;
  dialog.contains = (element) => element?.insideDialog === true;
  const opener = control();
  opener.ownerDocument = document;
  const destination = control();
  destination.ownerDocument = document;
  const userFocus = control();
  userFocus.ownerDocument = document;
  let target = opener;
  connectDialogFocusReturn(dialog, () => target);
  document.activeElement = opener;
  for (const handler of focusHandlers) handler({ target: opener });
  dialog.open = true;
  const editorFocus = { insideDialog: true };
  document.activeElement = editorFocus;
  dialog.dispatch('close');
  dialog.open = false;
  document.activeElement = opener;
  for (const handler of focusHandlers) handler({ target: opener });
  document.activeElement = userFocus;
  for (const handler of focusHandlers) handler({ target: userFocus });
  for (const handler of inputHandlers) handler({ target: userFocus });
  t.mock.timers.tick(60);
  assert.equal(document.activeElement, userFocus);
  assert.notEqual(document.activeElement, destination);
});

test('dialog close restores its target when native focus restoration lands on another control without user input', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const focusHandlers = new Set();
  const inputHandlers = new Set();
  const document = { activeElement: null, body: {}, addEventListener(name, handler) {
    if (name === 'focusin') focusHandlers.add(handler); else inputHandlers.add(handler);
  }, removeEventListener(_name, handler) { focusHandlers.delete(handler); inputHandlers.delete(handler); } };
  const dialog = control(); dialog.ownerDocument = document;
  dialog.contains = (element) => element?.insideDialog === true;
  const opener = control(); opener.ownerDocument = document;
  const unexpectedInput = control(); unexpectedInput.ownerDocument = document;
  const destination = control(); destination.ownerDocument = document;
  connectDialogFocusReturn(dialog, () => destination);
  document.activeElement = opener;
  for (const handler of focusHandlers) handler({ target: opener });
  dialog.open = false;
  document.activeElement = { insideDialog: true };
  dialog.dispatch('close');
  dialog.open = false;
  document.activeElement = unexpectedInput;
  for (const handler of focusHandlers) handler({ target: unexpectedInput });
  t.mock.timers.tick(60);
  assert.equal(document.activeElement, destination);
});

test('dialog close retries focus when the native dialog restores focus after the first deferred attempt', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  const dialog = control(); dialog.ownerDocument = document;
  const opener = control(); opener.ownerDocument = document;
  const target = control(); target.ownerDocument = document;
  connectDialogFocusReturn(dialog, () => target);
  dialog.dispatch('close');
  setTimeout(() => { document.activeElement = opener; }, 75);
  t.mock.timers.tick(75);
  t.mock.timers.tick(50);
  assert.equal(document.activeElement, target,
    '遅れて届いたnative focus復元後にも利用者操作がなければ起点へ復帰してください');
});

test('dialog close restores focus again when native focus restoration is delayed beyond 350ms', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  const dialog = control(); dialog.ownerDocument = document;
  const opener = control(); opener.ownerDocument = document;
  const target = control(); target.ownerDocument = document;
  connectDialogFocusReturn(dialog, () => target);
  dialog.dispatch('close');
  setTimeout(() => { document.activeElement = opener; }, 650);
  t.mock.timers.tick(650);
  t.mock.timers.tick(150);
  assert.equal(document.activeElement, target,
    'native focus復帰が遅れても、利用者操作がなければ安定した画面起点へ戻してください');
});

test('後から閉じたdialogのfocus復帰が先行dialogの遅延再試行に上書きされない', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const document = { activeElement: null, dialogs: [], addEventListener() {}, removeEventListener() {},
    querySelectorAll() { return this.dialogs.filter((dialog) => dialog.open); } };
  const firstDialog = control(); firstDialog.ownerDocument = document; firstDialog.open = false;
  const secondDialog = control(); secondDialog.ownerDocument = document; secondDialog.open = false;
  document.dialogs = [firstDialog, secondDialog];
  const firstTarget = control(); firstTarget.ownerDocument = document;
  const secondTarget = control(); secondTarget.ownerDocument = document;
  connectDialogFocusReturn(firstDialog, () => firstTarget);
  connectDialogFocusReturn(secondDialog, () => secondTarget);
  firstDialog.dispatch('close');
  setTimeout(() => {
    secondDialog.open = false;
    secondDialog.dispatch('close');
    secondDialog.open = false;
    document.activeElement = firstTarget;
  }, 120);
  t.mock.timers.tick(120);
  t.mock.timers.tick(330);
  assert.equal(document.activeElement, secondTarget,
    '新しいdialogの復帰先を、前のdialogに残ったtimerが取り戻してはいけません');
});

test('古いclose通知と再表示後のfocus再試行は開いているdialogを妨げない', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  const dialog = control(); dialog.ownerDocument = document; dialog.open = false;
  const opener = control(); opener.ownerDocument = document;
  connectDialogFocusReturn(dialog, () => opener);
  dialog.dispatch('close');
  dialog.open = true;
  dialog.dispatch('close');
  t.mock.timers.tick(800);
  assert.equal(document.activeElement, null);
});

test('dialog close ignores a trailing pointer event from the dialog control that just closed it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const handlers = new Map();
  const document = { activeElement: null, addEventListener(name, handler) { handlers.set(name, handler); },
    removeEventListener() {} };
  const dialog = control(); dialog.ownerDocument = document;
  const opener = control(); opener.ownerDocument = document;
  const closeButton = { insideDialog: true };
  dialog.contains = (element) => element?.insideDialog === true;
  connectDialogFocusReturn(dialog, () => opener);
  dialog.dispatch('close');
  handlers.get('pointerdown')({ target: closeButton });
  t.mock.timers.tick(60);
  assert.equal(document.activeElement, opener,
    'close操作自身の遅延pointer eventでfocus復帰を抑止しないでください');
});
