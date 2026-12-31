import { updateProgressDisplay } from './progress-display.js';

export function connectTextModelAcquisition({ document, api, format, onInstalled }) {
  const ids = ['purpose', 'context', 'recommend', 'gpu', 'gpu-fit', 'distribution', 'family', 'capacity', 'catalog', 'catalog-preview', 'repository', 'file', 'preview',
    'details', 'resources', 'estimate', 'page', 'license', 'base', 'unverified', 'install', 'cancel'];
  const controls = Object.fromEntries(ids.map(id => [id, document.querySelector('#text-model-' + id)]));
  if (!Object.values(controls).every(Boolean) || !api) throw new TypeError('Text model controls are required.');
  const c = controls, listeners = [];
  const meter = document.querySelector('#text-model-progress'), percent = document.querySelector('#text-model-percent');
  let catalog = [], recommended = null, byGpuFamily = {}, observedResources = null, visibleRows = [], preview = null, busy = false, downloading = false, generation = 0, disposed = false;
  const t = key => format('gui_text_model_' + key);
  const capacity = bytes => Number.isSafeInteger(bytes) && bytes >= 0 ? (bytes / 1024 ** 3).toFixed(2) + ' GiB' : t('unknown');
  function showResources() {
    if (!observedResources) { c.resources.textContent = ''; return; }
    const gpu = c.gpu.value ? observedResources.gpus?.find(item => item.family === c.gpu.value) : null;
    const family = c.gpu.value || observedResources.gpuFamily;
    c.resources.textContent = t('resources') + ': ' + (family === 'unknown' || !family ? t('unknown') : family)
      + ' / RAM ' + capacity(observedResources.freeRam) + ' / VRAM ' + capacity(c.gpu.value ? gpu?.freeVram : observedResources.freeVram);
  }
  function showEstimate() {
    const row = visibleRows.find(item => String(item.index ?? catalog.indexOf(item.model)) === c.catalog.value);
    c.estimate.textContent = row?.status && Number.isSafeInteger(row.required)
      ? t('estimate') + ' ' + capacity(row.required) + ' / ' + t(row.status) : '';
  }
  function on(id, event, handler) { c[id].addEventListener(event, handler); listeners.push([id, event, handler]); }
  function state() {
    for (const id of ['purpose', 'context', 'recommend', 'distribution', 'family', 'capacity', 'catalog', 'catalog-preview', 'repository', 'file', 'preview', 'unverified']) c[id].disabled = busy;
    c['catalog-preview'].disabled = busy || c.catalog.value === '';
    c.gpu.disabled = c['gpu-fit'].disabled = busy || !recommended;
    c.page.disabled = c.license.disabled = busy || !preview;
    c.base.disabled = busy || !preview?.base;
    c.install.disabled = busy || !preview || (!preview.sha256 && !c.unverified.checked);
    c.cancel.disabled = !downloading;
  }
  function clear() { generation++; preview = null; c.unverified.checked = false; c.details.textContent = ''; state(); }
  function populateFamilies() {
    const families = [...new Set(catalog.flatMap(model => [model.family, model.familyRoot].filter(Boolean)))].sort();
    c.family.replaceChildren(...['', ...families].map(family => {
      const option = document.createElement('option');
      option.value = family; option.textContent = family || t('all'); return option;
    }));
    c.family.value = '';
  }
  function renderCatalog() {
    const selected = c.gpu.value ? byGpuFamily[c.gpu.value] ?? [] : recommended;
    const rows = (selected ?? catalog.map((model, index) => ({ model, index })))
      .filter(row => !c['gpu-fit'].checked || row.status === 'gpu')
      .filter(row => row.model.purposes.includes(c.purpose.value))
      .filter(row => !c.distribution.value || (c.distribution.value === 'official-upstream'
        ? row.model.officialUpstream : row.model.distribution === c.distribution.value))
      .filter(row => !c.family.value || row.model.family === c.family.value || row.model.familyRoot === c.family.value)
      .filter(row => !c.capacity.value || row.model.bytes <= Number(c.capacity.value) * 1024 ** 3);
    const indexOf = row => row.index ?? catalog.findIndex(model => model.repository === row.model.repository && model.file === row.model.file);
    visibleRows = rows.map(row => ({ ...row, index: indexOf(row) }));
    c.catalog.replaceChildren(...rows.map(row => {
      const option = document.createElement('option');
      option.value = String(indexOf(row));
      option.textContent = row.model.label + ' / ' + t(row.model.distribution)
        + (row.status ? ' / ' + t(row.status) : '') + ' / ' + row.model.quantization;
      return option;
    }));
    c.catalog.value = rows.length ? String(indexOf(rows[0])) : '';
    showEstimate();
    state();
  }
  function resetRecommendations() {
    recommended = null; byGpuFamily = {}; observedResources = null; c.gpu.value = ''; c['gpu-fit'].checked = false;
    c.resources.textContent = ''; c.estimate.textContent = '';
  }
  function show(model) {
    preview = model; c.unverified.checked = false;
    const lines = [[model.label ?? model.file], [t('distribution'), model.distribution ? t(model.distribution) : t('unknown')],
      [t('base'), model.base ?? t('unknown')], [t('revision'), model.revision],
      [t('size'), (model.bytes / 1024 ** 3).toFixed(2) + ' GiB (' + model.bytes + ' B)'],
      [t('hash'), model.sha256 ?? t('unverified_hash')], [t('license_label'), model.license || t('unknown')],
      [t('destination'), model.directory], [t('resume_hint')]];
    c.details.textContent = lines.map(line => line.join(' ')).join('\n'); state();
  }
  async function review(action) {
    clear(); const current = generation; busy = true; state(); c.details.textContent = t('working');
    try { const result = await action(); if (!disposed && current === generation) show(result); }
    catch { if (!disposed && current === generation) c.details.textContent = t('failed'); }
    finally { busy = false; if (!disposed) state(); }
  }
  on('catalog', 'change', () => { clear(); showEstimate(); }); on('repository', 'input', clear); on('file', 'input', clear);
  on('purpose', 'change', () => { clear(); resetRecommendations(); renderCatalog(); });
  on('distribution', 'change', () => { clear(); renderCatalog(); });
  for (const id of ['family', 'capacity']) on(id, 'change', () => { clear(); renderCatalog(); });
  on('context', 'change', () => { clear(); resetRecommendations(); renderCatalog(); }); on('unverified', 'change', state);
  for (const id of ['gpu', 'gpu-fit']) on(id, 'change', () => { clear(); showResources(); renderCatalog(); });
  on('catalog-preview', 'click', () => { void review(() => api.catalogPreview(Number(c.catalog.value))); });
  on('preview', 'click', () => { void review(() => api.preview({ repository: c.repository.value, file: c.file.value })); });
  on('recommend', 'click', async () => {
    clear(); busy = true; state(); c.details.textContent = t('working');
    try {
      const result = await api.recommend({ purpose: c.purpose.value, context: Number(c.context.value) });
      if (disposed) return;
      recommended = result.results; byGpuFamily = result.byGpuFamily ?? {}; observedResources = result.resources;
      c.gpu.replaceChildren(...['', ...Object.keys(byGpuFamily)].map(family => {
        const option = document.createElement('option'); option.value = family; option.textContent = family || t('auto'); return option;
      }));
      c.gpu.value = ''; c['gpu-fit'].checked = false; renderCatalog();
      c.details.textContent = '';
      showResources();
    } catch { if (!disposed) c.details.textContent = t('failed'); }
    finally { busy = false; if (!disposed) state(); }
  });
  const openLink = kind => () => {
    if (preview) void api.link({ id: preview.id, kind }).catch(() => { c.details.textContent = t('failed'); });
  };
  on('page', 'click', openLink('page')); on('license', 'click', openLink('license')); on('base', 'click', openLink('base'));
  on('install', 'click', async () => {
    if (!preview || busy) return;
    busy = downloading = true; state(); c.details.textContent = t('working');
    try {
      await api.install({ id: preview.id, allowUnverified: c.unverified.checked });
      preview = null; c.details.textContent = t('done');
      try { await onInstalled(); } catch { /* 取得結果は保持し、一覧は手動更新できる。 */ }
    } catch (error) { c.details.textContent = error?.name === 'AbortError' || cancelled ? t('cancelled') : t('failed'); }
    finally { busy = downloading = cancelled = false; updateProgressDisplay(meter, percent, null, null); if (!disposed) state(); }
  });
  let cancelled = false;
  on('cancel', 'click', () => { if (downloading) { cancelled = true; void api.cancel(); } });
  const unsubscribe = api.onProgress(progress => {
    if (downloading && !disposed) {
      updateProgressDisplay(meter, percent, progress.received, progress.total);
      c.details.textContent = t('progress') + ': ' + progress.received + ' / ' + (progress.total ?? t('unknown'));
    }
  });
  void api.list().then(models => { if (!disposed) { catalog = models; populateFamilies(); renderCatalog(); } }).catch(() => {
    if (!disposed) c.details.textContent = t('failed');
  });
  state();
  return { dispose() { disposed = true; generation++; unsubscribe();
    for (const [id, event, handler] of listeners) c[id].removeEventListener(event, handler);
  } };
}
