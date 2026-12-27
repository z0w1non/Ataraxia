export function getImageJobTiming(job, now = Date.now()) {
  if (job?.status === 'interrupted') return null;
  const start = Date.parse(job?.started ?? '');
  if (!Number.isFinite(start) || !Number.isFinite(now)) return null;
  const active = ['running', 'cancelling'].includes(job.status);
  const end = active ? now : Date.parse(job.updated ?? '');
  if (!Number.isFinite(end) || end < start) return null;
  const elapsed = Math.floor((end - start) / 1000);
  const remaining = active && Number.isSafeInteger(job.progress) && job.progress > 0 && job.progress < 100
    ? Math.ceil(elapsed * (100 - job.progress) / job.progress) : null;
  return { elapsed, remaining };
}

export function connectGeneratedImages({ document, api, models, format }) {
  const element = name => document.querySelector('#generated-image-' + name);
  const names = ['form', 'model', 'prompt', 'negative', 'width', 'height', 'steps', 'cfg', 'seed',
    'count', 'priority', 'series', 'series-denoise', 'upscale-model', 'upscale-scale', 'upscale', 'background-color', 'background-tolerance', 'background-remove', 'lora', 'lora-strength', 'control', 'control-image', 'control-strength', 'control-start', 'control-end', 'edit', 'denoise', 'region', 'padding', 'generate', 'cancel', 'refresh', 'list', 'preview', 'export', 'reuse', 'status', 'jobs', 'retry-job', 'cancel-job'];
  const e = Object.fromEntries(names.map(name => [name, element(name)]));
  const importButton = document.querySelector('#generated-image-import');
  e.import = importButton;
  const search = document.querySelector('#generated-image-search');
  const favorites = document.querySelector('#generated-image-favorites');
  const favoriteButton = document.querySelector('#generated-image-favorite');
  const thumbnails = document.querySelector('#generated-image-thumbnails');
  const queueButton = document.querySelector('#generated-image-queue');
  const jobTiming = document.querySelector('#generated-image-job-timing');
  const workflow = document.querySelector('#generated-image-workflow');
  const form = document.querySelector('#generated-image-form');
  const cancel = document.querySelector('#generated-image-cancel');
  const refreshButton = document.querySelector('#generated-image-refresh');
  const list = document.querySelector('#generated-image-list');
  const exportButton = document.querySelector('#generated-image-export');
  const reuse = document.querySelector('#generated-image-reuse');
  const jobs = document.querySelector('#generated-image-jobs');
  const retryJob = document.querySelector('#generated-image-retry-job');
  const cancelJob = document.querySelector('#generated-image-cancel-job');
  const upscaleButton = document.querySelector('#generated-image-upscale');
  const upscaleModel = document.querySelector('#generated-image-upscale-model');
  const upscaleScale = document.querySelector('#generated-image-upscale-scale');
  const backgroundColor = document.querySelector('#generated-image-background-color');
  const backgroundTolerance = document.querySelector('#generated-image-background-tolerance');
  const backgroundRemove = document.querySelector('#generated-image-background-remove');
  const postBackground = document.querySelector('#generated-image-postprocess-background');
  const postUpscale = document.querySelector('#generated-image-postprocess-upscale');
  if (!workflow || !search || !favorites || !favoriteButton || !thumbnails || !queueButton || !jobTiming || !Object.values(e).every(Boolean) || !['generate', 'enqueue', 'cancel', 'list', 'preview', 'export', 'jobs', 'retry', 'cancelJob', 'importReference', 'setFavorite', 'thumbnail'].every(key => typeof api?.[key] === 'function')
      || typeof models?.list !== 'function') throw new TypeError('Generated image controls are required.');
  let busy = false, parentId = null, records = [], jobRecords = [], visibleRecords = [], thumbnailVersion = 0, disposed = false, upscaleModels = [];
  const listeners = [];
  const jobTimers = new Map();
  function watchJob(id) {
    if (!id || disposed || jobTimers.has(id)) return;
    const schedule = () => jobTimers.set(id, setTimeout(async () => {
      jobTimers.delete(id);
      if (disposed) return;
      try {
        const latest = await api.jobs(), job = latest.find(item => item.id === id);
        if (disposed) return;
        jobRecords = latest; renderJobTiming();
        if (job && ['queued', 'running', 'cancelling'].includes(job.status)) { schedule(); return; }
        await refresh();
        if (job?.status === 'completed') {
          if (records.some(item => item.id === job.result?.id)) e.list.value = job.result.id;
          await preview(); status('gui_generated_image_complete');
        } else status(job?.status === 'cancelled' ? 'gui_generated_image_cancelled' : 'gui_generated_image_failed');
      } catch { status('gui_generated_image_failed'); }
    }, 1500));
    schedule();
  }
  function status(key) { if (!disposed) e.status.textContent = format(key); }
  function renderJobTiming() {
    const job = jobRecords.find(item => item.id === jobs.value);
    if (!job) { jobTiming.textContent = ''; return; }
    const timing = getImageJobTiming(job);
    jobTiming.textContent = [format('gui_generated_job_' + job.status),
      ...(Number.isSafeInteger(job.progress) ? [job.progress + '%'] : []),
      ...(timing ? [format('gui_generated_job_elapsed') + ' ' + timing.elapsed + ' s'] : []),
      ...(timing?.remaining != null ? [format('gui_generated_job_remaining') + ' ' + timing.remaining + ' s'] : [])].join(' / ');
  }
  function controls() {
    for (const key of ['generate', 'refresh', 'import', 'model', 'prompt', 'negative', 'width', 'height', 'steps', 'cfg', 'seed', 'count', 'priority', 'series', 'lora', 'control', 'edit', 'denoise', 'region', 'padding', 'list', 'jobs']) e[key].disabled = busy;
    e['series-denoise'].disabled = busy || !e.series.checked;
    e['lora-strength'].disabled = busy || !e.lora.value;
    for (const key of ['control-image', 'control-strength', 'control-start', 'control-end']) e[key].disabled = busy || !e.control.value;
    if (e.control.value && !e['control-image'].value) e.generate.disabled = true;
    queueButton.disabled = e.generate.disabled;
    workflow.disabled = busy;
    e.cancel.disabled = !busy;
    e.export.disabled = e.reuse.disabled = busy || !records.some(item => item.id === e.list.value);
    const selectedImage = records.find(item => item.id === e.list.value);
    e['upscale-model'].disabled = e['upscale-scale'].disabled = busy;
    e.upscale.disabled = busy || typeof api.upscale !== 'function' || !selectedImage || !e['upscale-model'].value
      || ![2, 4].includes(Number(e['upscale-scale'].value))
      || selectedImage.width * Number(e['upscale-scale'].value) > 2048 || selectedImage.height * Number(e['upscale-scale'].value) > 2048;
    e['background-color'].disabled = e['background-tolerance'].disabled = busy;
    e['background-remove'].disabled = busy || !selectedImage || typeof api.removeBackground !== 'function';
    const single = Number(e.count.value) === 1;
    postBackground.disabled = postUpscale.disabled = busy || !single;
    if (!single) { postBackground.checked = false; postUpscale.checked = false; }
    if (postUpscale.checked && (!e['upscale-model'].value || ![2, 4].includes(Number(e['upscale-scale'].value))
        || Number(e.width.value) * Number(e['upscale-scale'].value) > 2048
        || Number(e.height.value) * Number(e['upscale-scale'].value) > 2048)) e.generate.disabled = true;
    queueButton.disabled = e.generate.disabled;
    favoriteButton.disabled = busy || !selectedImage;
    favoriteButton.setAttribute('aria-pressed', String(Boolean(selectedImage?.favorite)));
    search.disabled = favorites.disabled = busy;
    if (['imported', 'upscaled', 'background_removed'].includes(selectedImage?.source)) e.reuse.disabled = true;
    const selected = jobRecords.find(item => item.id === jobs.value);
    retryJob.disabled = busy || !['failed', 'cancelled', 'interrupted'].includes(selected?.status);
    cancelJob.disabled = busy || !['queued', 'running'].includes(selected?.status);
  }
  function options(select, entries) {
    select.replaceChildren(...entries.map(([id, label]) => {
      const option = document.createElement('option'); option.value = id; option.textContent = label; return option;
    }));
  }
  function renderGallery(previous = e.list.value) {
    const query = search.value.trim().toLocaleLowerCase();
    const visible = records.filter(item => (!favorites.checked || item.favorite)
      && [item.prompt, item.negative, item.modelId, item.seed, item.created, item.width, item.height]
        .some(value => String(value ?? '').toLocaleLowerCase().includes(query)));
    visibleRecords = visible;
    options(e.list, visible.map(item => [item.id, (item.favorite ? '★ ' : '') + item.created
      + (item.source === 'imported' ? ' / ' + format('gui_generated_image_imported') : '')]));
    if (visible.some(item => item.id === previous)) e.list.value = previous;
  }
  async function renderThumbnails() {
    const version = ++thumbnailVersion;
    thumbnails.replaceChildren();
    const index = visibleRecords.findIndex(item => item.id === e.list.value);
    if (index < 0) return;
    const start = Math.floor(index / 12) * 12;
    for (const item of visibleRecords.slice(start, start + 12)) {
      if (disposed || version !== thumbnailVersion) return;
      try {
        const data = await api.thumbnail(item.id);
        if (disposed || version !== thumbnailVersion) return;
        const image = document.createElement('img');
        image.src = data; image.alt = item.created; image.setAttribute('aria-current', String(item.id === e.list.value));
        thumbnails.append(image);
      } catch { /* 一枚の失敗で他の一覧を失わない。 */ }
    }
  }
  async function refresh() {
    const [available, saved, pending] = await Promise.all([models.list(), api.list(), api.jobs()]);
    if (disposed) return;
    const selected = e.model.value, previous = e.list.value, previousJob = jobs.value;
    records = saved; jobRecords = pending;
    const baseModels = available.filter(item => !item.capabilities || item.capabilities.includes('image'));
    const loras = available.filter(item => item.capabilities?.includes('image-lora'));
    upscaleModels = available.filter(item => item.capabilities?.includes('image-upscale'));
    const previousUpscale = e['upscale-model'].value;
    options(e['upscale-model'], [['', format('gui_generated_image_select_upscale')], ...upscaleModels.map(item => [item.id, item.label + ' / ' + item.version])]);
    if (upscaleModels.some(item => item.id === previousUpscale)) e['upscale-model'].value = previousUpscale;
    const previousLora = e.lora.value;
    options(e.model, baseModels.map(item => [item.id, item.label + ' / ' + item.version]));
    if (baseModels.some(item => item.id === selected)) e.model.value = selected;
    options(e.lora, [['', format('gui_generated_image_no_lora')], ...loras.map(item => [item.id, item.label + ' / ' + item.version])]);
    if (loras.some(item => item.id === previousLora)) e.lora.value = previousLora;
    const controlModels = available.filter(item => item.capabilities?.includes('image-controlnet'));
    const previousControl = e.control.value, previousControlImage = e['control-image'].value;
    options(e.control, [['', format('gui_generated_image_no_lora')], ...controlModels.map(item => [item.id, item.label + ' / ' + item.version])]);
    if (controlModels.some(item => item.id === previousControl)) e.control.value = previousControl;
    options(e['control-image'], [['', format('gui_generated_image_select_control')], ...saved.map(item => [item.id, item.created])]);
    if (saved.some(item => item.id === previousControlImage)) e['control-image'].value = previousControlImage;
    renderGallery(previous);
    options(jobs, pending.map(item => [item.id, format('gui_generated_job_' + item.status) + ' / ' + item.created + (Number.isSafeInteger(item.progress) ? ' / ' + item.progress + '%' : '')]));
    if (pending.some(item => item.id === previousJob)) jobs.value = previousJob;
    renderJobTiming();
    controls();
  }
  async function preview() {
    void renderThumbnails();
    if (!e.list.value) { e.preview.removeAttribute('src'); e.preview.hidden = true; return; }
    const result = await api.preview(e.list.value);
    if (disposed) return;
    e.preview.src = result.data; e.preview.alt = result.metadata.prompt ?? format('gui_generated_image_imported'); e.preview.hidden = false;
  }
  async function run(operation) {
    if (busy) return;
    busy = true; controls();
    try { await operation(); } catch { status('gui_generated_image_failed'); }
    finally { busy = false; if (!disposed) controls(); }
  }
  const onRefresh = () => run(async () => { await refresh(); await preview(); status('gui_generated_image_ready'); });
  const onImport = () => run(async () => {
    const result = await api.importReference();
    if (result.cancelled) return;
    await refresh(); e.list.value = result.result.id;
    if (Number.isSafeInteger(result.result.width) && Number.isSafeInteger(result.result.height)) {
      e.width.value = String(result.result.width); e.height.value = String(result.result.height); e.edit.value = 'reference';
    }
    await preview(); status('gui_generated_image_imported');
  });
  const onList = () => run(preview);
  const onFilter = () => run(async () => { renderGallery(); await preview(); });
  const onFavorite = () => run(async () => {
    const item = records.find(record => record.id === e.list.value);
    if (!item) return;
    await api.setFavorite(item.id, !item.favorite);
    await refresh(); await preview();
  });
  function buildRequest() {
      if (e.series.checked && Number(e.count.value) < 2) throw new TypeError('A series requires at least two images.');
      if (e.series.checked && workflow.value && !['auto', 'standard'].includes(workflow.value)) {
        throw new TypeError('A series requires automatic or standard workflows.');
      }
      const mode = e.edit.value || 'none';
      let edit;
      if (mode !== 'none') {
        if (!records.some(item => item.id === e.list.value)) throw new TypeError('A reference image is required.');
        edit = { mode, denoise: Number(e.denoise.value) };
        if (mode === 'outpaint') {
          const parts = e.padding.value.split(',').map(part => part.trim());
          if (parts.length !== 4 || parts.some(part => !/^\d+$/u.test(part))) throw new TypeError('Invalid padding.');
          const [left, top, right, bottom] = parts.map(Number);
          edit.padding = { left, top, right, bottom };
        }
        if (mode === 'region') {
          const parts = e.region.value.split(',').map(part => part.trim());
          if (parts.length !== 4 || parts.some(part => !/^\d+$/u.test(part))) throw new TypeError('Invalid region.');
          const [x, y, width, height] = parts.map(Number);
          edit.region = { x, y, width, height };
        }
      }
      return { modelId: e.model.value, prompt: e.prompt.value, negative: e.negative.value,
        width: Number(e.width.value), height: Number(e.height.value), steps: Number(e.steps.value),
        cfg: Number(e.cfg.value), seed: Number(e.seed.value), count: Number(e.count.value), priority: Number(e.priority.value), parentId: edit ? e.list.value : parentId,
        ...(e.series.checked ? { seriesDenoise: Number(e['series-denoise'].value) } : {}),
        ...((postBackground.checked || postUpscale.checked) ? { postprocess: {
          ...(postBackground.checked ? { background: { color: backgroundColor.value, tolerance: Number(backgroundTolerance.value) } } : {}),
          ...(postUpscale.checked ? { upscale: { modelId: upscaleModel.value, scale: Number(upscaleScale.value) } } : {}) } } : {}),
        ...(e.lora.value ? { lora: { id: e.lora.value, strength: Number(e['lora-strength'].value) } } : {}),
        ...(e.control.value ? { control: { id: e.control.value, imageId: e['control-image'].value,
          strength: Number(e['control-strength'].value), start: Number(e['control-start'].value), end: Number(e['control-end'].value) } } : {}),
        ...(workflow.value && workflow.value !== 'auto' ? { workflowId: workflow.value } : {}), ...(edit ? { edit } : {}) };
  }
  const onSubmit = event => {
    event.preventDefault();
    return run(async () => {
      status('gui_generated_image_working');
      const result = await api.generate(buildRequest());
      if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
      parentId = null;
      await refresh(); e.list.value = result.result.id; await preview(); status('gui_generated_image_complete');
    });
  };
  const onQueue = () => {
    if (!form.reportValidity()) return;
    return run(async () => {
      const result = await api.enqueue(buildRequest());
      if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
      await refresh(); jobs.value = result.result.id; await preview(); status('gui_generated_image_queued'); watchJob(result.result.id);
    });
  };
  const onUpscale = () => run(async () => {
    const result = await api.upscale({ imageId: e.list.value, modelId: e['upscale-model'].value, scale: Number(e['upscale-scale'].value) });
    if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
    await refresh(); jobs.value = result.result.id; status('gui_generated_image_queued'); watchJob(result.result.id);
  });
  const onRemoveBackground = () => run(async () => {
    const result = await api.removeBackground({ imageId: e.list.value, color: e['background-color'].value,
      tolerance: Number(e['background-tolerance'].value) });
    if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
    await refresh(); jobs.value = result.result.id; status('gui_generated_image_queued'); watchJob(result.result.id);
  });
  const onCancel = () => { void api.cancel().catch(() => status('gui_generated_image_failed')); };
  const onJobChange = () => { controls(); renderJobTiming(); };
  const onRetryJob = () => run(async () => {
    status('gui_generated_image_working');
    const result = await api.retry(jobs.value);
    await refresh();
    if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
    e.list.value = result.result.id; await preview(); status('gui_generated_image_complete');
  });
  const onCancelJob = () => run(async () => { await api.cancelJob(jobs.value); await refresh(); status('gui_generated_image_cancelled'); });
  const onExport = () => run(async () => { if (await api.export(e.list.value)) status('gui_generated_image_exported'); });
  const onReuse = () => {
    const item = records.find(record => record.id === e.list.value);
    if (!item || ['imported', 'upscaled', 'background_removed'].includes(item.source)) return;
    parentId = item.id; e.model.value = item.modelId; e.prompt.value = item.prompt; e.negative.value = item.negative;
    e.count.value = '1';
    if (item.lora && ![...e.lora.options].some(option => option.value === item.lora.id)) {
      const option = document.createElement('option'); option.value = item.lora.id; option.textContent = item.lora.id;
      e.lora.append(option);
    }
    e.lora.value = item.lora?.id ?? ''; e['lora-strength'].value = String(item.lora?.strength ?? 1);
    if (item.control) {
      for (const [key, value] of [['control', item.control.id], ['control-image', item.control.imageId]]) {
        if (![...e[key].options].some(option => option.value === value)) {
          const option = document.createElement('option'); option.value = value; option.textContent = value; e[key].append(option);
        }
        e[key].value = value;
      }
    } else { e.control.value = ''; e['control-image'].value = ''; }
    for (const [key, value] of [['control-strength', item.control?.strength ?? 1], ['control-start', item.control?.start ?? 0], ['control-end', item.control?.end ?? 1]]) e[key].value = String(value);
    for (const key of ['width', 'height', 'steps', 'cfg', 'seed']) e[key].value = String(item[key]);
    e.edit.value = item.edit?.mode ?? 'none';
    if (item.edit) {
      e.denoise.value = String(item.edit.denoise);
      if (item.edit.padding) e.padding.value = ['left', 'top', 'right', 'bottom'].map(key => item.edit.padding[key]).join(',');
      if (item.edit.region) e.region.value = ['x', 'y', 'width', 'height'].map(key => item.edit.region[key]).join(',');
    }
    status('gui_generated_image_reused');
  };
  form.addEventListener('submit', onSubmit);
  const onLora = () => controls();
  e.lora.addEventListener('change', onLora);
  e.series.addEventListener('change', onLora);
  e.control.addEventListener('change', onLora);
  e['control-image'].addEventListener('change', onLora);
  cancel.addEventListener('click', onCancel);
  refreshButton.addEventListener('click', onRefresh);
  importButton.addEventListener('click', onImport);
  search.addEventListener('input', onFilter);
  favorites.addEventListener('change', onFilter);
  favoriteButton.addEventListener('click', onFavorite);
  queueButton.addEventListener('click', onQueue);
  upscaleButton.addEventListener('click', onUpscale);
  backgroundRemove.addEventListener('click', onRemoveBackground);
  backgroundColor.addEventListener('input', controls);
  backgroundTolerance.addEventListener('input', controls);
  postBackground.addEventListener('change', controls); postUpscale.addEventListener('change', controls);
  e.count.addEventListener('input', controls); e.width.addEventListener('input', controls); e.height.addEventListener('input', controls);
  upscaleModel.addEventListener('change', onLora);
  upscaleScale.addEventListener('change', onLora);
  list.addEventListener('change', onList);
  exportButton.addEventListener('click', onExport);
  reuse.addEventListener('click', onReuse);
  jobs.addEventListener('change', onJobChange);
  retryJob.addEventListener('click', onRetryJob);
  cancelJob.addEventListener('click', onCancelJob);
  listeners.push(() => {
    form.removeEventListener('submit', onSubmit); e.lora.removeEventListener('change', onLora);
    e.series.removeEventListener('change', onLora);
    e.control.removeEventListener('change', onLora); e['control-image'].removeEventListener('change', onLora); cancel.removeEventListener('click', onCancel);
    refreshButton.removeEventListener('click', onRefresh); importButton.removeEventListener('click', onImport); list.removeEventListener('change', onList);
    search.removeEventListener('input', onFilter); favorites.removeEventListener('change', onFilter); favoriteButton.removeEventListener('click', onFavorite);
    queueButton.removeEventListener('click', onQueue);
    backgroundRemove.removeEventListener('click', onRemoveBackground);
    backgroundColor.removeEventListener('input', controls);
    backgroundTolerance.removeEventListener('input', controls);
    postBackground.removeEventListener('change', controls); postUpscale.removeEventListener('change', controls);
    e.count.removeEventListener('input', controls); e.width.removeEventListener('input', controls); e.height.removeEventListener('input', controls);
    upscaleButton.removeEventListener('click', onUpscale);
    upscaleModel.removeEventListener('change', onLora); upscaleScale.removeEventListener('change', onLora);
    exportButton.removeEventListener('click', onExport); reuse.removeEventListener('click', onReuse);
    jobs.removeEventListener('change', onJobChange); retryJob.removeEventListener('click', onRetryJob);
    cancelJob.removeEventListener('click', onCancelJob);
  });
  void run(async () => { await refresh(); await preview(); });
  return { dispose() { disposed = true; for (const timer of jobTimers.values()) clearTimeout(timer); jobTimers.clear(); listeners.forEach(remove => remove()); } };
}
