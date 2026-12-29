import { formatVideoSubtitles, generateVideoSubtitles, parseVideoRanges, parseVideoSubtitles, validateVideoEdit } from '../domain/video-edit.js';
import { loadMediaPages } from './media-page-loading.js';

export function connectVideoEditing({ document, api, format, onRevoke, getOriginSession = () => null }) {
  const get = name => document.querySelector('#video-edit-' + name);
  const form = document.querySelector('#video-edit-form');
  const select = document.querySelector('#video-edit-select');
  const refresh = document.querySelector('#video-edit-refresh');
  const source = document.querySelector('#video-edit-source');
  const submit = document.querySelector('#video-edit-submit');
  const cancel = document.querySelector('#video-edit-cancel');
  const reveal = document.querySelector('#video-edit-reveal');
  const crop = document.querySelector('#video-edit-crop');
  const fields = get('crop-fields'), status = get('status');
  const quality = document.querySelector('#video-edit-quality'), description = get('description');
  const search = get('search'), favorites = get('favorites');
  const favorite = document.querySelector('#video-edit-favorite');
  const revoke = document.querySelector('#video-edit-revoke');
  const reuse = document.querySelector('#video-edit-reuse');
  const subtitles = get('subtitles');
  const subtitleScript = get('subtitle-script');
  const subtitleGenerate = document.querySelector('#video-edit-subtitle-generate');
  const useRanges = get('use-ranges'), ranges = get('ranges');
  const useScale = get('use-scale'), scaleWidth = get('scale-width'), scaleHeight = get('scale-height');
  const useFps = get('use-fps'), fps = get('fps');
  const records = new Map();
  let busy = false;
  const update = () => {
    select.disabled = busy; refresh.disabled = busy; source.disabled = busy; submit.disabled = busy || !records.has(source.value);
    reveal.disabled = busy || !records.has(source.value); cancel.disabled = !busy;
    if (quality) quality.disabled = busy || !records.has(source.value) || !description?.value?.trim() || typeof api.quality !== 'function';
    if (description) description.disabled = busy;
    if (search) search.disabled = busy;
    if (favorites) favorites.disabled = busy;
    if (favorite) {
      favorite.disabled = busy || !records.has(source.value) || typeof api.favorite !== 'function';
      favorite.setAttribute('aria-pressed', String(records.get(source.value)?.favorite === true));
    }
    if (revoke) revoke.disabled = busy || !records.has(source.value) || typeof api.revoke !== 'function';
    const current = records.get(source.value);
    if (reuse) reuse.disabled = busy || !current?.edit || !records.has(current.parent?.id);
    crop.disabled = busy; fields.hidden = !crop.checked;
    if (subtitles) subtitles.disabled = busy;
    if (subtitleScript) subtitleScript.disabled = busy;
    if (subtitleGenerate) subtitleGenerate.disabled = busy || !records.has(source.value) || !subtitleScript?.value.trim();
    if (useRanges) useRanges.disabled = busy;
    if (ranges) { ranges.disabled = busy || !useRanges?.checked; get('range-fields').hidden = !useRanges?.checked; }
    if (useScale) { useScale.disabled = busy; scaleWidth.disabled = scaleHeight.disabled = busy || !useScale.checked; }
    if (useFps) { useFps.disabled = busy; fps.disabled = busy || !useFps.checked; }
    for (const name of ['start', 'end', 'speed', 'x', 'y', 'width', 'height']) {
      get(name).disabled = busy || (['start', 'end'].includes(name) && useRanges?.checked)
        || (['x', 'y', 'width', 'height'].includes(name) && !crop.checked);
    }
  };
  function render(preferred = source.value) {
    const query = (search?.value ?? '').trim().toLocaleLowerCase();
    const visible = [...records.values()].filter(record => (!favorites?.checked || record.favorite)
      && [record.name, record.id, record.created, record.parent?.id].some(value => String(value ?? '').toLocaleLowerCase().includes(query)));
    source.replaceChildren(...visible.map(record => {
      const option = document.createElement('option'); option.value = record.id;
      option.textContent = (record.favorite ? '★ ' : '') + record.name; return option;
    }));
    source.value = visible.some(record => record.id === preferred) ? preferred : visible[0]?.id ?? '';
    update();
  }
  function remember(record) {
    if (!record) { status.textContent = format('gui_video_edit_cancelled'); return; }
    if (search) search.value = '';
    if (favorites) favorites.checked = false;
    records.set(record.id, record);
    render(record.id);
    status.textContent = format('gui_video_edit_saved');
  }
  async function perform(action) {
    if (busy) return;
    busy = true; update(); status.textContent = format('gui_video_edit_working');
    try { await action(); } catch { status.textContent = format('gui_video_edit_failed'); }
    finally { busy = false; update(); }
  }
  const choose = () => perform(async () => remember(await api.select(getOriginSession())));
  const reload = () => perform(async () => {
    const results = await loadMediaPages(api.list);
    if (!results) { status.textContent = format('gui_video_edit_cancelled'); return; }
    records.clear();
    for (const record of results) records.set(record.id, record);
    render(results[0]?.id);
    status.dataset.result = 'listed';
    status.textContent = format('gui_video_edit_listed');
  });
  const readTiming = () => {
    const number = name => Number(get(name).value);
    const edit = { speed: number('speed') };
    if (!useRanges?.checked) {
      edit.start = number('start');
      if (get('end').value !== '') edit.end = number('end');
    }
    if (crop.checked) edit.crop = Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, number(key)]));
    if (useScale?.checked) edit.scale = { width: Number(scaleWidth.value), height: Number(scaleHeight.value) };
    if (useFps?.checked) edit.fps = Number(fps.value);
    if (useRanges?.checked) edit.ranges = parseVideoRanges(ranges.value);
    return edit;
  };
  const generateSubtitles = () => {
    const selected = records.get(source.value);
    if (busy || !selected || !subtitles || !subtitleScript) return;
    try {
      const stream = selected.streams?.find(item => item.codec_type === 'video');
      const duration = validateVideoEdit(readTiming(), stream && { ...stream, duration: Number(stream.duration) }).duration;
      subtitles.value = formatVideoSubtitles(generateVideoSubtitles(subtitleScript.value, duration));
      subtitles.dispatchEvent(new Event('input', { bubbles: true }));
    } catch { status.textContent = format('gui_video_edit_subtitles_invalid'); }
  };
  const run = event => {
    event.preventDefault();
    const selected = records.get(source.value);
    if (!selected) return;
    let edit;
    try { edit = readTiming(); }
    catch { status.textContent = format('gui_video_edit_ranges_invalid'); return; }
    return perform(async () => {
      if (subtitles?.value.trim()) {
        try { edit.subtitles = parseVideoSubtitles(subtitles.value); }
        catch { status.textContent = format('gui_video_edit_subtitles_invalid'); return; }
      }
      remember(await api.run({ source: selected, edit, originSession: getOriginSession() }));
    });
  };
  const show = () => perform(async () => {
    await api.reveal(records.get(source.value)); status.textContent = format('gui_video_edit_saved');
  });
  const assess = () => perform(async () => {
    const result = await api.quality({ source: records.get(source.value), description: description.value });
    if (!result) { status.textContent = format('gui_video_edit_cancelled'); return; }
    status.textContent = [format('gui_image_quality_' + result.status), result.evidence,
      ...(result.frames ?? []).map(frame => String(Math.round(frame.seconds * 100) / 100) + ' s / ' + frame.evidence)].join(' / ');
  });
  const filter = () => render();
  const toggleFavorite = () => perform(async () => {
    const record = records.get(source.value);
    if (!record) return;
    const value = await api.favorite({ source: record, favorite: !record.favorite });
    if (value === null) return;
    record.favorite = value; render(record.id); status.textContent = format('gui_video_edit_saved');
  });
  const revokeVideo = () => perform(async () => {
    const record = records.get(source.value); if (!record || !await api.revoke(record)) return;
    onRevoke?.();
    records.delete(record.id);
    for (const item of records.values()) if (item.parent?.id === record.id) delete item.parent;
    render(); status.textContent = format('gui_audio_gallery_loaded');
  });
  const reuseEdit = () => {
    const record = records.get(source.value);
    if (!record?.edit || !records.has(record.parent?.id)) return;
    if (search) search.value = '';
    if (favorites) favorites.checked = false;
    const edit = record.edit;
    if (useRanges) useRanges.checked = Boolean(edit.ranges);
    if (ranges) ranges.value = (edit.ranges ?? []).map(range => `${range.start}-${range.end}`).join('\n');
    if (useScale) { useScale.checked = Boolean(edit.scale); if (edit.scale) { scaleWidth.value = String(edit.scale.width); scaleHeight.value = String(edit.scale.height); } }
    if (useFps) { useFps.checked = Boolean(edit.fps); if (edit.fps) fps.value = String(edit.fps); }
    get('start').value = String(edit.start ?? 0); get('end').value = edit.end == null ? '' : String(edit.end);
    get('speed').value = String(edit.speed ?? 1); crop.checked = Boolean(edit.crop);
    if (subtitles) subtitles.value = edit.subtitles ? formatVideoSubtitles(edit.subtitles) : '';
    if (edit.crop) for (const key of ['x', 'y', 'width', 'height']) get(key).value = String(edit.crop[key]);
    render(record.parent.id);
  };
  const stop = () => { void api.cancel(); };
  select.addEventListener('click', choose); refresh.addEventListener('click', reload); form.addEventListener('submit', run);
  reveal.addEventListener('click', show); cancel.addEventListener('click', stop);
  if (quality) quality.addEventListener('click', assess);
  description?.addEventListener('input', update);
  search?.addEventListener('input', filter); favorites?.addEventListener('change', filter);
  if (favorite) favorite.addEventListener('click', toggleFavorite);
  if (revoke) revoke.addEventListener('click', revokeVideo);
  if (reuse) reuse.addEventListener('click', reuseEdit);
  subtitleScript?.addEventListener('input', update);
  if (subtitleGenerate) subtitleGenerate.addEventListener('click', generateSubtitles);
  source.addEventListener('change', update); crop.addEventListener('change', update);
  useRanges?.addEventListener('change', update);
  useScale?.addEventListener('change', update); useFps?.addEventListener('change', update); update();
  return { async focusRecord(id) {
    if (busy) throw new Error('Video gallery is busy.');
    if (search) search.value = '';
    if (favorites) favorites.checked = false;
    await reload();
    if (!records.has(id)) throw new Error('Video is unavailable.');
    source.value = id; update(); source.focus(); source.scrollIntoView({ block: 'nearest' });
  }, dispose() {
    select.removeEventListener('click', choose); refresh.removeEventListener('click', reload); form.removeEventListener('submit', run);
    reveal.removeEventListener('click', show); cancel.removeEventListener('click', stop);
    quality?.removeEventListener('click', assess); description?.removeEventListener('input', update);
    search?.removeEventListener('input', filter); favorites?.removeEventListener('change', filter);
    favorite?.removeEventListener('click', toggleFavorite);
    revoke?.removeEventListener('click', revokeVideo);
    reuse?.removeEventListener('click', reuseEdit);
    subtitleScript?.removeEventListener('input', update); subtitleGenerate?.removeEventListener('click', generateSubtitles);
    source.removeEventListener('change', update); crop.removeEventListener('change', update);
    useRanges?.removeEventListener('change', update);
    useScale?.removeEventListener('change', update); useFps?.removeEventListener('change', update);
    if (busy) stop();
  } };
}
