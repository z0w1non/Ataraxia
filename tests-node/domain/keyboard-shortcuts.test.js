import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMarkdownShortcut, isFormInputTarget, resolveMarkdownShortcut, resolveWindowShortcut,
  shouldSuppressWindowShortcut } from '../../src/domain/keyboard-shortcuts.js';

test('maps only unmodified Ctrl+N/K/L/comma window combinations', () => {
  const resolve = (key, modifiers = {}) => resolveWindowShortcut({ key, ctrlKey: true, ...modifiers });
  assert.equal(resolve('n'), 'new_session');
  assert.equal(resolve('K'), 'focus_session_search');
  assert.equal(resolve('l'), 'focus_request');
  assert.equal(resolve(',', { code: 'Comma' }), 'toggle_settings');
  assert.equal(resolve('x'), null);
  assert.equal(resolve('n', { shiftKey: true }), null);
  assert.equal(resolve('n', { altKey: true }), null);
  assert.equal(resolve('n', { metaKey: true }), null);
  assert.equal(resolve('n', { ctrlKey: false }), null);
  assert.equal(resolve('n', { isComposing: true }), null);
});

test('maps Markdown shortcuts only for a plain Ctrl modifier', () => {
  assert.equal(resolveMarkdownShortcut({ key: 'b', ctrlKey: true }), 'bold');
  assert.equal(resolveMarkdownShortcut({ key: 'I', ctrlKey: true }), 'italic');
  assert.equal(resolveMarkdownShortcut({ key: 'k', ctrlKey: true }), 'inline_code');
  assert.equal(resolveMarkdownShortcut({ key: 'b', ctrlKey: true, shiftKey: true }), null);
  assert.equal(resolveMarkdownShortcut({ key: 'i', ctrlKey: true, altKey: true }), null);
});

test('identifies form input targets that must keep native editing shortcuts', () => {
  assert.equal(isFormInputTarget({ tagName: 'INPUT' }), true);
  assert.equal(isFormInputTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isFormInputTarget({ tagName: 'SELECT' }), true);
  assert.equal(isFormInputTarget({ isContentEditable: true }), true);
  assert.equal(isFormInputTarget({ tagName: 'BUTTON' }), false);
  assert.equal(isFormInputTarget(null), false);
});

test('suppresses window shortcuts in editors but permits the documented search-field shortcut context', () => {
  assert.equal(shouldSuppressWindowShortcut({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(shouldSuppressWindowShortcut({ tagName: 'TEXTAREA' }), true);
  assert.equal(shouldSuppressWindowShortcut({ tagName: 'SELECT' }), true);
  assert.equal(shouldSuppressWindowShortcut({ tagName: 'INPUT', type: 'search' }), false);
  assert.equal(shouldSuppressWindowShortcut({ tagName: 'TEXTAREA' }, { composerTarget: true }), false);
  assert.equal(shouldSuppressWindowShortcut({ tagName: 'BUTTON' }), false);
});

test('wraps and unwraps selected Markdown text and places the caret inside empty markers', () => {
  assert.deepEqual(applyMarkdownShortcut('Please review this line', 7, 6, 'bold'),
    { text: 'Please **review** this line', selectionStart: 9, selectionLength: 6, removed: false });
  assert.deepEqual(applyMarkdownShortcut('abc', 1, 0, 'inline_code'),
    { text: 'a``bc', selectionStart: 2, selectionLength: 0, removed: false });
  assert.deepEqual(applyMarkdownShortcut('**bold**', 2, 4, 'bold'),
    { text: 'bold', selectionStart: 0, selectionLength: 4, removed: true });
});

test('rejects invalid text selection and unsupported formatting operations', () => {
  assert.throws(() => applyMarkdownShortcut('abc', 3, 1, 'bold'), RangeError);
  assert.throws(() => applyMarkdownShortcut('abc', 0, 1, 'underline'), TypeError);
});
