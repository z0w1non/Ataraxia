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

test('dialog close does not steal focus if the user moves to another control before restoration completes', async () => {
  const focusHandlers = new Set();
  const document = { activeElement: null, body: {}, addEventListener(_name, handler) { focusHandlers.add(handler); },
    removeEventListener(_name, handler) { focusHandlers.delete(handler); } };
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
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(document.activeElement, userFocus);
  assert.notEqual(document.activeElement, destination);
});
