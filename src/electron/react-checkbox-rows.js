import { createElement as element } from 'react';

export function CheckboxRows({ rows, onChange }) {
  return rows.map(({ id, attributes, checked, description }) =>
    element('label', { key: id, className: 'ui-label' },
      element('input', { ...attributes, className: 'ui-input', type: 'checkbox', value: id,
        defaultChecked: checked === true, onChange }),
      element('span', null, description)));
}
