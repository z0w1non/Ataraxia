import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export function RequestQueueRows({ rows, editText, removeText }) {
  return rows.map(({ id, summary, editLabel, removeLabel }) => element('li', {
    key: id, className: 'request-queue-entry', 'data-queued-request-id': id,
  }, element('span', { className: 'list-description-preview', tabIndex: 0, role: 'group', 'aria-label': summary, 'data-tooltip': summary }, summary),
  element(UiButton, { 'data-request-queue-action': 'edit', 'data-queued-request-id': id, label: editLabel }, editText),
  element(UiButton, { 'data-request-queue-action': 'remove', 'data-queued-request-id': id, label: removeLabel }, removeText)));
}

export function SnapshotRows({ rows, emptyText, onAction }) {
  if (!rows.length) return element('li', null, emptyText);
  return rows.map(({ id, name, captured, actions }) => element('li', { key: id },
    element('div', null, element('strong', null, name), element('small', null, captured)),
    element('div', { className: 'session-snapshot-item-actions' }, actions.map(({ operation, text, label }) =>
      element(UiButton, { key: operation, 'data-snapshot-action': operation, label,
        onClick: (event) => onAction(operation, id, event.currentTarget) }, text)))));
}
