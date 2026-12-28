// 各媒体の参照権限は既存の IPC で再確認する。
export function collectMediaGalleryEntries({ images = [], videos = [], audio = [] }) {
  const entries = [];
  for (const item of images) {
    if (!item?.id) continue;
    entries.push({ type: 'image', id: item.id, created: item.created ?? '', favorite: item.favorite === true,
      label: item.prompt || item.modelId || item.id, details: [item.sha256, item.modelId, item.modelSha256, item.negative, item.seed,
        item.width && item.height ? item.width + ' × ' + item.height : '', item.steps, item.cfg,
        item.lora && JSON.stringify(item.lora), item.control && JSON.stringify(item.control),
        item.workflow && JSON.stringify(item.workflow), item.edit && JSON.stringify(item.edit),
        item.upscale && JSON.stringify(item.upscale), item.backgroundRemoval && JSON.stringify(item.backgroundRemoval),
        item.originSession && item.originSession.project + ' / ' + item.originSession.session,
        item.parentId].filter(value => value != null && value !== '') });
  }
  for (const item of videos) {
    if (!item?.id) continue;
    entries.push({ type: 'video', id: item.id, created: item.created ?? '', favorite: item.favorite === true,
      label: item.generation?.settings?.prompt || item.name || item.id, details: [item.sha256, item.generation?.modelId,
        item.generation?.modelSha256, item.generation?.encoderSha256, item.generation?.settings?.negative,
        item.generation?.settings && JSON.stringify(item.generation.settings), item.parent?.id, item.edit && JSON.stringify(item.edit),
        item.originSession && item.originSession.project + ' / ' + item.originSession.session,
        ...(item.streams ?? []).map(stream => [stream.codec_type, stream.codec_name, stream.width, stream.height, stream.duration].filter(Boolean).join(' '))].filter(Boolean), ref: item });
  }
  for (const item of audio) {
    if (!item?.id || !item.metadata) continue;
    entries.push({ type: item.metadata.kind === 'music' ? 'music' : 'audio', id: item.id, created: item.created ?? '',
      favorite: item.favorite === true, label: item.metadata.label || item.id, ref: item,
      details: [item.sha256, item.metadata.source, item.metadata.modelId, item.metadata.version, item.metadata.prompt,
        item.metadata.originSession && item.metadata.originSession.project + ' / ' + item.metadata.originSession.session,
        JSON.stringify(item.metadata.settings), ...(item.metadata.parents ?? []).map(parent => parent.id)].filter(Boolean) });
  }
  return entries.sort((a, b) => String(b.created).localeCompare(String(a.created)) || a.id.localeCompare(b.id));
}

export function connectMediaGallery({ document, apis, open, format }) {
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
  const status = document.querySelector('#media-gallery-status');
  let entries = [], busy = false, revision = 0, thumbnailKey = '', thumbnailRevision = 0;
  const selected = () => entries.find(entry => entry.type + ':' + entry.id === list.value);
  function updateThumbnail(entry) {
    if (!thumbnail) return;
    const key = entry ? entry.type + ':' + entry.id : '';
    if (key === thumbnailKey) return;
    thumbnailKey = key; const current = ++thumbnailRevision;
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
    for (const control of [load, search, type, favorites, list]) control.disabled = busy;
    launch.disabled = favorite.disabled = busy || !selected();
    favorite.setAttribute('aria-pressed', String(selected()?.favorite === true));
    const entry = selected();
    updateThumbnail(entry);
    details.textContent = entry ? [format('gui_media_gallery_' + entry.type), entry.created, entry.label, ...entry.details].join(' / ') : '';
  }
  function render(preferred = list.value) {
    const query = search.value.trim().toLocaleLowerCase();
    const visible = entries.filter(entry => (!favorites.checked || entry.favorite) && (!type.value || type.value === entry.type)
      && [entry.label, entry.created, entry.id, ...entry.details].some(value => String(value).toLocaleLowerCase().includes(query)));
    list.replaceChildren(...visible.map(entry => {
      const option = document.createElement('option'); option.value = entry.type + ':' + entry.id;
      option.textContent = (entry.favorite ? '★ ' : '') + format('gui_media_gallery_' + entry.type) + ' / ' + entry.label;
      return option;
    }));
    list.value = visible.some(entry => entry.type + ':' + entry.id === preferred) ? preferred : visible[0] ? visible[0].type + ':' + visible[0].id : '';
    update();
  }
  function invalidate() { revision++; entries = []; render(); }
  async function reload(preferred) {
    if (busy) return;
    busy = true; const current = ++revision; update(); status.textContent = format('gui_audio_gallery_working');
    try {
      const results = await Promise.allSettled([apis.images.list(), apis.videos.list(), apis.audio.list()]);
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
  const filter = () => render();
  const change = () => update();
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
  search.addEventListener('input', filter); type.addEventListener('change', filter); favorites.addEventListener('change', filter);
  list.addEventListener('change', change); update();
  return { invalidate, dispose() {
    load.removeEventListener('click', refresh); launch.removeEventListener('click', onOpen); favorite.removeEventListener('click', toggle);
    search.removeEventListener('input', filter); type.removeEventListener('change', filter); favorites.removeEventListener('change', filter);
    list.removeEventListener('change', change); invalidate();
  } };
}
