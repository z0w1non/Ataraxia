import { createElement as h } from 'react';
import { UiButton } from '../../src/electron/react-ui-components.js';
export function TrialControls({ english }) {
  return h('div', null, h(UiButton, null, english ? 'Save' : '保存'),
    h('input', { 'aria-label': english ? 'Name' : '名前' }),
    h('input', { type: 'checkbox', 'aria-label': english ? 'Enabled' : '有効' }));
}
