import test from 'node:test';
import assert from 'node:assert/strict';
import { connectEmojiPickerDialog } from '../../src/electron/emoji-picker-dialog.js';

for (const action of ['button', 'escape']) {
  test(`絵文字の取消（${action}）は入力位置とフォーカスを復元する`, () => {
    const openButton = new EventTarget();
    const closeButton = new EventTarget();
    const dialog = new EventTarget();
    const calls = [];
    const composer = { selectionStart: 2, selectionEnd: 5, focus: () => calls.push('focus'),
      setSelectionRange: (...range) => calls.push(range) };
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = (reason) => { dialog.open = false; calls.push(reason); };
    const disconnect = connectEmojiPickerDialog({ openButton, closeButton, dialog, composer,
      firstOption: () => ({ focus: () => calls.push('option') }) });
    openButton.dispatchEvent(new Event('click'));
    composer.selectionStart = 0;
    composer.selectionEnd = 0;
    const event = new Event('cancel', { cancelable: true });
    if (action === 'button') closeButton.dispatchEvent(new Event('click'));
    else { dialog.dispatchEvent(event); assert.equal(event.defaultPrevented, true); }
    assert.deepEqual(calls, ['option', 'cancelled', 'focus', [2, 5]]);
    assert.equal(dialog.open, false);
    disconnect();
    openButton.dispatchEvent(new Event('click'));
    assert.equal(dialog.open, false);
  });
}
