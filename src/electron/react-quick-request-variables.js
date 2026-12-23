import { createElement as element } from 'react';

export function QuickRequestVariableFields({ fields, translate }) {
  return fields.map((field) => {
    const common = { 'data-variable-name': field.name, required: field.required };
    let control;
    if (field.type === 'select') {
      control = element('select', { ...common, className: 'ui-select', defaultValue: '' },
        element('option', { value: '' }, translate('選択してください')),
        field.options.map((value) => element('option', { key: value, value }, value)));
    } else if (field.type === 'checkbox') {
      control = element('input', { ...common, className: 'ui-input', type: 'checkbox', defaultChecked: field.default === true });
    } else {
      const constraints = Object.fromEntries([['min', field.minimum], ['max', field.maximum], ['step', field.step]]
        .filter(([, value]) => value != null).map(([key, value]) => [key, String(value)]));
      const props = { ...common, className: field.type === 'textarea' ? 'ui-textarea' : 'ui-input',
        placeholder: field.placeholder || undefined, ...constraints,
        defaultValue: field.default == null || field.default === '' ? undefined : String(field.default) };
      control = field.type === 'textarea' ? element('textarea', props) : element('input', { ...props, type: field.type });
    }
    return element('label', { key: field.name, className: 'ui-label' }, field.label, control);
  });
}
