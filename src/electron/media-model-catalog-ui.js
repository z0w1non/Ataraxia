import { inferMediaModelVersion, mediaModelDisplayName, readMediaModelMetadata } from './media-model-metadata-fields.js';

export function connectMediaModelCatalog({ document, api, assets, format }) {
  const byId = id => document.querySelector('#media-model-' + id);
  const form = document.querySelector('#media-model-register-form');
  const list = document.querySelector('#media-model-list');
  const refresh = document.querySelector('#media-model-refresh');
  const remove = document.querySelector('#media-model-remove');
  const status = byId('status'), submit = byId('register');
  const select = document.querySelector('#media-model-select'), details = byId('details');
  const benchmark = document.querySelector('#media-model-benchmark');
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
  let busy = false, acquiring = false, acquisitionToken = null, disposed = false, models = [], fileRequest = 0, loadingFiles = false, category;
  let automaticLabel = '', automaticVersion = '';
  const componentPanel = document.querySelector('#image-components');
  const component = name => document.querySelector('#image-components-' + name);
  const componentType = component('type'), encoder1 = component('encoder-1'), encoder2 = component('encoder-2'),
    vae = component('vae'), componentSave = component('save'), encoder2Row = component('encoder-2-row');
  function fillComponent(select, capability, selected) {
    if (!select) return;
    const option = (value, label) => { const entry = document.createElement('option'); entry.value = value; entry.textContent = label; return entry; };
    select.replaceChildren(option('', format('gui_select_item')), ...models.filter(item => item.capabilities?.includes(capability))
      .map(item => option(item.id, mediaModelDisplayName(item))));
    select.value = selected ?? '';
  }
  function componentState() {
    if (!componentType) return;
    const dual = Boolean(componentType.value && componentType.value !== 'stable_diffusion');
    encoder2Row.hidden = !dual;
    componentSave.disabled = busy || !componentType.value || !encoder1.value || !vae.value
      || (dual && (!encoder2.value || encoder1.value === encoder2.value));
  }
  function showComponents(model) {
    if (!componentPanel) return;
    componentPanel.hidden = !model?.capabilities?.includes('image-diffusion');
    if (componentPanel.hidden) return;
    const saved = model.imageComponents;
    componentType.value = saved?.clipType ?? '';
    fillComponent(encoder1, 'media-encoder', saved?.encoderIds[0]);
    fillComponent(encoder2, 'media-encoder', saved?.encoderIds[1]);
    fillComponent(vae, 'media-vae', saved?.vaeId);
    componentState();
  }
  const onComponentSave = () => run(async () => {
    const encoderIds = [encoder1.value, ...(componentType.value === 'stable_diffusion' ? [] : [encoder2.value])];
    await api.setImageComponents(list.value, { encoderIds, vaeId: vae.value, clipType: componentType.value });
    await load(); show('gui_media_catalog_updated');
  });
  for (const control of [componentType, encoder1, encoder2, vae]) control?.addEventListener('change', componentState);
  componentSave?.addEventListener('click', onComponentSave);
  const onCategory = event => {
    if (!['image-models', 'video-models'].includes(event.detail)) return;
    category = event.detail;
    byId('kind').value = category === 'video-models' ? 'video-lora' : 'image';
    for (const option of byId('kind').options) option.hidden = category === 'video-models'
      ? !['video-checkpoint', 'video-lora', 'wan-high', 'wan-low', 'wan-encoder', 'wan-vae', 'media-encoder', 'media-vae'].includes(option.value)
      : ['video-checkpoint', 'video-lora', 'wan-high', 'wan-low', 'wan-encoder', 'wan-vae'].includes(option.value);
    renderModels();
  };
  document.addEventListener('media-model-category', onCategory);
  function renderModels(selected = list.value) {
    const visible = models.filter(model => !category || (model.capabilities ?? []).some(value =>
      category === 'video-models' ? /^(video|wan-|ltx|media-)/u.test(value) : /^(image|media-|background-removal)/u.test(value)));
    list.replaceChildren(...visible.map(model => {
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = mediaModelDisplayName(model);
      return option;
    }));
    if (visible.some(model => model.id === selected)) list.value = selected;
    showDetails();
  }
  function controls(value) {
    busy = value;
    componentState();
    submit.disabled = value || loadingFiles || !fileList.value;
    fileList.disabled = fileRefresh.disabled = value || loadingFiles;
    refresh.disabled = list.disabled = select.disabled = mode.disabled = ram.disabled = vram.disabled = value;
    remove.disabled = value || !list.value || Boolean(models.find(item => item.id === list.value)?.curated);
    location.disabled = value;
    copy.disabled = removeLocation.disabled = value || location.value === '';
    acquire.disabled = value || !models.find(item => item.id === list.value)?.sourceAssetId;
    if (benchmark) benchmark.disabled = value || !models.find(item => item.id === list.value)?.capabilities?.includes('image');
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
        const option = document.createElement('option'); option.value = file.id; option.textContent = file.name + (hint(file.analysis) ? '（' + hint(file.analysis) + '）' : ''); option.modelAnalysis = file.analysis; option.modelFilename = file.name; return option;
      }));
      if (files.some(file => file.id === selected)) fileList.value = selected;
    } catch { if (!disposed && request === fileRequest) { fileList.replaceChildren(); show('gui_media_catalog_failed'); } }
    finally { if (!disposed && request === fileRequest) { loadingFiles = false; controls(busy); } }
  }
  const onFileChange = () => {
    controls(busy); status.textContent = '';
    const filename = fileList.selectedOptions?.[0]?.modelFilename;
    if (filename) {
      if (!byId('label').value || byId('label').value === automaticLabel) byId('label').value = automaticLabel = filename;
      if (!byId('version').value || byId('version').value === automaticVersion) {
        byId('version').value = automaticVersion = inferMediaModelVersion(filename);
      }
    }
    const candidates = fileList.selectedOptions?.[0]?.modelAnalysis?.candidates ?? [];
    const kind = candidates.length === 1 ? candidates[0].kind : null;
    const suggestedKind = { 'image-checkpoint': 'image', 'image-diffusion': 'image-diffusion',
      lora: 'lora', controlnet: 'controlnet', upscale: 'upscale' }[kind];
    if (candidates[0]?.confidence === 'high' && suggestedKind
        && !(kind === 'lora' && byId('kind').value === 'video-lora')) byId('kind').value = suggestedKind;
    if (candidates.length) status.textContent = format('model_structure_suggestion',
      hint(fileList.selectedOptions[0].modelAnalysis), format('model_structure_confidence_' + candidates[0].confidence));
  };
  const onFileRefresh = () => { void loadFiles(); };
  async function load() {
    const selected = list.value;
    models = await api.list();
    if (disposed) return;
    renderModels(selected);
  }
  function showDetails() {
    const model = models.find(item => item.id === list.value);
    showComponents(model);
    const measurement = model?.measurements?.at(-1);
    details.textContent = model ? [model.version, model.license || format('gui_media_catalog_license_unknown'), model.bytes + ' bytes', model.sha256,
      measurement ? format('gui_media_catalog_measurement', String(Math.round(measurement.duration_ms)),
        measurement.quality == null ? '—' : String(Math.round(measurement.quality)), measurement.measured_at) : '',
      model.last_used ?? ''].filter(Boolean).join(' / ') : '';
    if (benchmark) benchmark.disabled = busy || !model?.capabilities?.includes('image');
    location.replaceChildren(...(model?.locations ?? []).map(item => {
      const option = document.createElement('option');
      option.value = String(item.index);
      option.textContent = String(item.index + 1) + (item.owned ? '（Ataraxia）' : '');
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
    const input = { fileId: fileList.value, label: value('label') || fileList.selectedOptions?.[0]?.modelFilename,
      kind: value('kind') || 'image', ...readMediaModelMetadata(value) };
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
    show(result.reason === 'unmeasured_fallback' ? 'gui_media_catalog_unmeasured'
      : result.requiresAcquisition && result.model?.curated ? 'gui_media_catalog_acquire'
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
  const onBenchmark = () => run(async () => {
    if (!list.value) return;
    try {
      const result = await api.benchmark(list.value);
      if (!result.cancelled) await load();
      show(result.cancelled ? 'gui_media_catalog_cancelled' : 'gui_media_catalog_updated');
    } catch { show('gui_media_catalog_benchmark_failed'); }
  });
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
  if (benchmark) benchmark.addEventListener('click', onBenchmark);
  acquire.addEventListener('click', onAcquire);
  cancelAcquire.addEventListener('click', onCancelAcquire);
  copy.addEventListener('click', onCopy);
  move.addEventListener('click', onMove);
  removeLocation.addEventListener('click', onRemoveLocation);
  return { dispose() {
    for (const control of [componentType, encoder1, encoder2, vae]) control?.removeEventListener('change', componentState);
    componentSave?.removeEventListener('click', onComponentSave);
    document.removeEventListener('media-model-category', onCategory);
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
    benchmark?.removeEventListener('click', onBenchmark);
    if (acquiring) void assets.cancel(acquisitionToken).catch(() => {});
    acquire.removeEventListener('click', onAcquire); cancelAcquire.removeEventListener('click', onCancelAcquire);
    copy.removeEventListener('click', onCopy);
    move.removeEventListener('click', onMove);
    removeLocation.removeEventListener('click', onRemoveLocation);
  } };
}
