// 先頭の既存入力に追加行を接続し、表示順で LoRA を読み書きする。
export function connectAdditionalLoras({ document, primary, strength, add, container, format, onChange = () => {} }) {
  if (!primary || !strength || !add || !container) return null;
  let models = [], busy = false;
  const rows = [];
  function option(select, value, label) {
    const item = document.createElement('option'); item.value = value; item.textContent = label; select.append(item);
  }
  function update() {
    add.disabled = busy;
    for (const row of rows) {
      row.select.disabled = row.remove.disabled = busy;
      row.strength.disabled = busy || !row.select.value;
    }
  }
  function changed() { update(); onChange(); }
  function append(value = {}) {
    const wrapper = document.createElement('div'); wrapper.className = 'ui-action-group';
    const select = document.createElement('select'); select.className = 'ui-select';
    select.setAttribute('aria-label', format('gui_agent_media_lora'));
    option(select, '', format('gui_generated_image_no_lora'));
    for (const model of models) option(select, model.id, (model.label ?? model.id) + ' / ' + model.version);
    if (value.id && ![...select.options].some(item => item.value === value.id)) option(select, value.id, value.id);
    select.value = value.id ?? '';
    const input = document.createElement('input'); input.type = 'number'; input.className = 'ui-input';
    input.min = '-2'; input.max = '2'; input.step = '0.05'; input.value = String(value.strength ?? 1);
    input.setAttribute('aria-label', format('gui_generated_image_lora_strength'));
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'ui-button';
    remove.textContent = format('gui_lora_remove');
    const row = { wrapper, select, strength: input, remove };
    select.addEventListener('change', changed); input.addEventListener('input', changed);
    remove.addEventListener('click', () => {
      const index = rows.indexOf(row); if (index < 0) return;
      rows.splice(index, 1); wrapper.remove(); changed();
    });
    wrapper.append(select, input, remove); container.append(wrapper); rows.push(row); update();
  }
  const onAdd = () => { append(); changed(); };
  add.addEventListener('click', onAdd);
  function clear() { for (const row of rows) row.wrapper.remove(); rows.length = 0; }
  function set(values = []) {
    clear();
    const first = values[0];
    if (first?.id && ![...primary.options].some(item => item.value === first.id)) option(primary, first.id, first.id);
    primary.value = first?.id ?? ''; strength.value = String(first?.strength ?? 1);
    for (const item of values.slice(1)) append(item);
    update();
  }
  return Object.freeze({
    set, setModels(items) {
      models = items;
      const values = rows.map(row => ({ id: row.select.value, strength: Number(row.strength.value) }));
      clear(); for (const value of values) append(value);
    },
    read() {
      return [{ select: primary, strength }, ...rows].filter(row => row.select.value).map(row => {
        const value = Number(row.strength.value);
        if (!row.strength.value || !Number.isFinite(value) || value < -2 || value > 2) throw new TypeError('Invalid LoRA strength.');
        return { id: row.select.value, strength: value };
      });
    },
    setBusy(value) { busy = value; update(); },
    dispose() { add.removeEventListener('click', onAdd); clear(); }
  });
}
