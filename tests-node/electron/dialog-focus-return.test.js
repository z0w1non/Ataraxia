import test from 'node:test';
import assert from 'node:assert/strict';
import { connectDialogFocusReturn } from '../../src/electron/dialog-focus-return.js';

function control() {
  return { isConnected: true, disabled: false, handlers: new Map(),
    addEventListener(name, handler) { this.handlers.set(name, handler); },
    removeEventListener(name, handler) { if (this.handlers.get(name) === handler) this.handlers.delete(name); },
    dispatch(name) { this.handlers.get(name)?.(); },
    focus() { this.ownerDocument.activeElement = this; },
    ownerDocument: { activeElement: null } };
}

test('dialog close resolves and focuses the intended connected control after native focus restoration', async () => {
  const dialog = control();
  const opener = control();
  const composer = control();
  let target = opener;
  connectDialogFocusReturn(dialog, () => target);
  dialog.dispatch('close');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(opener.ownerDocument.activeElement, opener);
  target = composer;
  dialog.dispatch('close');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(composer.ownerDocument.activeElement, composer);
});

test('dialog focus return does not focus a disconnected or disabled target', async () => {
  const dialog = control();
  const unavailable = control();
  unavailable.disabled = true;
  connectDialogFocusReturn(dialog, () => unavailable);
  dialog.dispatch('close');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(unavailable.ownerDocument.activeElement, null);
});

test('dialog focus return resolves the target after asynchronous close work changes its enabled state', async () => {
  const dialog = control();
  const opener = control();
  const fallback = control();
  opener.ownerDocument = dialog.ownerDocument;
  fallback.ownerDocument = dialog.ownerDocument;
  connectDialogFocusReturn(dialog, () => opener.disabled ? fallback : opener);
  dialog.dispatch('close');
  opener.disabled = true;
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(dialog.ownerDocument.activeElement, fallback);
});

test('dialog close does not steal focus if the user moves to another control before restoration completes', async () => {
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
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(document.activeElement, userFocus);
  assert.notEqual(document.activeElement, destination);
});

test('dialog close restores its target when native focus restoration lands on another control without user input', async () => {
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
  dialog.open = true;
  document.activeElement = { insideDialog: true };
  dialog.dispatch('close');
  dialog.open = false;
  document.activeElement = unexpectedInput;
  for (const handler of focusHandlers) handler({ target: unexpectedInput });
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(document.activeElement, destination);
});

test('dialog close retries focus when the native dialog restores focus after the first deferred attempt', async () => {
  const document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  const dialog = control(); dialog.ownerDocument = document;
  const opener = control(); opener.ownerDocument = document;
  const target = control(); target.ownerDocument = document;
  connectDialogFocusReturn(dialog, () => target);
  dialog.dispatch('close');
  setTimeout(() => { document.activeElement = opener; }, 75);
  await new Promise((resolve) => setTimeout(resolve, 125));
  assert.equal(document.activeElement, target,
    '遅れて届いたnative focus復元後にも利用者操作がなければ起点へ復帰してください');
});

test('dialog close ignores a trailing pointer event from the dialog control that just closed it', async () => {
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
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(document.activeElement, opener,
    'close操作自身の遅延pointer eventでfocus復帰を抑止しないでください');
});
