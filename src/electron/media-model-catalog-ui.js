export function connectMediaModelCatalog({ document, api, assets, format }) {
  const byId = id => document.querySelector('#media-model-' + id);
  const form = document.querySelector('#media-model-register-form');
  const list = document.querySelector('#media-model-list');
  const refresh = document.querySelector('#media-model-refresh');
  const remove = document.querySelector('#media-model-remove');
  const status = byId('status'), submit = byId('register');
  const select = document.querySelector('#media-model-select'), details = byId('details');
  const mode = document.querySelector('#media-model-mode');
  const ram = document.querySelector('#media-model-budget-ram');
  const vram = document.querySelector('#media-model-budget-vram');
  const location = document.querySelector('#media-model-location');
  const acquire = document.querySelector('#media-model-acquire');
  const cancelAcquire = document.querySelector('#media-model-cancel-acquire');
  const copy = document.querySelector('#media-model-copy');
  const move = document.querySelector('#media-model-move');
  const removeLocation = document.querySelector('#media-model-remove-location');
  const fileList = document.querySelector('#media-model-file-list');
  const fileRefresh = document.querySelector('#media-model-file-refresh');
  if (![form, list, refresh, remove, status, submit, select, details, mode, ram, vram, location, copy, move, removeLocation, acquire, cancelAcquire].every(Boolean)
      || !fileList || !fileRefresh
      || !['list', 'files', 'register', 'unregister', 'select', 'copy', 'move', 'removeLocation'].every(key => typeof api?.[key] === 'function')
      || !['install', 'cancel'].every(key => typeof assets?.[key] === 'function')) {
    throw new TypeError('Media catalog controls are required.');
  }
  let busy = false, acquiring = false, acquisitionToken = null, disposed = false, models = [], fileRequest = 0, loadingFiles = false;
  function controls(value) {
    busy = value;
    submit.disabled = value || loadingFiles || !fileList.value;
    fileList.disabled = fileRefresh.disabled = value || loadingFiles;
    refresh.disabled = list.disabled = select.disabled = mode.disabled = ram.disabled = vram.disabled = value;
    remove.disabled = value || !list.value || Boolean(models.find(item => item.id === list.value)?.curated);
    location.disabled = value;
    copy.disabled = removeLocation.disabled = value || location.value === '';
    acquire.disabled = value || !models.find(item => item.id === list.value)?.sourceAssetId;
    cancelAcquire.disabled = !acquiring;
    updateMove();
  }
  function updateMove() {
    move.disabled = busy || !models.find(item => item.id === list.value)?.locations?.[Number(location.value)]?.owned
      || location.value === '';
  }
  const hint = analysis => (analysis?.candidates ?? []).map(item => format('model_structure_' + item.kind)).filter(Boolean).join(' / ');
  function show(key) { if (!disposed) status.textContent = format(key); }
  async function loadFiles() {
    const request = ++fileRequest, selected = fileList.value;
    loadingFiles = true; controls(busy);
    try {
      const files = await api.files();
      if (disposed || request !== fileRequest) return;
      const empty = document.createElement('option'); empty.value = ''; empty.textContent = '—';
      fileList.replaceChildren(empty, ...files.map(file => {
        const option = document.createElement('option'); option.value = file.id; option.textContent = file.name + (hint(file.analysis) ? ' · ' + hint(file.analysis) : ''); option.modelAnalysis = file.analysis; return option;
      }));
      if (files.some(file => file.id === selected)) fileList.value = selected;
    } catch { if (!disposed && request === fileRequest) { fileList.replaceChildren(); show('gui_media_catalog_failed'); } }
    finally { if (!disposed && request === fileRequest) { loadingFiles = false; controls(busy); } }
  }
  const onFileChange = () => {
    controls(busy); status.textContent = '';
    const candidates = fileList.selectedOptions?.[0]?.modelAnalysis?.candidates ?? [];
    const kind = candidates.length === 1 ? candidates[0].kind : null;
    if (candidates[0]?.confidence === 'high' && ['image', 'lora', 'controlnet', 'upscale'].includes(kind)
        && !(kind === 'lora' && byId('kind').value === 'video-lora')) byId('kind').value = kind;
    if (candidates.length) status.textContent = format('model_structure_suggestion',
      hint(fileList.selectedOptions[0].modelAnalysis), format('model_structure_confidence_' + candidates[0].confidence));
  };
  const onFileRefresh = () => { void loadFiles(); };
  async function load() {
    const selected = list.value;
    models = await api.list();
    if (disposed) return;
    list.replaceChildren(...models.map(model => {
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = model.label + ' / ' + model.version;
      return option;
    }));
    if (models.some(model => model.id === selected)) list.value = selected;
    showDetails();
  }
  function showDetails() {
    const model = models.find(item => item.id === list.value);
    details.textContent = model ? [model.version, model.license, model.bytes + ' bytes', model.sha256,
      model.last_used ?? ''].filter(Boolean).join(' / ') : '';
    location.replaceChildren(...(model?.locations ?? []).map(item => {
      const option = document.createElement('option');
      option.value = String(item.index);
      option.textContent = String(item.index + 1) + (item.owned ? ' · Ataraxia' : '');
      return option;
    }));
    acquire.disabled = busy || !model?.sourceAssetId;
    copy.disabled = removeLocation.disabled = busy || location.value === '';
    updateMove();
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
    const value = id => byId(id)?.value ?? '';
    if (!fileList.value) return;
    const input = { fileId: fileList.value, label: value('label'), version: value('version'), license: value('license'), kind: value('kind') || 'image',
      ram_bytes: Number(value('ram')) * 1024 ** 3, vram_bytes: Number(value('vram')) * 1024 ** 3,
      quality: Number(value('quality')), speed: Number(value('speed')) };
    return run(async () => {
      const result = await api.register(input);
      if (!result.cancelled) { await load(); list.value = result.id; showDetails(); }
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
  const onChange = () => {
    remove.disabled = busy || !list.value || Boolean(models.find(item => item.id === list.value)?.curated);
    showDetails();
  };
  const onPreferencesChange = () => { status.textContent = ''; };
  const onSelect = () => run(async () => {
    const result = await api.select({ mode: mode.value, ram_bytes: Number(ram.value) * 1024 ** 3,
      vram_bytes: Number(vram.value) * 1024 ** 3, ...(mode.value === 'custom' ? { modelId: list.value } : {}) });
    if (result.model) { list.value = result.model.id; showDetails(); }
    show(result.requiresAcquisition && result.model?.curated ? 'gui_media_catalog_acquire'
      : result.model ? 'gui_media_catalog_selected' : 'gui_media_catalog_unavailable');
  });
  const onLocationAction = action => () => {
    if (!list.value || location.value === '') return;
    return run(async () => {
      const result = await api[action]({ id: list.value, index: Number(location.value) });
      if (!result.cancelled) await load();
      show(result.cancelled ? 'gui_media_catalog_cancelled' : 'gui_media_catalog_updated');
    });
  };
  const onCopy = onLocationAction('copy'), onRemoveLocation = onLocationAction('removeLocation');
  const onMove = onLocationAction('move');
  const onAcquire = () => run(async () => {
    const id = models.find(item => item.id === list.value)?.sourceAssetId;
    if (!id) return;
    acquisitionToken = crypto.randomUUID(); acquiring = true; cancelAcquire.disabled = false;
    try {
      const result = await assets.install(undefined, id, acquisitionToken);
      await load();
      show(result.ok ? 'gui_media_catalog_updated' : result.code === 'CANCELLED'
        ? 'gui_media_catalog_cancelled' : 'gui_media_catalog_failed');
    } finally { acquiring = false; acquisitionToken = null; cancelAcquire.disabled = true; }
  });
  const onCancelAcquire = () => {
    if (acquiring) { cancelAcquire.disabled = true; void assets.cancel(acquisitionToken).catch(() => show('gui_media_catalog_failed')); }
  };
  const onLocationChange = () => { onPreferencesChange(); updateMove(); };
  form.addEventListener('submit', onSubmit);
  fileList.addEventListener('change', onFileChange);
  fileRefresh.addEventListener('click', onFileRefresh);
  document.addEventListener('media-model-search-changed', onFileRefresh);
  void loadFiles();
  refresh.addEventListener('click', onRefresh);
  remove.addEventListener('click', onRemove);
  list.addEventListener('change', onChange);
  mode.addEventListener('change', onPreferencesChange);
  ram.addEventListener('change', onPreferencesChange);
  vram.addEventListener('change', onPreferencesChange);
  location.addEventListener('change', onLocationChange);
  select.addEventListener('click', onSelect);
  acquire.addEventListener('click', onAcquire);
  cancelAcquire.addEventListener('click', onCancelAcquire);
  copy.addEventListener('click', onCopy);
  move.addEventListener('click', onMove);
  removeLocation.addEventListener('click', onRemoveLocation);
  return { dispose() {
    disposed = true;
    fileList.removeEventListener('change', onFileChange);
    fileRefresh.removeEventListener('click', onFileRefresh);
    document.removeEventListener('media-model-search-changed', onFileRefresh);
    form.removeEventListener('submit', onSubmit);
    refresh.removeEventListener('click', onRefresh);
    remove.removeEventListener('click', onRemove);
    list.removeEventListener('change', onChange);
    mode.removeEventListener('change', onPreferencesChange);
    ram.removeEventListener('change', onPreferencesChange);
    vram.removeEventListener('change', onPreferencesChange);
    location.removeEventListener('change', onLocationChange);
    select.removeEventListener('click', onSelect);
    if (acquiring) void assets.cancel(acquisitionToken).catch(() => {});
    acquire.removeEventListener('click', onAcquire); cancelAcquire.removeEventListener('click', onCancelAcquire);
    copy.removeEventListener('click', onCopy);
    move.removeEventListener('click', onMove);
    removeLocation.removeEventListener('click', onRemoveLocation);
  } };
}
