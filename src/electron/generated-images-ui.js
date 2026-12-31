import { connectMediaGoalEditor } from './media-goal-ui.js';
import { connectAdditionalLoras } from './additional-loras-ui.js';
import { getMediaJobTiming, getMediaJobFailureKey } from './media-job-presentation.js';
import { replayPromptPolicy } from '../domain/common-media-prompts.js';
import { connectCommonPromptPreview } from './common-prompt-preview.js';

export const getImageJobTiming = getMediaJobTiming;

export const getImageJobFailureKey = getMediaJobFailureKey;

export function connectGeneratedImages({ document, api, models, format, attachToConversation,
  onRevoke, getOriginSession = () => null, getCommonPrompts,
  schedulePoll = setTimeout, cancelPoll = clearTimeout }) {
  const element = name => document.querySelector('#generated-image-' + name);
  const names = ['form', 'model', 'prompt', 'negative', 'width', 'height', 'steps', 'cfg', 'seed',
    'count', 'priority', 'series', 'series-denoise', 'upscale-model', 'upscale-scale', 'upscale', 'background-color', 'background-tolerance', 'background-remove', 'lora', 'lora-strength', 'detailer', 'detailer-confidence', 'detailer-denoise', 'control', 'control-image', 'control-strength', 'control-start', 'control-end', 'edit', 'denoise', 'region', 'padding', 'generate', 'cancel', 'refresh', 'list', 'preview', 'export', 'reuse', 'status', 'jobs', 'retry-job', 'cancel-job'];
  const e = Object.fromEntries(names.map(name => [name, element(name)]));
  let replayPolicy;
  const resetCommonPreview = connectCommonPromptPreview({ button: element('common-preview'), output: element('common-result'),
    kind: 'image', format, getCommonPrompts, getInput: () => ({ prompt: e.prompt.value, negative: e.negative.value, promptPolicy: replayPolicy }) });
  const onPromptEdit = () => { replayPolicy = undefined; resetCommonPreview(); };
  e.prompt.addEventListener('input', onPromptEdit); e.negative.addEventListener('input', onPromptEdit);
  const loraList = connectAdditionalLoras({ document, primary: e.lora, strength: e['lora-strength'],
    add: element('lora-add'), container: element('lora-list'), format, onChange: controls });
  const importButton = document.querySelector('#generated-image-import');
  e.import = importButton;
  const search = document.querySelector('#generated-image-search');
  const favorites = document.querySelector('#generated-image-favorites');
  const favoriteButton = document.querySelector('#generated-image-favorite');
  const revokeButton = document.querySelector('#generated-image-revoke');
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
  const info = document.querySelector('#generated-image-info');
  const infoText = document.querySelector('#generated-image-info-text');
  const attach = document.querySelector('#generated-image-attach');
  const jobs = document.querySelector('#generated-image-jobs');
  const retryJob = document.querySelector('#generated-image-retry-job');
  const cancelJob = document.querySelector('#generated-image-cancel-job');
  const upscaleButton = document.querySelector('#generated-image-upscale');
  const upscaleModel = document.querySelector('#generated-image-upscale-model');
  const upscaleScale = document.querySelector('#generated-image-upscale-scale');
  const backgroundColor = document.querySelector('#generated-image-background-color');
  const backgroundTolerance = document.querySelector('#generated-image-background-tolerance');
  const backgroundRemove = document.querySelector('#generated-image-background-remove');
  const backgroundBirefnet = document.querySelector('#generated-image-background-birefnet');
  const postBackground = document.querySelector('#generated-image-postprocess-background');
  const postBackgroundMethod = document.querySelector('#generated-image-postprocess-background-method');
  const postUpscale = document.querySelector('#generated-image-postprocess-upscale');
  const quality = document.querySelector('#generated-image-quality'), qualityAttempts = element('quality-attempts'), qualitySeconds = element('quality-seconds');
  const qualityResources = element('quality-resources');
  const compare = document.querySelector('#generated-image-compare');
  if (!attach || !workflow || !search || !favorites || !favoriteButton || !thumbnails || !queueButton || !jobTiming || !postBackgroundMethod || !compare || !Object.values(e).every(Boolean) || !['generate', 'enqueue', 'cancel', 'list', 'preview', 'export', 'jobs', 'retry', 'cancelJob', 'importReference', 'setFavorite', 'thumbnail'].every(key => typeof api?.[key] === 'function')
      || typeof models?.list !== 'function') throw new TypeError('Generated image controls are required.');
  let busy = false, parentId = null, pinnedWorkflow = null, restoredSampling = null, availableModels = [], records = [], jobRecords = [], visibleRecords = [], thumbnailVersion = 0, disposed = false, upscaleModels = [];
  const listeners = [];
  listeners.push(connectMediaGoalEditor({ document, api, format }));
  const watchedJobs = new Set();
  let jobPollTimer = null, pollingJobs = false;
  function watchJob(id) {
    if (!id || disposed) return;
    watchedJobs.add(id);
    scheduleJobPoll();
  }
  function scheduleJobPoll() {
    if (disposed || pollingJobs || jobPollTimer !== null || !watchedJobs.size) return;
    jobPollTimer = schedulePoll(async () => {
      jobPollTimer = null;
      if (disposed) return;
      pollingJobs = true;
      try {
        const latest = await api.jobs();
        if (disposed) return;
        jobRecords = latest; renderJobTiming();
        const byId = new Map(latest.map(job => [job.id, job])), finished = [];
        for (const id of watchedJobs) {
          const job = byId.get(id);
          if (job && ['queued', 'running', 'cancelling'].includes(job.status)) continue;
          finished.push({ id, job });
        }
        if (finished.length) {
          await refresh();
          for (const { id } of finished) watchedJobs.delete(id);
          const completed = finished.findLast(item => item.job?.status === 'completed')?.job;
          if (completed && records.some(item => item.id === completed.result?.id)) {
            e.list.value = completed.result.id;
            await preview(); status('gui_generated_image_complete');
          } else if (finished.some(item => item.job?.status === 'failed')) status('gui_generated_image_failed');
          else if (finished.some(item => item.job?.status === 'cancelled')) status('gui_generated_image_cancelled');
        }
      } catch { /* 一時的な読取失敗では監視を次回へ引き継ぐ。 */ }
      finally { pollingJobs = false; scheduleJobPoll(); }
    }, 1500);
  }
  function status(key) { if (!disposed) e.status.textContent = format(key); }
  function renderJobTiming() {
    const job = jobRecords.find(item => item.id === jobs.value);
    if (!job) { jobTiming.textContent = ''; return; }
    const timing = getImageJobTiming(job);
    jobTiming.textContent = [format('gui_generated_job_' + job.status),
      ...(['running', 'cancelling', 'failed'].includes(job.status) && ['preparing', 'checking', 'offloading', 'starting', 'generating', 'saving', 'postprocessing', 'restoring'].includes(job.stage)
        ? [format('gui_generated_stage_' + job.stage)] : []),
      ...(job.status === 'failed' ? [format(getImageJobFailureKey(job.error))] : []),
      ...(Number.isSafeInteger(job.progress) ? [job.progress + '%'] : []),
      ...(timing ? [format('gui_generated_job_elapsed') + ' ' + timing.elapsed + ' s'] : []),
      ...(timing?.remaining != null ? [format('gui_generated_job_remaining') + ' ' + timing.remaining + ' s'] : [])].join(' / ');
  }
  function controls() {
    const negativeWarning = element('negative-warning');
    if (negativeWarning) negativeWarning.hidden = availableModels.find(item => item.id === e.model.value)?.imageComponents?.clipType !== 'flux';
    loraList?.setBusy(busy);
    for (const key of ['generate', 'refresh', 'import', 'model', 'prompt', 'negative', 'width', 'height', 'steps', 'cfg', 'seed', 'count', 'priority', 'series', 'lora', 'control', 'edit', 'denoise', 'region', 'padding', 'list', 'jobs']) e[key].disabled = busy;
    e['series-denoise'].disabled = busy || !e.series.checked;
    e['lora-strength'].disabled = busy || !e.lora.value;
    e.detailer.disabled = busy;
    e['detailer-confidence'].disabled = e['detailer-denoise'].disabled = busy || !e.detailer.value;
    for (const key of ['control-image', 'control-strength', 'control-start', 'control-end']) e[key].disabled = busy || !e.control.value;
    if (e.control.value && !e['control-image'].value) e.generate.disabled = true;
    queueButton.disabled = e.generate.disabled;
    workflow.disabled = busy;
    e.cancel.disabled = !busy;
    e.export.disabled = e.reuse.disabled = busy || !records.some(item => item.id === e.list.value);
    attach.disabled = e.export.disabled || typeof attachToConversation !== 'function';
    const selectedImage = records.find(item => item.id === e.list.value);
    if (compare) compare.disabled = busy || typeof api.compare !== 'function' || !selectedImage?.parentId
      || !records.some(item => item.id === selectedImage.parentId);
    e['upscale-model'].disabled = e['upscale-scale'].disabled = busy;
    e.upscale.disabled = busy || typeof api.upscale !== 'function' || !selectedImage || !e['upscale-model'].value
      || ![2, 4].includes(Number(e['upscale-scale'].value))
      || selectedImage.width * Number(e['upscale-scale'].value) > 2048 || selectedImage.height * Number(e['upscale-scale'].value) > 2048;
    e['background-color'].disabled = e['background-tolerance'].disabled = busy;
    e['background-remove'].disabled = busy || !selectedImage || typeof api.removeBackground !== 'function';
    if (backgroundBirefnet) backgroundBirefnet.disabled = e['background-remove'].disabled;
    const single = Number(e.count.value) === 1;
    postBackground.disabled = postUpscale.disabled = busy || !single;
    postBackgroundMethod.disabled = busy || !single || !postBackground.checked;
    if (!single) { postBackground.checked = false; postUpscale.checked = false; }
    if (postUpscale.checked && (!e['upscale-model'].value || ![2, 4].includes(Number(e['upscale-scale'].value))
        || Number(e.width.value) * Number(e['upscale-scale'].value) > 2048
        || Number(e.height.value) * Number(e['upscale-scale'].value) > 2048)) e.generate.disabled = true;
    queueButton.disabled = e.generate.disabled;
    if (quality) quality.disabled = e.generate.disabled || !single || e.series.checked
      || postBackground.checked || postUpscale.checked || typeof api.quality !== 'function';
    if (qualityAttempts) qualityAttempts.disabled = busy;
    if (qualitySeconds) qualitySeconds.disabled = busy;
    favoriteButton.disabled = busy || !selectedImage;
    if (revokeButton) revokeButton.disabled = busy || !selectedImage || typeof api.revoke !== 'function';
    favoriteButton.setAttribute('aria-pressed', String(Boolean(selectedImage?.favorite)));
    search.disabled = favorites.disabled = busy;
    if (selectedImage?.sourceReferenceRevoked || ['upscaled', 'background_removed'].includes(selectedImage?.source)
        || (selectedImage?.source === 'imported' && !selectedImage.embeddedGenerationInfo?.structured && !selectedImage.embeddedGenerationInfo?.basic)) e.reuse.disabled = true;
    const selected = jobRecords.find(item => item.id === jobs.value);
    retryJob.disabled = busy || !['failed', 'cancelled', 'interrupted'].includes(selected?.status);
    cancelJob.disabled = busy || !['queued', 'running'].includes(selected?.status);
  }
  e.model.addEventListener('change', controls);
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
    availableModels = available;
    const baseModels = available.filter(item => !item.capabilities || (item.capabilities.includes('image')
      && (!item.capabilities.includes('image-diffusion') || item.imageComponents)));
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
    loraList?.setModels(loras);
    const controlModels = available.filter(item => item.capabilities?.includes('image-controlnet'));
    const detailers = available.filter(item => item.capabilities?.includes('image-face-detailer'));
    const previousDetailer = e.detailer.value;
    options(e.detailer, [['', format('gui_generated_image_no_lora')], ...detailers.map(item => [item.id, item.label + ' / ' + item.version])]);
    if (detailers.some(item => item.id === previousDetailer)) e.detailer.value = previousDetailer;
    const previousControl = e.control.value, previousControlImage = e['control-image'].value;
    options(e.control, [['', format('gui_generated_image_no_lora')], ...controlModels.map(item => [item.id, item.label + ' / ' + item.version])]);
    if (controlModels.some(item => item.id === previousControl)) e.control.value = previousControl;
    options(e['control-image'], [['', format('gui_generated_image_select_control')], ...saved.map(item => [item.id, item.created])]);
    if (saved.some(item => item.id === previousControlImage)) e['control-image'].value = previousControlImage;
    renderGallery(previous);
    options(jobs, pending.map(item => [item.id, format('gui_generated_job_' + item.status) + ' / ' + item.created + (Number.isSafeInteger(item.progress) ? ' / ' + item.progress + '%' : '')]));
    for (const job of pending) if (['queued', 'running', 'cancelling'].includes(job.status)) watchJob(job.id);
    if (pending.some(item => item.id === previousJob)) jobs.value = previousJob;
    renderJobTiming();
    controls();
  }
  async function preview() {
    void renderThumbnails();
    if (info) { info.hidden = true; if (infoText) infoText.textContent = ''; }
    if (!e.list.value) { e.preview.removeAttribute('src'); e.preview.hidden = true; return; }
    const result = await api.preview(e.list.value);
    if (disposed) return;
    e.preview.src = result.data; e.preview.alt = result.metadata.prompt ?? format('gui_generated_image_imported'); e.preview.hidden = false;
    const record = result.metadata;
    const details = record.embeddedGenerationInfo?.parameters ?? (record.prompt !== undefined ? JSON.stringify({
      prompt: record.prompt, negative: record.negative, ...(record.promptComposition ? { promptComposition: record.promptComposition } : {}),
      modelId: record.modelId, modelSha256: record.modelSha256,
      width: record.width, height: record.height, seed: record.seed, steps: record.steps, cfg: record.cfg,
      sampling: record.sampling, loras: record.loras, control: record.control, detailer: record.detailer,
      edit: record.edit, workflow: record.workflow }, null, 2) : null);
    if (info && infoText && details) { infoText.textContent = details; info.hidden = false; }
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
  const onRevokeImage = () => run(async () => {
    const id = e.list.value;
    if (!records.some(item => item.id === id) || !await api.revoke(id)) return;
    onRevoke?.();
    if (parentId === id) parentId = null;
    records = records.filter(item => item.id !== id);
    await refresh(); await preview(); status('gui_audio_gallery_loaded');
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
      const originSession = getOriginSession();
      return { modelId: e.model.value, prompt: e.prompt.value, negative: e.negative.value, ...(replayPolicy ? { promptPolicy: replayPolicy } : {}),
        ...(restoredSampling && (!workflow.value || workflow.value === 'standard') ? { sampling: restoredSampling } : {}),
        ...(originSession ? { originSession } : {}),
        width: Number(e.width.value), height: Number(e.height.value), steps: Number(e.steps.value),
        cfg: Number(e.cfg.value), seed: Number(e.seed.value), count: Number(e.count.value), priority: Number(e.priority.value), parentId: edit ? e.list.value : parentId,
        ...(e.series.checked ? { seriesDenoise: Number(e['series-denoise'].value) } : {}),
        ...((postBackground.checked || postUpscale.checked) ? { postprocess: {
          ...(postBackground.checked ? { background: postBackgroundMethod.value === 'birefnet' ? { method: 'birefnet' }
            : { color: backgroundColor.value, tolerance: Number(backgroundTolerance.value) } } : {}),
          ...(postUpscale.checked ? { upscale: { modelId: upscaleModel.value, scale: Number(upscaleScale.value) } } : {}) } } : {}),
        ...(() => {
          const selected = loraList?.read() ?? (e.lora.value ? [{ id: e.lora.value, strength: Number(e['lora-strength'].value) }] : []);
          return selected.length ? { loras: selected } : {};
        })(),
        ...(e.detailer.value ? { detailer: { id: e.detailer.value, confidence: Number(e['detailer-confidence'].value),
          denoise: Number(e['detailer-denoise'].value) } } : {}),
        ...(e.control.value ? { control: { id: e.control.value, imageId: e['control-image'].value,
          strength: Number(e['control-strength'].value), start: Number(e['control-start'].value), end: Number(e['control-end'].value) } } : {}),
        ...(workflow.value && workflow.value !== 'auto' ? { workflowId: workflow.value } : {}),
        ...(pinnedWorkflow?.id === workflow.value ? { workflowVersion: pinnedWorkflow.version } : {}), ...(edit ? { edit } : {}) };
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
  const onQuality = () => {
    if (!form.reportValidity() || !qualityAttempts || !qualitySeconds || qualityResources?.reportValidity?.() === false) return;
    return run(async () => {
      status('gui_generated_image_working');
      const result = await api.quality({ request: buildRequest(), policy: {
        maxAttempts: Number(qualityAttempts.value), maxElapsedMs: Number(qualitySeconds.value) * 1000,
        ...(qualityResources?.value ? { maxResourceUnits: Number(qualityResources.value) } : {})
      } });
      if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
      await refresh();
      const id = result.result.best?.artifact?.metadata?.id;
      if (id && records.some(item => item.id === id)) { e.list.value = id; await preview(); }
      status('gui_image_quality_' + result.result.status);
      const evaluation = result.result.best?.evaluation ?? result.result.candidates?.at(-1)?.evaluation;
      const evidence = evaluation?.checks?.semantic?.outcome === 'indeterminate'
        ? evaluation.checks.technical?.outcome !== 'pass' ? evaluation.checks.technical?.evidence : evaluation.checks.semantic.evidence
        : evaluation?.checks?.semantic?.evidence;
      if (evidence && !disposed) e.status.textContent += ' / ' + evidence;
    });
  };
  const onCompare = () => run(async () => {
    const result = await api.compare(e.list.value);
    if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
    status('gui_generated_image_compared');
    if (result.result?.evidence && !disposed) e.status.textContent += ' / ' + result.result.outcome + ' / ' + result.result.evidence;
  });
  const onUpscale = () => run(async () => {
    const result = await api.upscale({ imageId: e.list.value, modelId: e['upscale-model'].value, scale: Number(e['upscale-scale'].value) });
    if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
    await refresh(); jobs.value = result.result.id; status('gui_generated_image_queued'); watchJob(result.result.id);
  });
  const removeBackground = request => run(async () => {
    const result = await api.removeBackground({ imageId: e.list.value, ...request });
    if (result.cancelled) { status('gui_generated_image_cancelled'); return; }
    await refresh(); jobs.value = result.result.id; status('gui_generated_image_queued'); watchJob(result.result.id);
  });
  const onRemoveBackground = () => removeBackground({ color: e['background-color'].value, tolerance: Number(e['background-tolerance'].value) });
  const onRemoveBirefnet = () => removeBackground({ method: 'birefnet' });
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
  const onAttach = () => run(async () => {
    await attachToConversation(e.list.value);
    status('gui_generated_image_attached');
  });
  const onReuse = () => {
    let item = records.find(record => record.id === e.list.value);
    if (!item || item.sourceReferenceRevoked || ['upscaled', 'background_removed'].includes(item.source)) return;
    if (item.source === 'imported') {
      const data = item.embeddedGenerationInfo?.structured ?? item.embeddedGenerationInfo?.basic;
      if (!data) return;
      const matches = data.modelSha256 ? availableModels.filter(model => model.capabilities?.includes('image')
        && model.sha256?.startsWith(data.modelSha256)) : [];
      if (data.modelSha256 && matches.length !== 1) { status('gui_generated_image_metadata_model_missing'); return; }
      const modelId = matches[0]?.id ?? e.model.value;
      if (!modelId) { status('gui_generated_image_failed'); return; }
      const parent = data.referenceSha256 ? records.find(record => record.sha256 === data.referenceSha256) : null;
      const controlImage = data.control?.imageSha256 ? records.find(record => record.sha256 === data.control.imageSha256) : null;
      if ((data.edit && !parent) || (data.control && !controlImage)) { status('gui_generated_image_metadata_reference_missing'); return; }
      const assets = [...(Array.isArray(data.loras) ? data.loras : []), ...(data.control ? [data.control] : []), ...(data.detailer ? [data.detailer] : [])];
      if (assets.some(asset => !availableModels.some(model => model.id === asset.id && model.sha256 === asset.sha256))
          || (data.workflow && ![...workflow.options].some(option => option.value === data.workflow.id))) {
        status('gui_generated_image_metadata_asset_missing'); return;
      }
      item = { ...data, id: item.id, modelId, parentId: parent?.id ?? null,
        ...(data.control ? { control: { ...data.control, imageId: controlImage.id } } : {}) };
    }
    if (item.edit && !records.some(record => record.id === item.parentId)) { status('gui_generated_image_failed'); return; }
    parentId = item.edit ? item.parentId : null; restoredSampling = item.sampling ?? null;
    e.model.value = item.modelId; e.prompt.value = item.promptComposition?.original.prompt ?? item.prompt;
    e.negative.value = item.promptComposition?.original.negative ?? item.negative;
    replayPolicy = replayPromptPolicy(item.promptComposition); resetCommonPreview();
    pinnedWorkflow = item.workflow ?? null;
    const workflowId = pinnedWorkflow?.id ?? 'standard';
    if (![...(workflow.options ?? [])].some(option => option.value === workflowId)) {
      const option = document.createElement('option'); option.value = workflowId; option.textContent = workflowId;
      workflow.append(option);
    }
    workflow.value = workflowId;
    e.count.value = '1';
    if (loraList) loraList.set(item.loras ?? []);
    if (!loraList) { e.lora.value = item.loras?.[0]?.id ?? ''; e['lora-strength'].value = String(item.loras?.[0]?.strength ?? 1); }
    e.detailer.value = item.detailer?.id ?? '';
    e['detailer-confidence'].value = String(item.detailer?.confidence ?? 0.35);
    e['detailer-denoise'].value = String(item.detailer?.denoise ?? 0.35);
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
      e.list.value = item.parentId;
      void preview().catch(() => status('gui_generated_image_failed'));
      e.denoise.value = String(item.edit.denoise);
      if (item.edit.padding) e.padding.value = ['left', 'top', 'right', 'bottom'].map(key => item.edit.padding[key]).join(',');
      if (item.edit.region) e.region.value = ['x', 'y', 'width', 'height'].map(key => item.edit.region[key]).join(',');
    }
    if (records.find(record => record.id === item.id)?.embeddedGenerationInfo?.basic) {
      e.status.textContent = format('gui_generated_image_basic_reused');
    } else status('gui_generated_image_reused');
    if (pinnedWorkflow && !disposed) e.status.textContent += ' / v' + pinnedWorkflow.version;
    controls();
  };
  form.addEventListener('submit', onSubmit);
  const onLora = () => controls();
  const onWorkflow = () => { pinnedWorkflow = null; restoredSampling = null; controls(); };
  workflow.addEventListener('change', onWorkflow);
  e.detailer.addEventListener('change', onLora);
  e.series.addEventListener('change', onLora);
  e.control.addEventListener('change', onLora);
  e['control-image'].addEventListener('change', onLora);
  cancel.addEventListener('click', onCancel);
  refreshButton.addEventListener('click', onRefresh);
  importButton.addEventListener('click', onImport);
  search.addEventListener('input', onFilter);
  favorites.addEventListener('change', onFilter);
  favoriteButton.addEventListener('click', onFavorite);
  if (revokeButton) revokeButton.addEventListener('click', onRevokeImage);
  queueButton.addEventListener('click', onQueue);
  if (quality) quality.addEventListener('click', onQuality);
  compare.addEventListener('click', onCompare);
  upscaleButton.addEventListener('click', onUpscale);
  backgroundRemove.addEventListener('click', onRemoveBackground);
  backgroundBirefnet.addEventListener('click', onRemoveBirefnet);
  backgroundColor.addEventListener('input', controls);
  backgroundTolerance.addEventListener('input', controls);
  postBackground.addEventListener('change', controls); postUpscale.addEventListener('change', controls);
  postBackgroundMethod.addEventListener('change', controls);
  e.count.addEventListener('input', controls); e.width.addEventListener('input', controls); e.height.addEventListener('input', controls);
  upscaleModel.addEventListener('change', onLora);
  upscaleScale.addEventListener('change', onLora);
  list.addEventListener('change', onList);
  exportButton.addEventListener('click', onExport);
  attach.addEventListener('click', onAttach);
  reuse.addEventListener('click', onReuse);
  jobs.addEventListener('change', onJobChange);
  retryJob.addEventListener('click', onRetryJob);
  cancelJob.addEventListener('click', onCancelJob);
  listeners.push(() => {
    form.removeEventListener('submit', onSubmit);
    e.detailer.removeEventListener('change', onLora);
    e.series.removeEventListener('change', onLora);
    e.control.removeEventListener('change', onLora); e['control-image'].removeEventListener('change', onLora); cancel.removeEventListener('click', onCancel);
    refreshButton.removeEventListener('click', onRefresh); importButton.removeEventListener('click', onImport); list.removeEventListener('change', onList);
    search.removeEventListener('input', onFilter); favorites.removeEventListener('change', onFilter); favoriteButton.removeEventListener('click', onFavorite);
    revokeButton?.removeEventListener('click', onRevokeImage);
    queueButton.removeEventListener('click', onQueue);
    quality?.removeEventListener('click', onQuality);
    compare.removeEventListener('click', onCompare);
    backgroundRemove.removeEventListener('click', onRemoveBackground);
    backgroundBirefnet.removeEventListener('click', onRemoveBirefnet);
    backgroundColor.removeEventListener('input', controls);
    backgroundTolerance.removeEventListener('input', controls);
    postBackground.removeEventListener('change', controls); postUpscale.removeEventListener('change', controls);
  postBackgroundMethod.removeEventListener('change', controls);
    e.count.removeEventListener('input', controls); e.width.removeEventListener('input', controls); e.height.removeEventListener('input', controls);
    upscaleButton.removeEventListener('click', onUpscale);
    upscaleModel.removeEventListener('change', onLora); upscaleScale.removeEventListener('change', onLora);
    exportButton.removeEventListener('click', onExport); reuse.removeEventListener('click', onReuse);
    workflow.removeEventListener('change', onWorkflow);
    attach.removeEventListener('click', onAttach);
    jobs.removeEventListener('change', onJobChange); retryJob.removeEventListener('click', onRetryJob);
    cancelJob.removeEventListener('click', onCancelJob);
  });
  void run(async () => { await refresh(); await preview(); });
  return { sceneRequest(description) {
    if (busy || disposed) throw new Error('Image settings are unavailable.');
    const request = buildRequest();
    if (request.edit || request.control || request.postprocess || request.seriesDenoise !== undefined) {
      throw new Error('Storyboard generation requires text-to-image settings.');
    }
    return { ...request, prompt: description, count: 1, parentId: null };
  }, async focusRecord(id) {
    if (busy || disposed) throw new Error('Image gallery is unavailable.');
    search.value = ''; favorites.checked = false;
    await refresh();
    if (!records.some(item => item.id === id)) throw new Error('Image is unavailable.');
    e.list.value = id; await preview(); e.list.focus(); e.list.scrollIntoView({ block: 'nearest' });
  }, dispose() { disposed = true; if (jobPollTimer !== null) cancelPoll(jobPollTimer);
    jobPollTimer = null; watchedJobs.clear(); loraList?.dispose(); listeners.forEach(remove => remove());
    resetCommonPreview.dispose(); e.prompt.removeEventListener('input', onPromptEdit); e.negative.removeEventListener('input', onPromptEdit);
    e.model.removeEventListener('change', controls); } };
}
