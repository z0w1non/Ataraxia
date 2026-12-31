import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

// 先頭の入力も追加行と同じ一覧に置き、表示順をそのまま適用順にする。
export function connectAdditionalLoras({ document, primary, strength, add, container, format, onChange = () => {} }) {
  if (!primary || !strength || !add || !container) return null;
  let models = [], busy = false, rows = [];
  const originalParent = primary.parentElement;
  const header = document.createElement('div');
  header.className = 'lora-list-header';
  header.setAttribute('aria-hidden', 'true');
  for (const label of ['gui_lora_model', 'gui_generated_image_lora_strength', '']) {
    const cell = document.createElement('span');
    cell.className = 'ui-label'; cell.textContent = label ? format(label) : ''; header.append(cell);
  }
  const parking = document.createElement('div');
  parking.hidden = true;
  container.before(header);
  container.after(parking);
  container.classList.add('lora-list');
  const order = createSettingsListReordering({ rows: container, document, translate: () => format('gui_lora_reorder'), move(from, to) {
    const values = snapshot();
    if (moveSettingsListItem(values, from, to)) { render(values); onChange(); }
  } });
  function option(select, value, label) {
    const item = document.createElement('option'); item.value = value; item.textContent = label; select.append(item);
  }
  function snapshot() {
    return rows.map(row => ({ id: row.select.value, strength: row.strength.value }));
  }
  function update() {
    add.disabled = busy;
    for (const row of rows) {
      row.select.disabled = row.remove.disabled = busy;
      row.strength.disabled = busy || !row.select.value;
      row.handle.disabled = busy;
    }
  }
  function changed() { update(); onChange(); }
  function render(values) {
    container.replaceChildren();
    parking.append(primary, strength);
    rows = [];
    header.hidden = values.length === 0;
    values.forEach((value, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'settings-group ui-group lora-list-row';
      const handle = order.decorate(wrapper);
      const select = index === 0 ? primary : document.createElement('select');
      select.className = 'ui-select';
      if (index !== 0) {
        option(select, '', format('gui_generated_image_no_lora'));
        for (const model of models) option(select, model.id, [model.label ?? model.id, model.version].filter(Boolean).join(' / '));
      }
      if (value.id && ![...select.options].some(item => item.value === value.id)) option(select, value.id, value.id);
      select.value = value.id ?? '';
      select.setAttribute('aria-label', format('gui_lora_model') + ' ' + (index + 1));
      const input = index === 0 ? strength : document.createElement('input');
      input.type = 'number'; input.className = 'ui-input';
      input.min = '-2'; input.max = '2'; input.step = '0.05'; input.value = String(value.strength ?? 1);
      input.setAttribute('aria-label', format('gui_generated_image_lora_strength') + ' ' + (index + 1));
      if (index !== 0) {
        select.addEventListener('change', changed);
        input.addEventListener('input', changed);
      }
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'icon-button ui-button';
      remove.setAttribute('data-icon', 'trash');
      remove.setAttribute('aria-label', format('gui_lora_remove'));
      remove.setAttribute('data-tooltip', format('gui_lora_remove'));
      remove.addEventListener('click', () => {
        const values = snapshot(); values.splice(index, 1); render(values); onChange();
        (rows[Math.min(index, rows.length - 1)]?.select ?? add).focus();
      });
      wrapper.append(handle, select, input, remove); container.append(wrapper);
      rows.push({ select, strength: input, remove, handle });
    });
    update();
  }
  function onAdd() {
    render([...snapshot(), { id: '', strength: 1 }]); onChange();
    rows.at(-1)?.select.focus();
  }
  primary.addEventListener('change', changed);
  strength.addEventListener('input', changed);
  add.addEventListener('click', onAdd);
  render([{ id: primary.value, strength: strength.value || 1 }]);
  return Object.freeze({
    set(values = []) { render(values); },
    setModels(items) { const values = snapshot(); models = items; render(values); },
    read() {
      return rows.filter(row => row.select.value).map(row => {
        const value = Number(row.strength.value);
        if (!row.strength.value || !Number.isFinite(value) || value < -2 || value > 2) throw new TypeError('Invalid LoRA strength.');
        return { id: row.select.value, strength: value };
      });
    },
    setBusy(value) { busy = value; update(); },
    dispose() {
      primary.removeEventListener('change', changed); strength.removeEventListener('input', changed);
      add.removeEventListener('click', onAdd); (originalParent ?? parking).append(primary, strength);
      container.replaceChildren(); header.remove(); parking.remove();
    }
  });
}
