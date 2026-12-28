import { parseVideoSubtitles, formatVideoSubtitles } from '../domain/video-edit.js';
import { draftStoryboardScenes } from '../domain/manuscript-storyboard.js';

export function connectMediaComposition({ document, api, format, getOriginSession = () => null,
  getSceneRequest, generateScene, cancelScene, createOperationId = () => crypto.randomUUID() }) {
  const controls = {
    'storyboard': document.querySelector('#media-composition-storyboard'),
    'manuscript': document.querySelector('#media-composition-manuscript'),
    'manuscriptSeconds': document.querySelector('#media-composition-manuscript-seconds'),
    'manuscriptSpeaker': document.querySelector('#media-composition-manuscript-speaker'),
    'draft': document.querySelector('#media-composition-draft'),
    'storyPrompt': document.querySelector('#media-composition-story-prompt'),
    'generateScene': document.querySelector('#media-composition-generate-scene'),
    'storyScene': document.querySelector('#media-composition-story-scene'),
    'prepare': document.querySelector('#media-composition-prepare'),
    'load': document.querySelector('#media-composition-load'),
    'source': document.querySelector('#media-composition-source'),
    'duration': document.querySelector('#media-composition-duration'),
    'start': document.querySelector('#media-composition-start'),
    'gain': document.querySelector('#media-composition-gain'),
    'scene': document.querySelector('#media-composition-scene'),
    'audio': document.querySelector('#media-composition-audio'),
    'subtitles': document.querySelector('#media-composition-subtitles'),
    'plan': document.querySelector('#media-composition-plan'),
    'run': document.querySelector('#media-composition-run'),
    'cancel': document.querySelector('#media-composition-cancel'),
    'status': document.querySelector('#media-composition-status'),
  };
  const names = ['storyboard', 'manuscript', 'manuscriptSeconds', 'manuscriptSpeaker', 'draft', 'storyPrompt', 'generateScene', 'storyScene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'audio', 'subtitles', 'plan', 'run', 'cancel', 'status'];
  const elements = Object.fromEntries(names.map(name => [name, controls[name]]));
  if (names.some(name => !elements[name]) || !['list', 'prepare', 'run', 'cancel'].every(key => typeof api?.[key] === 'function')) return () => {};
  const { storyboard, manuscript, manuscriptSeconds, manuscriptSpeaker, draft, storyPrompt, storyScene, prepare, load, source, duration, start, gain, scene, audio, subtitles, plan, run, cancel, status } = elements;
  const records = new Map();
  let busy = false;
  let sceneOperation = null;
  const update = () => {
    for (const name of names.filter(name => !['cancel', 'status'].includes(name))) elements[name].disabled = busy;
    const selected = records.get(source.value);
    scene.disabled = busy || !['image', 'video'].includes(selected?.kind);
    audio.disabled = busy || selected?.kind !== 'audio';
    storyScene.disabled = busy || !['image', 'video'].includes(selected?.kind);
    elements.generateScene.disabled = busy || ![getSceneRequest, generateScene, cancelScene].every(fn => typeof fn === 'function');
    run.disabled = busy; cancel.disabled = !busy;
  };
  const perform = action => async () => {
    if (busy) return;
    busy = true; update();
    try { await action(); } catch { status.textContent = format('gui_composition_failed'); }
    finally { busy = false; update(); }
  };
  const read = () => JSON.parse(plan.value);
  const loadRecords = async () => {
    const list = await api.list(); records.clear();
    source.replaceChildren(...list.map(record => {
      const key = record.kind + ':' + record.id; records.set(key, record);
      const option = document.createElement('option'); option.value = key; option.textContent = record.kind + ' / ' + record.label; return option;
    }));
    status.textContent = format('gui_composition_loaded');
  };
  const onLoad = perform(loadRecords);
  const onDraft = () => {
    try {
      const value = JSON.parse(storyboard.value);
      if (!Array.isArray(value.scenes)) throw new TypeError('Invalid storyboard.');
      const scenes = draftStoryboardScenes({ text: manuscript.value, seconds: Number(manuscriptSeconds.value),
        speaker: manuscriptSpeaker.value === '' ? NaN : Number(manuscriptSpeaker.value) });
      if (value.scenes.length + scenes.length > 6) throw new RangeError('Too many scenes.');
      value.scenes.push(...scenes);
      storyboard.value = JSON.stringify(value, null, 2);
      status.textContent = format('gui_storyboard_drafted');
    } catch { status.textContent = format('gui_composition_failed'); }
  };
  const onStoryPrompt = () => {
    try {
      const value = JSON.parse(storyboard.value), target = document.querySelector('#generated-image-prompt');
      const description = value.scenes.find(scene => !scene.source && typeof scene.description === 'string')?.description;
      if (!description || !target || (target.value.trim() && target.value !== description)) {
        status.textContent = format('gui_storyboard_prompt_unavailable'); return;
      }
      target.value = description;
      target.dispatchEvent(new Event('input', { bubbles: true })); target.focus();
      status.textContent = format('gui_storyboard_prompt_ready');
    } catch { status.textContent = format('gui_composition_failed'); }
  };
  const onGenerateScene = perform(async () => {
    const snapshot = storyboard.value, value = JSON.parse(snapshot);
    const pending = value.scenes.find(item => item.source === null && typeof item.description === 'string' && item.description.trim());
    if (!pending) { status.textContent = format('gui_storyboard_prompt_unavailable'); return; }
    let request;
    try { request = getSceneRequest(pending.description); }
    catch { status.textContent = format('gui_storyboard_settings'); return; }
    const operation = { id: createOperationId(), cancelled: false };
    sceneOperation = operation;
    try {
      status.textContent = format('gui_generated_image_working');
      const result = await generateScene({ id: operation.id, request });
      if (result.cancelled || operation.cancelled) { status.textContent = format('gui_generated_image_cancelled'); return; }
      await loadRecords();
      const record = records.get('image:' + result.result?.id);
      if (!record || storyboard.value !== snapshot || operation.cancelled) {
        status.textContent = format('gui_storyboard_generated_unassigned'); return;
      }
      pending.source = { kind: 'image', id: record.id, sha256: record.sha256 }; pending.start = 0;
      storyboard.value = JSON.stringify(value, null, 2);
      status.textContent = format('gui_storyboard_generated');
    } finally { sceneOperation = null; }
  });
  const onStoryScene = () => {
    try {
      const selected = records.get(source.value);
      if (!['image', 'video'].includes(selected?.kind)) return;
      const value = JSON.parse(storyboard.value);
      const ref = { kind: selected.kind, id: selected.id, sha256: selected.sha256 };
      const pending = value.scenes.find(scene => scene.source === null);
      if (pending) { pending.source = ref; pending.start = selected.kind === 'image' ? 0 : Number(start.value); }
      else {
        if (value.scenes.length >= 6) throw new RangeError('Too many scenes.');
        value.scenes.push({ source: ref, start: Number(start.value), duration: Number(duration.value) });
      }
      storyboard.value = JSON.stringify(value, null, 2);
    } catch { status.textContent = format('gui_composition_failed'); }
  };
  const onPrepare = perform(async () => {
    const result = await api.prepare({ script: JSON.parse(storyboard.value), originSession: getOriginSession() });
    if (!result) { status.textContent = format('gui_generated_image_cancelled'); return; }
    await loadRecords();
    const { subtitles: cues, ...settings } = result;
    plan.value = JSON.stringify(settings, null, 2);
    subtitles.value = formatVideoSubtitles(cues);
    status.textContent = format('gui_composition_prepared');
  });
  const add = kind => () => {
    try {
      const selected = records.get(source.value); if (!selected) return;
      const { kind: sourceKind, id, sha256 } = selected, value = read();
      const ref = { kind: sourceKind, id, sha256 };
      if (kind === 'scene' && ['image', 'video'].includes(sourceKind)) value.scenes.push({ source: ref, start: Number(start.value), duration: Number(duration.value) });
      else if (kind === 'audio' && sourceKind === 'audio') value.audio.push({ source: ref, start: Number(start.value), gain: Number(gain.value) });
      else return;
      plan.value = JSON.stringify(value, null, 2);
    } catch { status.textContent = format('gui_composition_failed'); }
  };
  const onRun = perform(async () => {
    const value = read();
    value.subtitles = subtitles.value.trim() ? parseVideoSubtitles(subtitles.value) : [];
    const result = await api.run({ plan: value, originSession: getOriginSession() });
    status.textContent = format(result ? 'gui_composition_saved' : 'gui_generated_image_cancelled');
  });
  const onCancel = () => {
    if (sceneOperation) { sceneOperation.cancelled = true; void cancelScene(sceneOperation.id).catch(() => {}); }
    else void api.cancel();
  };
  const handlers = [[draft, 'click', onDraft], [storyPrompt, 'click', onStoryPrompt], [elements.generateScene, 'click', onGenerateScene], [storyScene, 'click', onStoryScene], [prepare, 'click', onPrepare], [load, 'click', onLoad], [source, 'change', update], [scene, 'click', add('scene')],
    [audio, 'click', add('audio')], [run, 'click', onRun], [cancel, 'click', onCancel]];
  for (const [element, event, handler] of handlers) element.addEventListener(event, handler);
  update();
  return () => {
    for (const [element, event, handler] of handlers) element.removeEventListener(event, handler);
    if (busy) onCancel();
  };
}
