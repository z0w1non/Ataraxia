import { createElement } from 'react';
import { UiButton } from './react-ui-components.js';

export function ModelDirectoryRows({ directories, label, onRemove }) {
  return directories.map((directory) => createElement('li', { key: directory, className: 'model-directory-row' },
    createElement('span', { className: 'model-directory-path' }, directory),
    createElement(UiButton, { icon: 'remove-directory-reference', label: label(directory), tooltip: label(directory),
      className: 'icon-button ui-button', onClick: (event) => onRemove(directory, event.currentTarget) })));
}
