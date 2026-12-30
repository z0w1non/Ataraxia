import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

export function connectStartupParametersEditor({ container, json, add, save, translate }) {
  const document = container.ownerDocument;
  let parameters = [];
  let supported = true;
  let saving = false;
  const header = document.createElement('div');
  header.className = 'startup-parameter-header';
  header.hidden = true;
  header.setAttribute('aria-hidden', 'true');
  for (const label of ['引数名', '値の型', '値', '']) {
    const cell = document.createElement('span');
    cell.className = 'ui-label'; cell.textContent = label ? translate(label) : '';
    header.append(cell);
  }
  container.before(header);
  const order = createSettingsListReordering({ rows: container, document, translate, move(from, to) {
    if (moveSettingsListItem(parameters, from, to)) { write(); render(); }
  } });
  function parse() {
    try {
      const value = JSON.parse(json.value);
      if (!Array.isArray(value) || value.some(item => !item || typeof item !== 'object' || Array.isArray(item)
          || Object.keys(item).some(key => !['name', 'value'].includes(key))
          || typeof item.name !== 'string' || (Object.hasOwn(item, 'value')
            && !['string', 'number', 'boolean'].includes(typeof item.value)))) throw new TypeError();
      parameters = value;
      supported = true;
      render();
    } catch { supported = false; container.hidden = true; header.hidden = true; add.disabled = true; }
  }
  function write() {
    json.value = JSON.stringify(parameters, null, 2);
    json.dispatchEvent(new Event('settings-draft-input', { bubbles: true }));
  }
  function render() {
    container.replaceChildren();
    container.hidden = false;
    header.hidden = parameters.length === 0;
    add.disabled = false;
    save.disabled = false;
    parameters.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'settings-group ui-group startup-parameter-row';
      row.append(order.decorate(row));
      function field(label, control) {
        control.setAttribute('aria-label', translate(label) + ' ' + (index + 1));
        row.append(control);
      }
      const name = document.createElement('input');
      name.className = 'ui-input';
      name.value = item.name;
      name.addEventListener('input', () => { item.name = name.value; write(); });
      field('引数名', name);
      const type = document.createElement('select');
      type.className = 'ui-select';
      for (const [value, label] of [['none', '値なし'], ['string', '文字列'], ['number', '数値'], ['boolean', '真偽値']]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = translate(label);
        type.append(option);
      }
      type.value = Object.hasOwn(item, 'value') ? typeof item.value : 'none';
      field('値の型', type);
      type.addEventListener('change', () => {
        if (type.value === 'none') delete item.value;
        else item.value = type.value === 'number' ? 0 : type.value === 'boolean' ? false : '';
        write(); render();
        container.children[index]?.querySelector('select')?.focus();
      });
      if (type.value !== 'none') {
        const value = document.createElement('input');
        value.className = 'ui-input';
        value.type = type.value === 'boolean' ? 'checkbox' : type.value === 'number' ? 'number' : 'text';
        if (value.type === 'checkbox') value.checked = item.value;
        else value.value = String(item.value);
        value.addEventListener('input', () => {
          item.value = value.type === 'checkbox' ? value.checked : value.type === 'number'
            ? (value.value === '' ? null : Number(value.value)) : value.value;
          write();
        });
        field('値', value);
      } else {
        const empty = document.createElement('span');
        empty.setAttribute('aria-hidden', 'true'); row.append(empty);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-button ui-button';
      remove.setAttribute('data-icon', 'trash');
      remove.setAttribute('aria-label', translate('引数を削除'));
      remove.setAttribute('data-tooltip', translate('引数を削除'));
      remove.addEventListener('click', () => { parameters.splice(index, 1); write(); render(); });
      row.append(remove);
      container.append(row);
    });
  }
  json.addEventListener('input', parse);
  json.addEventListener('change', event => { if (!saving) event.stopImmediatePropagation(); });
  function addParameter() {
    if (!supported) return;
    parameters.push({ name: '' });
    write(); render();
    container.lastElementChild?.querySelector('input')?.focus();
  }
  function saveParameters() {
    saving = true;
    try { json.dispatchEvent(new Event('change', { bubbles: true })); }
    finally { saving = false; }
  }
  return {
    addParameter, saveParameters,
    load() { parse(); },
    assertSupported() { if (!supported) throw new TypeError('Unsupported startup parameters.'); },
    setDisabled(disabled) {
      container.inert = disabled;
      add.disabled = disabled || !supported;
      save.disabled = disabled;
    },
  };
}
