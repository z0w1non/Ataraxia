import { applyMarkdownShortcut, resolveMarkdownShortcut } from '../domain/keyboard-shortcuts.js';

export function handleComposerKeyboardShortcut(event, { conversationRequest, expandedEditor, form } = {}) {
  if (!event || event.defaultPrevented || event.isComposing) return false;
  const target = event.target;
  const isPrimaryComposer = target === conversationRequest;
  const isExpandedComposer = target === expandedEditor;
  if (!isPrimaryComposer && !isExpandedComposer) return false;
  if (event.key === 'Enter' && !event.shiftKey && !event.altKey && !event.metaKey) {
    if (typeof form?.requestSubmit !== 'function') throw new TypeError('Composer form must support requestSubmit.');
    event.preventDefault();
    if (isExpandedComposer) conversationRequest.value = target.value;
    form.requestSubmit();
    return true;
  }
  if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return false;

  const format = resolveMarkdownShortcut(event);
  if (!format) return false;
  if (typeof target.value !== 'string' || typeof target.setSelectionRange !== 'function'
      || typeof target.dispatchEvent !== 'function') throw new TypeError('Composer target does not support text editing.');
  event.preventDefault();
  const result = applyMarkdownShortcut(target.value, target.selectionStart, target.selectionEnd - target.selectionStart, format);
  target.value = result.text;
  target.setSelectionRange(result.selectionStart, result.selectionStart + result.selectionLength);
  target.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}
