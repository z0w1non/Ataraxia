import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export function datasetAttributes(dataset) {
  return Object.fromEntries(Object.entries(dataset).map(([key, value]) =>
    ['data-' + key.replace(/[A-Z]/gu, (letter) => '-' + letter.toLowerCase()), value]));
}

export function ConversationMenuItems({ actions, status }) {
  return [...actions.map((action) => element(UiButton, {
    key: action.id, role: 'menuitem', icon: action.icon, disabled: action.disabled,
    'data-menu-operation': action.id,
    ...action.attributes, onClick: action.run ? (event) => action.run(event.currentTarget) : undefined,
  }, action.label)), ...(status ? [element('p', { key: 'recovery-status', role: 'status' }, status)] : [])];
}
