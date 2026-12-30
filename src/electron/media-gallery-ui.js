import { loadMediaPages } from './media-page-loading.js';
import { connectMediaExport } from './media-export-ui.js';

const galleryFields = pairs => pairs.filter(([, value]) => value != null && value !== '')
  .map(([key, value]) => ({ key, value: key === 'session' && value?.project && value?.session
    ? value.project + ' / ' + value.session : typeof value === 'object' ? JSON.stringify(value) : String(value) }));
const withFields = (entry, pairs) => {
  const fields = galleryFields(pairs);
  return { ...entry, fields, details: fields.map(field => field.value) };
};

// 各メディアの参照権限は既存の IPC で再確認する。
export function collectMediaGalleryEntries({ images = [], videos = [], audio = [] }) {
  const entries = [];
  for (const item of images) {
    if (!item?.id) continue;
    entries.push(withFields({ type: 'image', id: item.id, originSession: item.originSession, created: item.created ?? '', favorite: item.favorite === true,
      label: item.prompt || item.modelId || item.id }, [
      ['prompt', item.prompt], ['negative', item.negative], ['model', item.modelId], ['version', item.modelVersion],
      ['fingerprint', item.modelSha256], ['seed', item.seed],
      ['size', item.width && item.height ? item.width + ' × ' + item.height : ''], ['steps', item.steps], ['cfg', item.cfg],
      ['lora', item.loras ?? item.lora], ['control', item.control], ['workflow', item.workflow], ['edit', item.edit],
      ['upscale', item.upscale], ['background', item.backgroundRemoval], ['session', item.originSession],
      ['parent', item.parentId], ['artifact', item.sha256] ]));
  }
  for (const item of videos) {
    if (!item?.id) continue;
    entries.push(withFields({ type: 'video', id: item.id, originSession: item.originSession, created: item.created ?? '', favorite: item.favorite === true,
      label: item.generation?.settings?.prompt || item.name || item.id, ref: item }, [
      ['model', item.generation?.modelId], ['version', item.generation?.modelVersion],
      ['fingerprint', item.generation?.modelSha256], ['encoder', item.generation?.encoderSha256],
      ['prompt', item.generation?.settings?.prompt], ['negative', item.generation?.settings?.negative],
      ['seed', item.generation?.settings?.seed], ['settings', item.generation?.lipSync
        ? { ...item.generation.settings, lipSync: true } : item.generation?.settings],
      ['transform', item.generation?.transform], ['edit', item.edit],
      ['session', item.originSession], ['parent', item.parent?.id], ['streams', item.streams?.map(stream =>
        [stream.codec_type, stream.codec_name, stream.width, stream.height, stream.duration].filter(Boolean).join(' ')).join(', ')],
      ['artifact', item.sha256] ]));
  }
  for (const item of audio) {
    if (!item?.id || !item.metadata) continue;
    entries.push(withFields({ type: item.metadata.kind === 'music' ? 'music' : 'audio', id: item.id, originSession: item.metadata.originSession, created: item.created ?? '',
      favorite: item.favorite === true, label: item.metadata.label || item.id, ref: item }, [
      ['source', item.metadata.source], ['model', item.metadata.modelId], ['version', item.metadata.version], ['prompt', item.metadata.prompt],
      ['settings', item.metadata.settings], ['session', item.metadata.originSession],
      ['parent', item.metadata.parents?.map(parent => parent.id).join(', ')], ['artifact', item.sha256] ]));
  }
  return entries.sort((a, b) => String(b.created).localeCompare(String(a.created)) || a.id.localeCompare(b.id));
}

export function connectMediaGallery({ document, apis, open, format, exportApi }) {
  const load = document.querySelector('#media-gallery-load');
  const launch = document.querySelector('#media-gallery-open');
  const favorite = document.querySelector('#media-gallery-favorite');
  const search = document.querySelector('#media-gallery-search');
  const type = document.querySelector('#media-gallery-type');
  const favorites = document.querySelector('#media-gallery-favorites');
  const list = document.querySelector('#media-gallery-list');
  const details = document.querySelector('#media-gallery-details');
  const thumbnail = document.querySelector('#media-gallery-thumbnail');
  const waveform = document.querySelector('#media-gallery-waveform');
  const playAudio = document.querySelector('#media-gallery-play-audio'), exportAudio = document.querySelector('#media-gallery-export-audio');
  const audioPreview = document.querySelector('#media-gallery-audio-preview');
  const status = document.querySelector('#media-gallery-status');
  const clearSession = document.querySelector('#media-gallery-clear-session'), sessionStatus = document.querySelector('#media-gallery-session');
  let entries = [], busy = false, revision = 0, thumbnailKey = '', thumbnailRevision = 0, sessionFilter = null;
  let loading = null, loadingRevision = 0;
  function clearAudioPreview() {
    if (!audioPreview) return;
    audioPreview.pause(); audioPreview.removeAttribute('src'); audioPreview.load(); audioPreview.hidden = true;
  }
  const selected = () => entries.find(entry => entry.type + ':' + entry.id === list.value);
  const mediaExport = connectMediaExport({ document, api: exportApi, selected, status, format, isBusy: () => busy });
  function updateThumbnail(entry) {
    const key = entry ? entry.type + ':' + entry.id : '';
    if (key === thumbnailKey) return;
    thumbnailKey = key; const current = ++thumbnailRevision;
    clearAudioPreview();
    if (!thumbnail) return;
    thumbnail.hidden = true; thumbnail.removeAttribute('src');
    if (waveform) waveform.hidden = true;
    if (!key) return;
    if (['audio', 'music'].includes(entry.type)) {
      const request = apis.audio.thumbnail?.(entry.ref);
      if (request && waveform) void Promise.resolve(request).then(peaks => {
        if (current !== thumbnailRevision || !Array.isArray(peaks) || peaks.length < 8 || peaks.length > 256
            || !peaks.every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return;
        const context = waveform.getContext('2d');
        if (!context) return;
        const { width, height } = waveform;
        context.clearRect(0, 0, width, height);
        context.fillStyle = getComputedStyle(waveform).color;
        peaks.forEach((peak, index) => {
          const x = index * width / peaks.length, h = Math.max(1, peak * height);
          context.fillRect(x, (height - h) / 2, Math.max(1, width / peaks.length - 1), h);
        });
        waveform.hidden = false;
      }).catch(() => {});
      return;
    }
    const request = entry.type === 'image' ? apis.images.thumbnail?.(entry.id) : apis.videos.thumbnail?.(entry.ref);
    if (request) void Promise.resolve(request).then(data => {
      if (current !== thumbnailRevision || typeof data !== 'string' || !data.startsWith('data:image/png;base64,')) return;
      thumbnail.src = data; thumbnail.hidden = false;
    }).catch(() => {});
  }
  function update() {
    mediaExport.update();
    for (const control of [load, search, type, favorites, list]) control.disabled = busy;
    launch.disabled = favorite.disabled = busy || !selected();
    favorite.setAttribute('aria-pressed', String(selected()?.favorite === true));
    const entry = selected();
    const canPlay = Boolean(entry && ['audio', 'music'].includes(entry.type));
    if (playAudio) playAudio.disabled = busy || !canPlay || typeof apis.audio.preview !== 'function';
    if (exportAudio) exportAudio.disabled = busy || !canPlay || typeof apis.audio.export !== 'function';
    updateThumbnail(entry);
    details.textContent = entry ? [format('gui_media_gallery_' + entry.type), entry.created, entry.label,
      ...entry.fields.map(({ key, value }) => format('gui_media_gallery_detail_' + key) + ' ' + value)].filter(Boolean).join(' / ') : '';
  }
  function render(preferred = list.value) {
    const query = search.value.trim().toLocaleLowerCase();
    const visible = entries.filter(entry => (!sessionFilter || (entry.originSession?.project === sessionFilter.project
      && entry.originSession?.session === sessionFilter.session)) && (!favorites.checked || entry.favorite) && (!type.value || type.value === entry.type)
      && [entry.label, entry.created, entry.id, ...entry.details].some(value => String(value).toLocaleLowerCase().includes(query)));
    list.replaceChildren(...visible.map(entry => {
      const option = document.createElement('option'); option.value = entry.type + ':' + entry.id;
      option.textContent = (entry.favorite ? '★ ' : '') + format('gui_media_gallery_' + entry.type) + ' / ' + entry.label;
      return option;
    }));
    list.value = visible.some(entry => entry.type + ':' + entry.id === preferred) ? preferred : visible[0] ? visible[0].type + ':' + visible[0].id : '';
    update();
    if (sessionStatus) sessionStatus.textContent = sessionFilter ? sessionFilter.project + ' / ' + sessionFilter.session : '';
    if (clearSession) clearSession.hidden = !sessionFilter;
  }
  function invalidate() { revision++; entries = []; render(); }
  function reload(preferred) {
    if (busy) return loading ?? Promise.resolve();
    const operation = reloadEntries(preferred);
    loadingRevision = revision;
    const tracked = operation.finally(() => { if (loading === tracked) loading = null; });
    loading = tracked;
    return tracked;
  }
  async function reloadEntries(preferred) {
    busy = true; const current = ++revision; update(); status.textContent = format('gui_audio_gallery_working');
    try {
      const results = await Promise.allSettled([loadMediaPages(apis.images.list), loadMediaPages(apis.videos.list), loadMediaPages(apis.audio.list)]);
      if (current !== revision) return;
      const values = results.map(result => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : []);
      entries = collectMediaGalleryEntries({ images: values[0], videos: values[1], audio: values[2] });
      render(preferred);
      status.textContent = format(results.some(result => result.status === 'rejected') ? 'gui_media_gallery_partial' : 'gui_audio_gallery_loaded');
    } catch {
      if (current === revision) { entries = []; render(); status.textContent = format('gui_media_gallery_partial'); }
    } finally { busy = false; update(); }
  }
  const refresh = () => { void reload(); };
  const resetSession = () => { sessionFilter = null; render(); };
  const filter = () => render();
  const change = () => update();
  const previewSelectedAudio = async () => {
    const entry = selected();
    if (busy || !audioPreview || !entry || !['audio', 'music'].includes(entry.type)) return;
    const current = thumbnailRevision;
    busy = true; clearAudioPreview(); update();
    try {
      const data = await apis.audio.preview(entry.ref);
      if (current !== thumbnailRevision || selected()?.id !== entry.id) return;
      if (typeof data !== 'string' || !data.startsWith('data:audio/wav;base64,')) throw new Error('Invalid audio preview.');
      audioPreview.src = data; audioPreview.hidden = false;
      status.textContent = format('gui_audio_gallery_preview');
    } catch { if (current === thumbnailRevision) status.textContent = format('gui_audio_gallery_failed'); }
    finally { busy = false; update(); }
  };
  const saveSelectedAudio = async () => {
    const entry = selected();
    if (busy || !entry || !['audio', 'music'].includes(entry.type)) return;
    busy = true; update();
    try {
      const name = await apis.audio.export(entry.ref);
      status.textContent = name ? format('gui_audio_gallery_saved') + ' / ' + name : format('gui_speech_cancelled');
    } catch { status.textContent = format('gui_audio_gallery_failed'); }
    finally { busy = false; update(); }
  };
  const onOpen = async () => {
    const entry = selected(); if (!entry || busy) return;
    try { await open(entry); } catch { status.textContent = format('gui_audio_gallery_failed'); }
  };
  const toggle = async () => {
    const entry = selected(); if (!entry || busy) return;
    busy = true; update();
    try {
      if (entry.type === 'image') await apis.images.favorite(entry.id, !entry.favorite);
      else if (entry.type === 'video') await apis.videos.favorite({ source: entry.ref, favorite: !entry.favorite });
      else await apis.audio.favorite(entry.ref, !entry.favorite);
      entry.favorite = !entry.favorite; render(entry.type + ':' + entry.id);
    } catch { status.textContent = format('gui_audio_gallery_failed'); }
    finally { busy = false; update(); }
  };
  load.addEventListener('click', refresh); launch.addEventListener('click', onOpen); favorite.addEventListener('click', toggle);
  playAudio?.addEventListener('click', previewSelectedAudio); exportAudio?.addEventListener('click', saveSelectedAudio);
  clearSession?.addEventListener('click', resetSession);
  search.addEventListener('input', filter); type.addEventListener('change', filter); favorites.addEventListener('change', filter);
  list.addEventListener('change', change); update();
  return { invalidate, async showSession(context) {
    if ((busy && !loading) || typeof context?.project !== 'string' || typeof context?.session !== 'string'
        || !context.project || !context.session) throw new Error('Session media is unavailable.');
    sessionFilter = { project: context.project, session: context.session };
    search.value = ''; type.value = ''; favorites.checked = false;
    const requestedRevision = revision, staleLoading = Boolean(loading && loadingRevision !== revision);
    await reload();
    // 取消済みの取得を待っていた場合だけ、明示された新しい要求を読み直す。
    if (staleLoading && revision === requestedRevision) await reload();
  }, dispose() {
    mediaExport.dispose();
    load.removeEventListener('click', refresh); launch.removeEventListener('click', onOpen); favorite.removeEventListener('click', toggle);
    playAudio?.removeEventListener('click', previewSelectedAudio); exportAudio?.removeEventListener('click', saveSelectedAudio); clearAudioPreview();
    search.removeEventListener('input', filter); type.removeEventListener('change', filter); favorites.removeEventListener('change', filter);
    list.removeEventListener('change', change); invalidate();
    clearSession?.removeEventListener('click', resetSession);
  } };
}
