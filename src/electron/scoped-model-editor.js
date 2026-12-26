import { MODEL_REQUEST_PARAMETER_RULES, validateModelRequestParameters } from '../domain/model-request-parameters.js';

const labels = {
  context_size: 'コンテキストサイズ', max_tokens: '最大生成トークン数', temperature: 'Temperature',
  top_p: 'Top P', top_k: 'Top K', presence_penalty: 'Presence penalty',
  frequency_penalty: 'Frequency penalty', repetition_penalty: 'Repetition penalty', seed: 'Seed',
};
const sourceLabels = { global: '全体', project: 'プロジェクト', session: 'セッション',
  'session-preset': 'セッションのプリセット', request: '次に送信する依頼' };

export function connectScopedModelEditor({ container, json, translate }) {
  const document = container.ownerDocument;
  let values = {};
  let sources = {};
  const controls = new Map();
  function write() { json.value = JSON.stringify(values, null, 2); }
  function render() {
    container.replaceChildren();
    controls.clear();
    for (const [key, rule] of Object.entries(MODEL_REQUEST_PARAMETER_RULES)) {
      const row = document.createElement('div');
      row.className = 'ui-field';
      const label = document.createElement('label');
      label.className = 'ui-label';
      const enabled = document.createElement('input');
      enabled.type = 'checkbox';
      enabled.checked = Object.hasOwn(values, key);
      const title = document.createElement('span');
      title.textContent = translate(labels[key]);
      label.append(enabled, title);
      const input = document.createElement('input');
      input.className = 'ui-input';
      input.type = 'number';
      input.min = String(rule.min); input.max = String(rule.max); input.step = String(rule.step);
      input.value = String(values[key] ?? rule.min);
      input.disabled = !enabled.checked;
      input.setAttribute('aria-label', translate(labels[key]));
      const source = document.createElement('span');
      source.textContent = sources[key] ? translate('現在の適用元') + ': ' + translate(sourceLabels[sources[key]] ?? sources[key]) : '';
      enabled.addEventListener('change', () => {
        input.disabled = !enabled.checked;
        if (enabled.checked) values[key] = Number(input.value);
        else delete values[key];
        write();
      });
      input.addEventListener('input', () => { values[key] = input.value === '' ? null : Number(input.value); write(); });
      row.append(label, input, source);
      container.append(row);
      controls.set(key, { enabled, input });
    }
  }
  function parse() {
    try {
      const candidate = JSON.parse(json.value);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)
          || Object.keys(candidate).some(key => !Object.hasOwn(MODEL_REQUEST_PARAMETER_RULES, key))) throw new TypeError();
      values = candidate;
      container.hidden = false;
      render();
    } catch { container.hidden = true; }
  }
  return {
    sync: parse,
    load(value, effectiveSources = {}) { sources = effectiveSources; json.value = JSON.stringify(value, null, 2); parse(); },
    read() {
      const candidate = JSON.parse(json.value);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)
          || Object.keys(candidate).some(key => !Object.hasOwn(MODEL_REQUEST_PARAMETER_RULES, key))) throw new TypeError();
      return validateModelRequestParameters(candidate);
    },
  };
}
