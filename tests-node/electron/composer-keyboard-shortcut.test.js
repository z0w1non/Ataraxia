import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { handleComposerKeyboardShortcut } from '../../src/electron/composer-keyboard-shortcut.js';

function fixture() {
  const request = { value: '', tagName: 'TEXTAREA', selectionStart: 0, selectionEnd: 0, changed: 0,
    dispatchEvent() { this.changed += 1; }, setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; } };
  const expanded = { value: '', tagName: 'TEXTAREA', selectionStart: 0, selectionEnd: 0,
    dispatchEvent() {}, setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; } };
  const form = { submits: 0, requestSubmit() { this.submits += 1; } };
  return { request, expanded, form, conversationRequest: request, expandedEditor: expanded };
}

function key(target, overrides = {}) {
  return { key: 'Enter', target, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false,
    isComposing: false, defaultPrevented: false, prevented: false,
    preventDefault() { this.prevented = true; }, ...overrides };
}

test('only plain Ctrl+Enter submits the primary composer, and expanded text is copied first', () => {
  const ui = fixture();
  ui.expanded.value = 'expanded request';
  const event = key(ui.expanded, { ctrlKey: true });
  assert.equal(handleComposerKeyboardShortcut(event, ui), true);
  assert.equal(event.prevented, true);
  assert.equal(ui.request.value, 'expanded request');
  assert.equal(ui.form.submits, 1);

  const plain = key(ui.request);
  assert.equal(handleComposerKeyboardShortcut(plain, ui), true);
  assert.equal(plain.prevented, true);
  for (const modifiers of [{ shiftKey: true }, { ctrlKey: true, shiftKey: true }, { ctrlKey: true, altKey: true },
    { ctrlKey: true, metaKey: true }, { ctrlKey: true, isComposing: true }]) {
    const untouched = key(ui.request, modifiers);
    assert.equal(handleComposerKeyboardShortcut(untouched, ui), false);
    assert.equal(untouched.prevented, false);
  }
  assert.equal(ui.form.submits, 2);
});

test('the Electron document keydown route delegates to the tested composer adapter', async () => {
  const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(renderer, /import\s*\{\s*handleComposerKeyboardShortcut\s*\}\s*from\s*['"]\.\/composer-keyboard-shortcut\.js['"]/u);
  assert.match(renderer, /document\.addEventListener\('keydown',[\s\S]{0,500}handleComposerKeyboardShortcut\(event,\s*\{\s*conversationRequest,\s*expandedEditor:\s*document\.querySelector\('#expanded-composer-editor'\),\s*form:\s*conversationForm\s*\}\)/u);
});
