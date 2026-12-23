import { createElement as element } from 'react';
import { MODEL_REQUEST_PARAMETER_RULES } from '../domain/model-request-parameters.js';
import { MODEL_PARAMETER_FIELDS } from './model-parameter-definition.js';
import { UiButton } from './react-ui-components.js';

export function ModelParameterInputs({ translate, messages }) {
  return MODEL_PARAMETER_FIELDS.map(([name, sliderStep]) => {
    const rule = MODEL_REQUEST_PARAMETER_RULES[name];
    const id = 'model-parameter-' + name;
    const label = translate(messages['gui_param_' + name]);
    return element('div', { key: name, className: 'ui-field model-parameter-field' },
      element('label', { className: 'ui-label', htmlFor: id }, label),
      element('input', { className: 'ui-input', id, name, form: 'model-settings-form', type: 'number',
        min: rule.min, max: rule.max, step: rule.step, required: true, 'aria-label': label,
        'data-tooltip': translate(messages['gui_param_help_' + name]) }),
      sliderStep === null
        ? element(UiButton, { id: 'model-parameter-seed-auto', className: 'ui-button button-with-icon', icon: 'dice' },
          translate(messages.gui_param_seed_auto))
        : element('input', { className: 'ui-input', id: id + '-range', type: 'range', min: rule.min, max: rule.max,
          step: sliderStep, 'aria-label': label }));
  });
}
