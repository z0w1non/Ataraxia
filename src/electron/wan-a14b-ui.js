export function connectWanA14b({ document, format, onChange }) {
  const find = name => document.querySelector('#video-a14b-' + name);
  const group = document.querySelector('#video-generation-a14b');
  if (!group) return null;
  const fields = Object.fromEntries(['mode', 'high', 'low', 'encoder', 'vae', 'split', 'pairs', 'add-pair'].map(name => [name, find(name)]));
  let models = [], pairs = [];
  const fill = (select, capability) => {
    const previous = select.value;
    const empty = document.createElement('option'); empty.value = ''; empty.textContent = '—';
    select.replaceChildren(empty, ...models.filter(model => model.capabilities?.includes(capability)).map(model => {
      const option = document.createElement('option'); option.value = model.id; option.textContent = [model.label, model.version].filter(Boolean).join(' / '); return option;
    }));
    if ([...select.options].some(option => option.value === previous)) select.value = previous;
  };
  function addPair() {
    if (pairs.length >= 16) return;
    const row = document.createElement('div'); row.className = 'ui-group';
    const pair = {};
    for (const side of ['high', 'low']) {
      const label = document.createElement('label'); label.className = 'ui-label'; label.textContent = format('gui_wan_lora_' + side);
      const select = document.createElement('select'); select.className = 'ui-select'; fill(select, 'video-lora');
      const strength = document.createElement('input'); strength.type = 'number'; strength.min = '-2'; strength.max = '2'; strength.step = '0.05'; strength.value = '1';
      strength.className = 'ui-input'; strength.setAttribute('aria-label', format('gui_wan_lora_strength'));
      label.append(select); row.append(label, strength); pair[side] = select; pair[side + 'Strength'] = strength;
    }
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'ui-button'; remove.textContent = format('gui_wan_remove_pair');
    remove.addEventListener('click', () => { pairs = pairs.filter(item => item !== pair); row.remove(); onChange(); });
    row.append(remove); pair.row = row; pairs.push(pair); fields.pairs.append(row); onChange();
  }
  fields['add-pair'].addEventListener('click', addPair);
  group.addEventListener('change', onChange);
  return {
    setModels(value) {
      models = value;
      for (const [key, capability] of [['high', 'wan-high'], ['low', 'wan-low'], ['encoder', 'wan-encoder'], ['vae', 'wan-vae']]) fill(fields[key], capability);
      for (const pair of pairs) for (const side of ['high', 'low']) fill(pair[side], 'video-lora');
    },
    show(visible, busy) { group.hidden = !visible; group.disabled = busy || !visible; },
    read() { return { mode: fields.mode.value, highId: fields.high.value, lowId: fields.low.value, encoderId: fields.encoder.value,
      vaeId: fields.vae.value, splitStep: Number(fields.split.value), pairs: pairs.map(pair => ({ highId: pair.high.value,
        lowId: pair.low.value, highStrength: Number(pair.highStrength.value), lowStrength: Number(pair.lowStrength.value) })) }; },
    set(value) {
      if (!value) return;
      for (const [field, key] of [['mode', 'mode'], ['high', 'highId'], ['low', 'lowId'], ['encoder', 'encoderId'], ['vae', 'vaeId'], ['split', 'splitStep']]) fields[field].value = String(value[key]);
      fields.pairs.replaceChildren(); pairs = [];
      for (const saved of value.pairs ?? []) {
        addPair(); const pair = pairs.at(-1);
        for (const side of ['high', 'low']) { pair[side].value = saved[side + 'Id']; pair[side + 'Strength'].value = String(saved[side + 'Strength']); }
      }
    },
    dispose() { fields['add-pair'].removeEventListener('click', addPair); group.removeEventListener('change', onChange); }
  };
}
