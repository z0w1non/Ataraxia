import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export function BackgroundImages({ images, selected, onSelect }) {
  return images.map((item) => element('li', { key: item.id, className: 'background-image-item' },
    element('button', { type: 'button', className: 'background-image-choice', 'data-kind': item.kind ?? 'image', 'aria-pressed': String(selected === item.id),
      'aria-label': item.name, 'data-tooltip': item.name, onClick: (event) => onSelect(item, event.currentTarget) },
    element('img', { className: 'background-image-thumbnail', alt: '' }),
    element('span', { className: 'background-image-name' }, item.name))));
}

export function BackgroundFolders({ folders, label, onRemove, openLabel, onOpen }) {
  return folders.map((item) => element('li', { key: item.id, className: 'model-directory-row' },
    element('span', { className: 'model-directory-path' }, item.name),
    onOpen && element(UiButton, { className: 'icon-button ui-button', icon: 'folder-open',
      label: openLabel + ': ' + item.name, tooltip: openLabel, onClick: () => onOpen(item) }),
    element(UiButton, { className: 'icon-button ui-button', icon: 'remove-directory-reference',
      label: label(item), tooltip: label(item), onClick: (event) => onRemove(item, event.currentTarget) })));
}
