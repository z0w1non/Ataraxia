const markdownFormats = Object.freeze({ bold: '**', italic: '*', inline_code: '`' });

function hasOnlyControlModifier(event) {
  return Boolean(event?.ctrlKey) && !event.shiftKey && !event.altKey && !event.metaKey && !event.isComposing;
}

export function isFormInputTarget(target) {
  if (!target) return false;
  const tagName = String(target.tagName ?? '').toUpperCase();
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT'
    || target.isContentEditable === true;
}

export function shouldSuppressWindowShortcut(target, { composerTarget = false } = {}) {
  return !composerTarget && isFormInputTarget(target) && String(target.type ?? '').toLowerCase() !== 'search';
}

export function resolveWindowShortcut(event) {
  if (!hasOnlyControlModifier(event)) return null;
  switch (String(event.key ?? '').toLowerCase()) {
    case 'n': return 'new_session';
    case 'k': return 'focus_session_search';
    case 'l': return 'focus_request';
    case ',': return 'toggle_settings';
    default: return event.code === 'Comma' ? 'toggle_settings' : null;
  }
}

export function resolveMarkdownShortcut(event) {
  if (!hasOnlyControlModifier(event)) return null;
  switch (String(event.key ?? '').toLowerCase()) {
    case 'b': return 'bold';
    case 'i': return 'italic';
    case 'k': return 'inline_code';
    default: return null;
  }
}

export function applyMarkdownShortcut(text, selectionStart, selectionLength, format) {
  if (typeof text !== 'string' || !Number.isSafeInteger(selectionStart) || !Number.isSafeInteger(selectionLength)
      || selectionStart < 0 || selectionLength < 0 || selectionStart > text.length
      || selectionLength > text.length - selectionStart) throw new RangeError('Markdown selection is outside the composer text.');
  const marker = markdownFormats[format];
  if (!marker) throw new TypeError('Markdown formatting operation is unsupported.');
  const prefixStart = selectionStart - marker.length;
  const suffixStart = selectionStart + selectionLength;
  const wrapped = prefixStart >= 0 && text.slice(prefixStart, selectionStart) === marker
    && text.slice(suffixStart, suffixStart + marker.length) === marker;
  if (wrapped) {
    return { text: text.slice(0, prefixStart) + text.slice(selectionStart, suffixStart)
      + text.slice(suffixStart + marker.length), selectionStart: prefixStart, selectionLength, removed: true };
  }
  return { text: text.slice(0, selectionStart) + marker + text.slice(selectionStart, suffixStart)
    + marker + text.slice(suffixStart), selectionStart: selectionStart + marker.length, selectionLength, removed: false };
}
