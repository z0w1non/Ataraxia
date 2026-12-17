export const conversationQuoteMaximumCharacters = 1500;

export function resolveConversationQuoteSelection(saved, draftText, selectionStart, selectionEnd) {
  if (saved?.draftText === draftText) return saved;
  return { draftText, selectionStart, selectionLength: Math.max(0, selectionEnd - selectionStart) };
}

function quoteBoundaryPrefix(before) {
  if (!before || /(?:\r?\n){2}$/u.test(before)) return '';
  return /(?:\r?\n)$/u.test(before) ? '\n' : '\n\n';
}

function quoteBoundarySuffix(after) {
  if (!after || /^(?:\r?\n){2}/u.test(after)) return '';
  return /^(?:\r?\n)/u.test(after) ? '\n' : '\n\n';
}

export function createConversationQuoteInsertion({ excerpt, draftText, selectionStart, selectionLength }) {
  if (typeof excerpt !== 'string' || !excerpt.trim()) {
    throw new TypeError('A conversation quote must contain selected text.');
  }
  if (excerpt.length > conversationQuoteMaximumCharacters) {
    throw new RangeError(`Conversation quote exceeds the ${conversationQuoteMaximumCharacters} character limit.`);
  }
  if (typeof draftText !== 'string' || !Number.isSafeInteger(selectionStart) || !Number.isSafeInteger(selectionLength)
      || selectionStart < 0 || selectionLength < 0 || selectionStart > draftText.length
      || selectionLength > draftText.length - selectionStart) {
    throw new RangeError('Composer selection is outside the current draft.');
  }

  const normalizedExcerpt = excerpt.replace(/\r\n?/gu, '\n');
  const quotedText = normalizedExcerpt.split('\n').map((line) => `> ${line}`).join('\n');
  const before = draftText.slice(0, selectionStart);
  const after = draftText.slice(selectionStart + selectionLength);
  const insertedText = `${quoteBoundaryPrefix(before)}${quotedText}${quoteBoundarySuffix(after)}`;
  return {
    text: `${before}${insertedText}${after}`,
    inserted_text: insertedText,
    caret_index: selectionStart + insertedText.length,
  };
}
