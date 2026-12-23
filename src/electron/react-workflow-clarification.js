import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export function WorkflowClarificationForm({ questions, translate, bindForm, bindCancel, bindInput }) {
  return element('form', { className: 'workflow-clarification-form', ref: bindForm },
    element('h2', { id: 'workflow-clarification-title' }, translate('依頼を確認')),
    questions.map(({ id, question }, index) => element('label', { key: id, className: 'ui-label' }, question,
      element('textarea', { className: 'ui-textarea', required: true, maxLength: 4096, ref: (input) => bindInput(index, input) }))),
    element('div', { className: 'dialog-actions' },
      element(UiButton, { ref: bindCancel }, translate('キャンセル')),
      element(UiButton, { type: 'submit' }, translate('回答'))));
}
