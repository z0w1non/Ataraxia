import test from 'node:test';
import assert from 'node:assert/strict';
import { getEmojiCategories, insertCatalogEmoji } from '../../src/domain/emoji-picker.js';

test('keeps the six localized categories and their unique local emoji catalog', () => {
  const categories = getEmojiCategories();
  const all = categories.flatMap((category) => category.emojis);
  assert.deepEqual(categories.map((category) => category.label_key), [
    'gui_emoji_category_faces', 'gui_emoji_category_gestures', 'gui_emoji_category_symbols',
    'gui_emoji_category_nature', 'gui_emoji_category_food', 'gui_emoji_category_objects',
  ]);
  assert.equal(categories.length, 6);
  assert.ok(all.length >= 40);
  assert.equal(new Set(all).size, all.length);
  categories[0].emojis.pop();
  assert.equal(getEmojiCategories()[0].emojis.length, 10);
});

test('inserts one catalog emoji at the caret or replaces only the selection', () => {
  assert.deepEqual(insertCatalogEmoji('Draft text', '🤔', 6, 0), {
    text: 'Draft 🤔text', selection_start: 8, selection_length: 0, emoji: '🤔',
  });
  assert.deepEqual(insertCatalogEmoji('Draft text', '👍', 0, 6), {
    text: '👍text', selection_start: 2, selection_length: 0, emoji: '👍',
  });
  assert.deepEqual(insertCatalogEmoji('Draft', '❤️', 5, 0), {
    text: 'Draft❤️', selection_start: 7, selection_length: 0, emoji: '❤️',
  });
  assert.deepEqual(insertCatalogEmoji('', '😀', 0, 0), {
    text: '😀', selection_start: 2, selection_length: 0, emoji: '😀',
  });
});

test('rejects unknown or multiple emoji and invalid selections', () => {
  assert.throws(() => insertCatalogEmoji('Draft', '🛸', 0, 0), TypeError);
  assert.throws(() => insertCatalogEmoji('Draft', '😀😀', 0, 0), TypeError);
  assert.throws(() => insertCatalogEmoji('Draft', '😀', 6, 0), RangeError);
  assert.throws(() => insertCatalogEmoji('Draft', '😀', 0, -1), RangeError);
});
