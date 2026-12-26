export function connectStartupParametersEditor({ container, json, add, save, translate }) {
  const document = container.ownerDocument;
  let parameters = [];
  let supported = true;
  let saving = false;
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
    } catch { supported = false; container.hidden = true; add.disabled = true; }
  }
  function write() { json.value = JSON.stringify(parameters, null, 2); }
  function render() {
    container.replaceChildren();
    container.hidden = false;
    add.disabled = false;
    save.disabled = false;
    parameters.forEach((item, index) => {
      const row = document.createElement('fieldset');
      row.className = 'ui-disclosure';
      const legend = document.createElement('legend');
      legend.textContent = String(index + 1);
      row.append(legend);
      function field(label, control) {
        const wrapper = document.createElement('label');
        wrapper.className = 'ui-field';
        const title = document.createElement('span');
        title.className = 'ui-label';
        title.textContent = translate(label);
        wrapper.append(title, control);
        row.append(wrapper);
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
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ui-button';
      remove.textContent = translate('引数を削除');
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
