import { createElement } from 'react';
import { UiButton } from './react-ui-components.js';

export function ModelDirectoryRows({ directories, standard, standardLabel, label, onRemove, openLabel, onOpen }) {
  return directories.map((directory, index) => createElement('li', { key: directory, className: 'model-directory-row' },
    createElement('span', { className: 'model-directory-path' }, directory),
    onOpen && createElement(UiButton, { icon: 'folder-open', label: openLabel + ': ' + directory,
      tooltip: openLabel, className: 'icon-button ui-button', onClick: () => onOpen(index) }),
    directory === standard ? createElement('span', {}, standardLabel) : createElement(UiButton, { icon: 'remove-directory-reference', label: label(directory), tooltip: label(directory),
      className: 'icon-button ui-button', onClick: (event) => onRemove(directory, event.currentTarget) })));
}
