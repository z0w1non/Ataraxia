const categories = Object.freeze([
  Object.freeze({ label_key: 'gui_emoji_category_faces', emojis: Object.freeze(['😀', '😄', '😅', '😂', '🙂', '🙃', '🤔', '😢', '😮', '❤️']) }),
  Object.freeze({ label_key: 'gui_emoji_category_gestures', emojis: Object.freeze(['👍', '👎', '🙏', '👏', '👋', '🤝', '💪', '👀']) }),
  Object.freeze({ label_key: 'gui_emoji_category_symbols', emojis: Object.freeze(['✅', '❌', '⚠️', '❓', 'ℹ️', '🔍', '📌', '🔒']) }),
  Object.freeze({ label_key: 'gui_emoji_category_nature', emojis: Object.freeze(['🌱', '🌳', '🌞', '🌧️', '❄️', '🔥', '🌊', '🌈']) }),
  Object.freeze({ label_key: 'gui_emoji_category_food', emojis: Object.freeze(['🍎', '☕', '🍵', '🍞', '🥗', '🍚', '🍰', '💧']) }),
  Object.freeze({ label_key: 'gui_emoji_category_objects', emojis: Object.freeze(['📎', '📄', '💡', '📦', '🧭', '📝', '📊', '⏰']) }),
]);
const approvedEmojis = new Set(categories.flatMap(({ emojis }) => emojis));

export function getEmojiCategories() {
  return categories.map(({ label_key, emojis }) => ({ label_key, emojis: [...emojis] }));
}

export function insertCatalogEmoji(draft, emoji, selectionStart, selectionLength = 0) {
  if (typeof draft !== 'string' || typeof emoji !== 'string' || !approvedEmojis.has(emoji)
      || [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(emoji)].length !== 1) {
    throw new TypeError('Emoji insertion accepts one character from the local picker catalog only.');
  }
  if (!Number.isSafeInteger(selectionStart) || !Number.isSafeInteger(selectionLength)
      || selectionStart < 0 || selectionLength < 0 || selectionStart > draft.length
      || selectionLength > draft.length - selectionStart) {
    throw new RangeError('Emoji selection is outside the composer text.');
  }
  return {
    text: draft.slice(0, selectionStart) + emoji + draft.slice(selectionStart + selectionLength),
    selection_start: selectionStart + emoji.length,
    selection_length: 0,
    emoji,
  };
}
