import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export function EmojiCategories({ categories, labels, onSelect }) {
  return categories.map((category) => element('section', { key: category.label_key, className: 'emoji-picker-category' },
    element('h4', null, labels[category.label_key] ?? category.label_key),
    element('div', { className: 'emoji-picker-options' }, category.emojis.map((emoji) =>
      element(UiButton, { key: emoji, 'data-emoji': emoji, label: emoji, onClick: () => onSelect(emoji) }, emoji)))));
}

export function FollowUpChoices({ suggestions, selectedIndex = -1, onSelect }) {
  return suggestions.map((text, index) => element(UiButton, { key: index, 'aria-pressed': index === selectedIndex,
    onClick: () => onSelect(index, text) }, text));
}
