import { validateLtxVideoRequest, videoGenerationPreset, videoGenerationNegative } from '../domain/comfy-video-workflow.js';
import { getMediaJobTiming, getMediaJobFailureKey } from './media-job-presentation.js';
import { connectAdditionalLoras } from './additional-loras-ui.js';
import { connectWanA14b } from './wan-a14b-ui.js';
import { replayPromptPolicy } from '../domain/common-media-prompts.js';
import { connectCommonPromptPreview } from './common-prompt-preview.js';

export async function loadVideoSourcePages(readPage, pageSize) {
  if (typeof readPage !== 'function' || ![50, 100].includes(pageSize)) throw new TypeError('Invalid media page size.');
  const records = [], ids = new Set();
  for (let offset = 0; offset <= 100000; offset += pageSize) {
    const page = await (offset ? readPage(offset) : readPage());
    if (!Array.isArray(page) || page.length > pageSize) throw new Error('Invalid media source page.');
    for (const record of page) {
      if (!record?.id || ids.has(record.id)) throw new Error('Media source list changed.');
      ids.add(record.id); records.push(record);
    }
    if (page.length < pageSize) return records;
  }
  throw new Error('Media source list exceeds the supported size.');
}

export function connectVideoGeneration({ document, api, format, listModels, getOriginSession = () => null, getCommonPrompts,
  scheduleInterval = setInterval, cancelInterval = clearInterval }) {
  const model = document.querySelector('#video-generation-model');
  const controls = {
    'form': document.querySelector('#video-generation-form'),
    'prompt': document.querySelector('#video-generation-prompt'),
    'negative': document.querySelector('#video-generation-negative'),
    'width': document.querySelector('#video-generation-width'),
    'height': document.querySelector('#video-generation-height'),
    'frames': document.querySelector('#video-generation-frames'),
    'steps': document.querySelector('#video-generation-steps'),
    'seed': document.querySelector('#video-generation-seed'),
    'cfg': document.querySelector('#video-generation-cfg'),
    'load': document.querySelector('#video-generation-load'),
    'image': document.querySelector('#video-generation-image'),
    'video': document.querySelector('#video-generation-video'),
    'transform': document.querySelector('#video-generation-transform'),
    'lip-sync': document.querySelector('#video-generation-lip-sync'),
    'audio': document.querySelector('#video-generation-audio'),
    'start': document.querySelector('#video-generation-start'),
    'strength': document.querySelector('#video-generation-strength'),
    'end-image': document.querySelector('#video-generation-end-image'),
    'run': document.querySelector('#video-generation-run'),
    'cancel': document.querySelector('#video-generation-cancel'),
    'status': document.querySelector('#video-generation-status'),
  };
  const names = ['form', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video', 'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'status'];
  const elements = Object.fromEntries(names.map(key => [key, controls[key]]));
  if (names.some(key => !elements[key]) || !['images', 'videos', 'run', 'cancel'].every(key => typeof api?.[key] === 'function')) return () => {};
  let replayPolicy;
  const compositions = new Map();
  const historyInfo = document.querySelector('#video-generation-prompt-history');
  const showHistory = () => {
    if (!historyInfo) return;
    const composition = compositions.get(elements.video.value);
    historyInfo.hidden = !composition;
    historyInfo.textContent = composition ? JSON.stringify(composition, null, 2) : '';
  };
  const resetCommonPreview = connectCommonPromptPreview({ button: document.querySelector('#video-generation-common-preview'),
    output: document.querySelector('#video-generation-common-result'), kind: 'video', format, getCommonPrompts,
    getInput: () => ({ prompt: elements.prompt.value, negative: elements.negative.value, promptPolicy: replayPolicy }) });
  const onPromptEdit = () => { replayPolicy = undefined; resetCommonPreview(); };
  elements.prompt.addEventListener('input', onPromptEdit); elements.negative.addEventListener('input', onPromptEdit);
  elements.video.addEventListener('change', showHistory);
  const reuse = document.querySelector('#video-generation-reuse');
  const jobList = document.querySelector('#video-generation-jobs');
  const retry = document.querySelector('#video-generation-retry');
  let jobs = new Map(), jobRevision = 0, jobPoll = null, pollingJobs = false, preferredJob = null;
  const images = new Map(), videos = new Map(), audios = new Map(), recipes = new Map(), transforms = new Map(), sources = new Map(), lipSyncRecipes = new Set();
  let busy = false, disposed = false, previousModel = model?.value ?? '';
  const a14b = connectWanA14b({ document, format, onChange: () => update() });
  const loraSelect = document.querySelector('#video-generation-lora');
  const loras = connectAdditionalLoras({ document, primary: loraSelect,
    strength: document.querySelector('#video-generation-lora-strength'),
    add: document.querySelector('#video-generation-lora-add'), container: document.querySelector('#video-generation-lora-list'), format, onChange: () => update() });
  async function refreshLoras() {
    if (!loras || typeof listModels !== 'function') return;
    try {
      const models = await listModels();
      if (disposed) return;
      a14b?.setModels(models);
      const previous = loraSelect.value;
      const none = document.createElement('option'); none.value = ''; none.textContent = format('gui_generated_image_no_lora');
      loraSelect.replaceChildren(none, ...models.filter(item => item.capabilities?.includes('video-lora')).map(item => {
        const option = document.createElement('option'); option.value = item.id; option.textContent = item.label + ' / ' + item.version; return option;
      }));
      if ([...loraSelect.options].some(option => option.value === previous)) loraSelect.value = previous;
      loras.setModels(models.filter(item => item.capabilities?.includes('video-lora')));
      update();
    } catch { if (!disposed) elements.status.textContent = format('gui_agent_media_lora_failed'); }
  }
  const update = () => {
    loras?.setBusy(busy || model?.value === 'wan22-a14b');
    if (loraSelect) loraSelect.disabled = busy;
    const strength = document.querySelector('#video-generation-lora-strength');
    if (strength) strength.disabled = busy || !loraSelect?.value;
    for (const key of names.filter(key => !['form', 'status', 'cancel'].includes(key))) elements[key].disabled = busy;
    const selectedJob = jobs.get(jobList?.value);
    elements.cancel.disabled = !busy && !['queued', 'running'].includes(selectedJob?.status);
    const lipSync = Boolean(elements['lip-sync'].checked);
    const a14 = model?.value === 'wan22-a14b';
    const wan = model?.value === 'wan22-ti2v-5b' || a14;
    a14b?.show(a14, busy);
    if (model) model.disabled = busy || lipSync;
    elements['lip-sync'].disabled = busy || wan;
    elements.transform.disabled = busy || lipSync || wan;
    elements.audio.disabled = busy || !lipSync;
    elements.video.disabled = busy || lipSync || a14;
    elements.steps.disabled = elements.cfg.disabled = busy || lipSync;
    elements.start.disabled = elements.strength.disabled = busy || !elements.transform.checked;
    elements.image.disabled = busy || Boolean(elements.transform.checked) || (a14 && a14b?.read().mode === 't2v');
    elements['end-image'].disabled = busy || Boolean(elements.transform.checked) || lipSync || wan;
    elements.run.disabled = busy || (a14 && (!a14b || ![a14b.read().highId, a14b.read().lowId, a14b.read().encoderId, a14b.read().vaeId].every(Boolean)
      || (a14b.read().mode === 'i2v' && !images.has(elements.image.value)))) || (Boolean(elements.transform.checked) && !videos.has(elements.video.value))
      || (lipSync && (!images.has(elements.image.value) || !audios.has(elements.audio.value)));
    if (reuse) reuse.disabled = busy || !recipes.has(elements.video.value);
    if (jobList) jobList.disabled = busy;
    if (retry) retry.disabled = busy || !['failed', 'cancelled', 'interrupted'].includes(jobs.get(jobList?.value)?.status);
  };
  async function refreshJobs() {
    if (!jobList || typeof api.jobs !== 'function') return;
    const revision = ++jobRevision;
    const records = await api.jobs();
    if (disposed || revision !== jobRevision) return;
    const selected = preferredJob ?? jobList.value;
    jobs = new Map(records.map(job => [job.id, job]));
    jobList.replaceChildren(...records.map(job => {
      const option = document.createElement('option'); option.value = job.id;
      const timing = getMediaJobTiming(job);
      option.textContent = [job.id, format('gui_generated_job_' + job.status),
        job.stage && format('gui_generated_stage_' + job.stage),
        job.status === 'failed' && format(getMediaJobFailureKey(job.error)),
        Number.isSafeInteger(job.progress) ? job.progress + '%' : '',
        timing && format('gui_generated_job_elapsed') + ' ' + timing.elapsed + ' s',
        timing?.remaining != null && format('gui_generated_job_remaining') + ' ' + timing.remaining + ' s'].filter(Boolean).join(' / '); return option;
    }));
    if (jobs.has(selected)) { jobList.value = selected; preferredJob = null; }
    const pending = records.some(job => ['queued', 'running', 'cancelling'].includes(job.status));
    if (pending && jobPoll === null) jobPoll = scheduleInterval(async () => {
      if (pollingJobs || disposed) return;
      pollingJobs = true;
      try { await refreshJobs(); if (!disposed) update(); }
      catch { /* 次の周期で再試行する。 */ }
      finally { pollingJobs = false; }
    }, 1500);
    if (!pending && jobPoll !== null) { cancelInterval(jobPoll); jobPoll = null; }
  }
  const perform = action => async () => {
    if (busy) return;
    busy = true; update(); elements.status.textContent = format('gui_video_generate_working');
    try { await action(); } catch { if (!disposed) elements.status.textContent = format('gui_video_generate_failed'); }
    finally {
      try { await refreshJobs(); } catch { /* 一覧取得失敗で生成結果を変更しない。 */ }
      busy = false; if (!disposed) update();
    }
  };
  const load = perform(async () => {
    await refreshLoras();
    const records = await loadVideoSourcePages(api.images, 100); images.clear();
    for (const ref of records) images.set(ref.id, ref);
    for (const select of [elements.image, elements['end-image']]) {
      const option = document.createElement('option'); option.value = ''; option.textContent = format('gui_video_generate_none');
      select.replaceChildren(option, ...records.map(ref => {
        const item = document.createElement('option'); item.value = ref.id; item.textContent = ref.id; return item;
      }));
    }
    if (typeof api.audios === 'function') {
      const records = await loadVideoSourcePages(api.audios, 100); audios.clear();
      const none = document.createElement('option'); none.value = ''; none.textContent = format('gui_video_generate_none');
      elements.audio.replaceChildren(none, ...records.map(ref => {
        audios.set(ref.id, { kind: 'audio', id: ref.id, sha256: ref.sha256 });
        const item = document.createElement('option'); item.value = ref.id; item.textContent = ref.label; return item;
      }));
    }
    const clips = await loadVideoSourcePages(api.videos, 50); videos.clear(); recipes.clear(); transforms.clear(); sources.clear(); lipSyncRecipes.clear();
    for (const ref of clips) videos.set(ref.id, { kind: 'video', id: ref.id, sha256: ref.sha256 });
    const none = document.createElement('option'); none.value = ''; none.textContent = format('gui_video_generate_none');
    elements.video.replaceChildren(none, ...clips.map(ref => {
      videos.set(ref.id, { kind: 'video', id: ref.id, sha256: ref.sha256 });
      if (ref.settings && ref.sourcesAvailable !== false) {
        try {
          const original = ref.sources ?? {};
          const matches = (map, source) => !source || map.get(source.id)?.sha256 === source.sha256;
          if (!matches(images, original.image) || !matches(images, original.endImage)
              || !matches(audios, original.audio) || !matches(videos, original.video)) throw new Error('Video source is unavailable.');
          recipes.set(ref.id, validateLtxVideoRequest(ref.settings));
          if (ref.promptComposition) compositions.set(ref.id, ref.promptComposition); else compositions.delete(ref.id);
          sources.set(ref.id, original);
          if (ref.lipSync) lipSyncRecipes.add(ref.id);
          if (ref.transform) {
            const transform = validateLtxVideoRequest({ ...ref.settings, transform: { ...ref.transform, source: original.video } }).transform;
            transforms.set(ref.id, transform);
          }
        } catch { recipes.delete(ref.id); /* 無効な条件は再利用しない。 */ }
      }
      const item = document.createElement('option'); item.value = ref.id; item.textContent = ref.id; return item;
    }));
    showHistory();
    elements.status.textContent = format('gui_video_generate_loaded');
  });
  const run = perform(async () => {
    const request = { prompt: elements.prompt.value, negative: elements.negative.value, ...(replayPolicy ? { promptPolicy: replayPolicy } : {}),
      ...(model?.value ? { modelId: model.value } : {}) };
    if (model?.value === 'wan22-a14b') request.wanA14b = a14b?.read();
    const selectedLoras = model?.value === 'wan22-a14b' ? [] : loras?.read() ?? [];
    if (selectedLoras.length) request.loras = selectedLoras;
    for (const key of ['width', 'height', 'frames', 'steps', 'seed', 'cfg']) request[key] = Number(elements[key].value);
    const settings = validateLtxVideoRequest(request);
    const transforming = Boolean(elements.transform.checked);
    const lipSync = Boolean(elements['lip-sync'].checked);
    const transform = transforming ? validateLtxVideoRequest({ ...settings, transform: { source: videos.get(elements.video.value),
      start: Number(elements.start.value), strength: Number(elements.strength.value) } }).transform : null;
    const payload = { ...settings, image: transforming || (settings.wanA14b?.mode === 't2v') ? null : images.get(elements.image.value) ?? null,
      endImage: transforming ? null : images.get(elements['end-image'].value) ?? null,
      continueVideo: transforming || lipSync || settings.wanA14b ? null : videos.get(elements.video.value) ?? null,
      ...(lipSync ? { lipSync: { audio: audios.get(elements.audio.value) } } : {}),
      ...(transform ? { transform } : {}),
      originSession: getOriginSession() };
    const queued = typeof api.enqueue === 'function';
    const result = await (queued ? api.enqueue(payload) : api.run(payload));
    if (queued && result?.id) preferredJob = result.id;
    elements.status.textContent = format(result ? (queued ? 'gui_generated_job_queued' : 'gui_video_generate_saved') : 'gui_generated_image_cancelled');
  });
  const submit = event => { event.preventDefault(); return run(); };
  const cancel = () => {
    if (!busy && typeof api.cancelJob === 'function' && jobList?.value) {
      void api.cancelJob(jobList.value).then(refreshJobs).then(update).catch(() => {});
    } else void api.cancel();
  };
  const retryJob = perform(async () => {
    const queued = typeof api.retryQueued === 'function';
    const result = await (queued ? api.retryQueued(jobList.value) : api.retry(jobList.value));
    if (queued && result?.id) preferredJob = result.id;
    elements.status.textContent = format(result ? (queued ? 'gui_generated_job_queued' : 'gui_video_generate_saved') : 'gui_generated_image_cancelled');
  });
  const restore = () => {
    const id = elements.video.value, settings = recipes.get(id);
    if (busy || !settings) return;
    for (const key of ['prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg']) elements[key].value = String(settings[key]);
    const composition = compositions.get(id);
    if (composition) { elements.prompt.value = composition.original.prompt; elements.negative.value = composition.original.negative; }
    replayPolicy = replayPromptPolicy(composition); resetCommonPreview();
    if (model) model.value = settings.modelId ?? '';
    previousModel = model?.value ?? '';
    a14b?.set(settings.wanA14b);
    loras?.set(settings.loras ?? []);
    const transform = transforms.get(id), original = sources.get(id) ?? {};
    for (const key of ['image', 'video', 'end-image']) elements[key].value = '';
    elements.image.value = original.image?.id ?? '';
    elements['end-image'].value = original.endImage?.id ?? '';
    elements.video.value = original.video?.id ?? '';
    elements.audio.value = original.audio?.id ?? '';
    elements.transform.checked = Boolean(transform);
    elements['lip-sync'].checked = lipSyncRecipes.has(id);
    elements.start.value = String(transform?.start ?? 0); elements.strength.value = String(transform?.strength ?? 0.65);
    elements.status.textContent = format('gui_video_generate_restored');
    update();
  };
  const handlers = [[elements.form, 'submit', submit], [elements.load, 'click', load], [elements.cancel, 'click', cancel]];
  if (reuse) reuse.addEventListener('click', restore);
  jobList?.addEventListener('change', update);
  retry?.addEventListener('click', retryJob);
  elements.video.addEventListener('change', update);
  elements.transform.addEventListener('change', update);
  const onLipSync = () => {
    if (elements['lip-sync'].checked) {
      if (model) model.value = '';
      elements.transform.checked = false; elements['end-image'].value = ''; elements.video.value = '';
      elements.steps.value = '8'; elements.cfg.value = '1';
    }
    update();
  };
  const onModel = () => {
    const previous = videoGenerationPreset(previousModel), next = videoGenerationPreset(model?.value);
    if (Object.keys(previous).every(key => elements[key].value === String(previous[key]))) {
      for (const [key, value] of Object.entries(next)) elements[key].value = String(value);
    }
    if (elements.negative.value === videoGenerationNegative(previousModel)) {
      elements.negative.value = videoGenerationNegative(model?.value);
    }
    previousModel = model?.value ?? '';
    if (['wan22-ti2v-5b', 'wan22-a14b'].includes(model?.value)) {
      elements.transform.checked = false; elements['lip-sync'].checked = false; elements['end-image'].value = '';
    }
    update();
  };
  model?.addEventListener('change', onModel);
  elements['lip-sync'].addEventListener('change', onLipSync);
  elements.image.addEventListener('change', update);
  elements.audio.addEventListener('change', update);
  for (const [element, event, fn] of handlers) element.addEventListener(event, fn);
  update();
  void refreshLoras();
  const dispose = () => {
    disposed = true;
    resetCommonPreview.dispose(); elements.prompt.removeEventListener('input', onPromptEdit); elements.negative.removeEventListener('input', onPromptEdit);
    elements.video.removeEventListener('change', showHistory);
    loras?.dispose();
    a14b?.dispose();
    model?.removeEventListener('change', onModel);
    if (jobPoll !== null) cancelInterval(jobPoll);
    reuse?.removeEventListener('click', restore);
    jobList?.removeEventListener('change', update);
    retry?.removeEventListener('click', retryJob);
    elements.video.removeEventListener('change', update);
    elements.transform.removeEventListener('change', update);
    elements['lip-sync'].removeEventListener('change', onLipSync);
    elements.image.removeEventListener('change', update);
    elements.audio.removeEventListener('change', update);
    for (const [element, event, fn] of handlers) element.removeEventListener(event, fn);
    if (busy) cancel();
  };
  dispose.readWanA14b = () => model?.value === 'wan22-a14b' ? a14b?.read() : undefined;
  return dispose;
}
