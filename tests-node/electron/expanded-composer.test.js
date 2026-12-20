import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectExpandedComposer } from '../../src/electron/expanded-composer.js';

test('composer grows with content within bounds and the GUI smoke verifies growth and shrinkage', async () => {
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const rule = css.match(/#conversation-request\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(rule, /field-sizing:\s*content/u);
  assert.match(rule, /min-height:\s*3rem/u);
  assert.match(rule, /max-height:\s*10rem/u);
  assert.match(rule, /overflow-y:\s*auto/u);
  assert.match(main, /composerBoundedHeight/u);
  assert.match(main, /expandedComposerOperation\s*=[\s\S]{0,350}composerBoundedHeight/u);
});

function fixture(initial = '') {
  const controls = {};
  const make = () => ({ value: '', hidden: false, disabled: false, open: false, handlers: {},
    addEventListener(name, handler) { this.handlers[name] = handler; },
    dispatch(name) { this.handlers[name]?.({ preventDefault() {} }); },
    dispatchEvent(event) { this.handlers[event.type]?.({ preventDefault() {} }); },
    focus() { controls.focused = this; },
    showModal() { this.open = true; },
    close() { this.open = false; this.handlers.close?.({}); },
  });
  controls.draft = make(); controls.expandButton = make(); controls.dialog = make(); controls.editor = make(); controls.closeButton = make();
  controls.draft.value = initial;
  controls.api = connectExpandedComposer(controls);
  return controls;
}

test('expanded editor appears only for multiline draft and tracks source edits', () => {
  const ui = fixture('single line');
  assert.equal(ui.expandButton.hidden, true);
  ui.draft.value = 'one\ntwo'; ui.draft.dispatch('input');
  assert.equal(ui.expandButton.hidden, false);
  ui.draft.value = 'single again'; ui.draft.dispatch('input');
  assert.equal(ui.expandButton.hidden, true);
});

test('opening copies draft and expanded edits update the original without submitting', () => {
  const ui = fixture('first\nsecond');
  ui.expandButton.dispatch('click');
  assert.equal(ui.dialog.open, true);
  assert.equal(ui.editor.value, ui.draft.value);
  assert.equal(ui.focused, ui.editor);
  ui.editor.value = 'edited\nrequest'; ui.editor.dispatch('input');
  assert.equal(ui.draft.value, 'edited\nrequest');
  assert.equal(ui.expandButton.hidden, false);
});

test('dialog close retains synchronized draft and hidden/disabled drafts cannot open it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ui = fixture('one\ntwo');
  ui.expandButton.dispatch('click');
  ui.editor.value = 'kept\ntext'; ui.editor.dispatch('input');
  ui.closeButton.dispatch('click');
  t.mock.timers.tick(60);
  assert.equal(ui.dialog.open, false);
  assert.equal(ui.draft.value, 'kept\ntext');
  assert.equal(ui.focused, ui.expandButton, 'close returns keyboard focus to the control that opened the editor');
  ui.draft.disabled = true; ui.draft.dispatch('input');
  assert.equal(ui.expandButton.hidden, true);
  ui.expandButton.dispatch('click');
  assert.equal(ui.dialog.open, false);
});
