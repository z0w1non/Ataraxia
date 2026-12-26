export function connectMediaModelCatalog({ document, api, format }) {
  const byId = id => document.querySelector('#media-model-' + id);
  const form = byId('register-form'), list = byId('list'), refresh = byId('refresh'), remove = byId('remove');
  const status = byId('status'), submit = byId('register');
  if (![form, list, refresh, remove, status, submit].every(Boolean)
      || !['list', 'register', 'unregister'].every(key => typeof api?.[key] === 'function')) {
    throw new TypeError('Media catalog controls are required.');
  }
  let busy = false, disposed = false;
  function controls(value) {
    busy = value;
    submit.disabled = refresh.disabled = list.disabled = value;
    remove.disabled = value || !list.value;
  }
  function show(key) { if (!disposed) status.textContent = format(key); }
  async function load() {
    const selected = list.value;
    const models = await api.list();
    if (disposed) return;
    list.replaceChildren(...models.map(model => {
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = model.label + ' / ' + model.version;
      return option;
    }));
    if (models.some(model => model.id === selected)) list.value = selected;
  }
  async function run(operation) {
    if (busy) return;
    controls(true); show('gui_media_catalog_working');
    try { await operation(); }
    catch { show('gui_media_catalog_failed'); }
    finally { if (!disposed) controls(false); }
  }
  const onRefresh = () => run(async () => { await load(); show('gui_media_catalog_updated'); });
  const onSubmit = event => {
    event.preventDefault();
    const value = id => byId(id).value;
    const input = { label: value('label'), version: value('version'), license: value('license'),
      ram_bytes: Number(value('ram')) * 1024 ** 3, vram_bytes: Number(value('vram')) * 1024 ** 3,
      quality: Number(value('quality')), speed: Number(value('speed')) };
    return run(async () => {
      const result = await api.register(input);
      if (!result.cancelled) { await load(); list.value = result.id; }
      show(result.cancelled ? 'gui_media_catalog_cancelled' : 'gui_media_catalog_updated');
    });
  };
  const onRemove = () => {
    const id = list.value;
    if (!id) return;
    return run(async () => {
      const result = await api.unregister(id);
      if (!result.cancelled) await load();
      show(result.cancelled ? 'gui_media_catalog_cancelled' : 'gui_media_catalog_updated');
    });
  };
  const onChange = () => { remove.disabled = busy || !list.value; };
  form.addEventListener('submit', onSubmit);
  refresh.addEventListener('click', onRefresh);
  remove.addEventListener('click', onRemove);
  list.addEventListener('change', onChange);
  return { dispose() {
    disposed = true;
    form.removeEventListener('submit', onSubmit);
    refresh.removeEventListener('click', onRefresh);
    remove.removeEventListener('click', onRemove);
    list.removeEventListener('change', onChange);
  } };
}
