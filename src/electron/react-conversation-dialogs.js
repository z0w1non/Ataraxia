import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export function ConversationImportChoices({ choices, translate }) {
  return choices.map((choice, index) => element('label', { key: choice.id, className: 'ui-label' },
    element('input', { className: 'ui-input', type: 'radio', name: 'conversation-import-choice', value: choice.id,
      'data-conversation-import-choice': '', defaultChecked: index === 0 }),
    element('span', null, choice.title || translate('無題の会話'))));
}

export function ConversationEditFields({ titleId, title, description, body, save, cancel }) {
  return [
    element('h2', { key: 'title', id: titleId }, title),
    element('p', { key: 'description' }, description),
    element('textarea', { key: 'editor', className: 'ui-textarea', 'aria-label': title, rows: 8, defaultValue: body }),
    element('p', { key: 'status', role: 'status', 'aria-live': 'polite' }),
    element('div', { key: 'actions', className: 'conversation-query-edit-actions' },
      element(UiButton, { icon: 'save' }, save),
      element(UiButton, { icon: 'dialog-close' }, cancel)),
  ];
}

export function ConversationDeleteFields({ titleId, title, warning, cancel, remove }) {
  return [
    element('h2', { key: 'title', id: titleId }, title),
    element('p', { key: 'warning' }, warning),
    element('div', { key: 'actions', className: 'conversation-query-edit-actions' },
      element(UiButton, { icon: 'dialog-close' }, cancel),
      element(UiButton, { icon: 'trash' }, remove)),
  ];
}
