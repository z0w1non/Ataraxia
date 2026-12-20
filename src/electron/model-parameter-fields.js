import { MODEL_REQUEST_PARAMETER_RULES, validateModelRequestParameters } from '../domain/model-request-parameters.js';
import { createUiControlElement } from './ui-control-catalog.js';

const fields = Object.freeze([
  ['context_size', 'context_size', 256], ['max_tokens', 'max_tokens', 1],
  ['temperature', 'temperature', 0.1], ['top_p', 'top_p', 0.05], ['top_k', 'top_k', 10],
  ['presence_penalty', 'presence_penalty', 0.2], ['frequency_penalty', 'frequency_penalty', 0.2],
  ['repetition_penalty', 'repetition_penalty', 0.1], ['seed', 'seed', null],
]);

export function createModelParameterFields({ document, grid, stopInput, translate, messages }) {
  if (!document || !grid || !stopInput || typeof translate !== 'function' || !messages) {
    throw new TypeError('Model parameter fields require a document, field containers and translator.');
  }
  const controls = new Map();
  let preservedParameters = {};
  for (const [name, labelKey, sliderStep] of fields) {
    const rule = MODEL_REQUEST_PARAMETER_RULES[name];
    const wrapper = document.createElement('div');
    wrapper.className = 'ui-field model-parameter-field';
    const label = createUiControlElement(document, 'label');
    const input = createUiControlElement(document, 'input');
    const id = `model-parameter-${name}`;
    label.htmlFor = id;
    label.textContent = translate(messages[`gui_param_${labelKey}`]);
    input.id = id;
    input.name = name;
    input.setAttribute('form', 'model-settings-form');
    input.type = 'number';
    input.min = String(rule.min);
    input.max = String(rule.max);
    input.step = String(rule.step);
    input.required = true;
    input.setAttribute('aria-label', translate(messages[`gui_param_${labelKey}`]));
    input.setAttribute('data-tooltip', translate(messages[`gui_param_help_${labelKey}`]));
    wrapper.append(label, input);
    if (sliderStep !== null) {
      const slider = createUiControlElement(document, 'input');
      slider.id = `${id}-range`;
      slider.type = 'range'; slider.min = String(rule.min); slider.max = String(rule.max);
      slider.step = String(sliderStep); slider.setAttribute('aria-label', translate(messages[`gui_param_${labelKey}`]));
      slider.addEventListener('input', () => { input.value = slider.value; input.dispatchEvent(new Event('input', { bubbles: true })); });
      input.addEventListener('input', () => { slider.value = input.value; });
      wrapper.append(slider);
      controls.set(name, { input, slider });
    } else {
      const automaticButton = createUiControlElement(document, 'button');
      automaticButton.id = 'model-parameter-seed-auto';
      automaticButton.type = 'button';
      automaticButton.classList.add('button-with-icon');
      automaticButton.dataset.icon = 'dice';
      automaticButton.textContent = translate(messages.gui_param_seed_auto);
      automaticButton.addEventListener('click', () => {
        input.value = '-1';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      wrapper.append(automaticButton);
      controls.set(name, { input });
    }
    grid.append(wrapper);
  }
  const stopLabel = createUiControlElement(document, 'label');
  stopLabel.htmlFor = stopInput.id;
  stopLabel.textContent = translate(messages.gui_param_stop);
  stopInput.setAttribute('aria-label', translate(messages.gui_param_stop));
  stopInput.before(stopLabel);
  function render(parameters = {}) {
    preservedParameters = { ...parameters };
    for (const [name, entry] of controls) {
      const value = parameters[name] ?? (name === 'context_size' ? 8192 : name === 'max_tokens' ? 1024
        : name === 'repetition_penalty' ? 1 : name === 'seed' ? -1 : 0);
      entry.input.value = String(value);
      if (entry.slider) entry.slider.value = String(value);
    }
    stopInput.value = Array.isArray(parameters.stop) ? parameters.stop.join('\n') : '';
  }
  function read(base = preservedParameters) {
    const values = { ...base };
    for (const [name, entry] of controls) {
      if (String(entry.input.value).trim() === '') throw new RangeError('Model parameter is empty: ' + name);
      values[name] = Number(entry.input.value);
    }
    values.stop = stopInput.value.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
    preservedParameters = validateModelRequestParameters(values);
    return { ...preservedParameters };
  }
  return Object.freeze({ render, read, controls });
}
