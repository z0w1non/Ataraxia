import { validateCommandPolicy } from '../domain/command-policy.js';
import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

const fields = [
  ['id', '規則ID', 'text'],
  ['executable', '実行ファイル', 'text'],
  ['arguments_regex', '引数の正規表現', 'text'],
  ['timeout_seconds', 'タイムアウト（秒）', 'number'],
];

export function connectCommandPolicyEditor({ container, json, add, translate }) {
  const document = container.ownerDocument;
  let rules = [];
  let invalid = false;
  const order = createSettingsListReordering({ rows: container, document, translate, move(from, to) {
    if (moveSettingsListItem(rules, from, to)) { writeJson(); render(); }
  } });
  function readJson() {
    try {
      const value = JSON.parse(json.value);
      if (!Array.isArray(value) || value.some(rule => !rule || typeof rule !== 'object' || Array.isArray(rule)
          || Object.keys(rule).some(key => !fields.some(([name]) => name === key)))) throw new Error();
      rules = value;
      invalid = false;
      render();
    } catch {
      invalid = true;
      container.hidden = true;
      add.disabled = true;
    }
  }
  function writeJson() {
    json.value = JSON.stringify(rules, null, 2);
    json.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function render() {
    container.replaceChildren();
    container.hidden = false;
    add.disabled = rules.length >= 256;
    rules.forEach((rule, index) => {
      const group = document.createElement('fieldset');
      group.className = 'settings-group ui-group';
      const legend = document.createElement('legend');
      legend.textContent = String(index + 1);
      group.append(legend, order.decorate(group));
      for (const [name, label, type] of fields) {
        const field = document.createElement('label');
        field.className = 'ui-field';
        const title = document.createElement('span');
        title.className = 'ui-label';
        title.textContent = translate(label);
        const input = document.createElement('input');
        input.className = 'ui-input';
        input.type = type;
        input.id = 'command-policy-rule-' + index + '-' + name;
        input.value = rule[name] ?? '';
        input.required = true;
        if (type === 'number') { input.min = '1'; input.max = '3600'; input.step = '1'; }
        input.addEventListener('input', () => {
          rule[name] = type === 'number' ? (input.value === '' ? null : Number(input.value)) : input.value;
          writeJson();
        });
        field.append(title, input);
        group.append(field);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ui-button';
      remove.textContent = translate('規則を削除');
      remove.addEventListener('click', () => { rules.splice(index, 1); writeJson(); render(); });
      group.append(remove);
      container.append(group);
    });
  }
  json.addEventListener('input', readJson);
  function addRule() {
    if (invalid || rules.length >= 256) return;
    rules.push({ id: '', executable: '', arguments_regex: '^$', timeout_seconds: 30 });
    writeJson();
    render();
    container.lastElementChild?.querySelector('input')?.focus();
  }
  return {
    addRule,
    load(value) { json.value = JSON.stringify(value, null, 2); readJson(); },
    read() {
      if (invalid) throw new TypeError('Unsupported command policy.');
      return validateCommandPolicy({ allowed_commands: JSON.parse(json.value) }).allowed_commands;
    },
  };
}
