import { validateModelRequestParameters } from '../domain/model-request-parameters.js';
import { MODEL_PARAMETER_FIELDS } from './model-parameter-definition.js';

export function createModelParameterFields({ grid, stopInput, stopLabel, translate, messages }) {
  if (!grid || !stopInput || !stopLabel || typeof translate !== 'function' || !messages) {
    throw new TypeError('Model parameter fields require rendered controls and translator.');
  }
  const controls = new Map();
  let preservedParameters = {};
  for (const [name, sliderStep] of MODEL_PARAMETER_FIELDS) {
    const input = grid.querySelector('#model-parameter-' + name);
    const slider = sliderStep === null ? null : grid.querySelector('#model-parameter-' + name + '-range');
    if (!input || (sliderStep !== null && !slider)) throw new Error('Model parameter control is missing: ' + name);
    if (slider) {
      slider.addEventListener('input', () => { input.value = slider.value; input.dispatchEvent(new Event('input', { bubbles: true })); });
      input.addEventListener('input', () => { slider.value = input.value; });
    }
    controls.set(name, { input, ...(slider ? { slider } : {}) });
  }
  const automaticButton = grid.querySelector('#model-parameter-seed-auto');
  if (!automaticButton) throw new Error('Model parameter seed control is missing.');
  automaticButton.addEventListener('click', () => {
    const input = controls.get('seed').input;
    input.value = '-1';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  stopLabel.htmlFor = stopInput.id;
  stopLabel.textContent = translate(messages.gui_param_stop);
  stopInput.setAttribute('aria-label', translate(messages.gui_param_stop));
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
