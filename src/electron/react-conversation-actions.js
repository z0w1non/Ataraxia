import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';
import { datasetAttributes } from './react-conversation-menu.js';

export function ConversationActions({ actions, translate }) {
  const button = (action, index) => element(UiButton, { key: index, icon: action.icon, label: action.label,
    tooltip: action.label, className: 'ui-button icon-button', disabled: action.disabled,
    ...datasetAttributes(action.data), ...(action.pressed == null ? {} : { 'aria-pressed': String(action.pressed) }) });
  return actions.map((action, index) => action.kind === 'group'
    ? element('div', { key: index, className: 'conversation-candidate-actions', 'data-may-disable': 'true',
      role: 'group', 'aria-label': translate('回答候補の操作') }, action.buttons.map(button))
    : button(action, index));
}
