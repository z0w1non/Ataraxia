import { readAudioGalleryRecipe } from '../domain/audio-gallery-recipe.js';
import { loadMediaPages } from './media-page-loading.js';

export function connectAudioGallery({ document, api, format, addToMix, forgetFromMix, onRevoke, reuseRecipe }) {
  const get = name => document.querySelector('#audio-gallery-' + name);
  const list = document.querySelector('#audio-gallery-list');
  const kind = document.querySelector('#audio-gallery-kind');
  const search = document.querySelector('#audio-gallery-search');
  const favorites = document.querySelector('#audio-gallery-favorites');
  const preview = get('preview'), details = get('details'), status = get('status');
  const load = document.querySelector('#audio-gallery-load');
  const importButton = document.querySelector('#audio-gallery-import');
  const play = document.querySelector('#audio-gallery-play');
  const exportButton = document.querySelector('#audio-gallery-export');
  const revoke = document.querySelector('#audio-gallery-revoke');
  const favorite = document.querySelector('#audio-gallery-favorite');
  const mix = document.querySelector('#audio-gallery-mix');
  const reuse = document.querySelector('#audio-gallery-reuse');
  let records = [], busy = false;
  const selected = () => records.find(record => record.id === list.value);
  function clearPreview() { preview.pause(); preview.removeAttribute('src'); preview.load(); }
  function update() {
    for (const control of [load, importButton, kind, search, favorites, list]) control.disabled = busy;
    for (const control of [play, favorite, exportButton, revoke]) control.disabled = busy || !selected();
    mix.disabled = busy || !selected() || typeof addToMix !== 'function';
    if (reuse) reuse.disabled = busy || !selected() || !readAudioGalleryRecipe(selected().metadata) || typeof reuseRecipe !== 'function';
    favorite.setAttribute('aria-pressed', String(selected()?.favorite === true));
    const record = selected();
    details.textContent = record ? [record.created, record.metadata.label, record.metadata.source,
      record.metadata.modelId, record.metadata.version, record.metadata.prompt,
      JSON.stringify(record.metadata.settings), ...record.metadata.parents.map(parent => parent.id)].filter(Boolean).join(' / ') : '';
  }
  function render(preferred = list.value) {
    clearPreview();
    const query = search.value.trim().toLocaleLowerCase();
    const visible = records.filter(record => (!favorites.checked || record.favorite)
      && [record.created, record.id, record.metadata.label, record.metadata.kind, record.metadata.source,
        record.metadata.modelId, record.metadata.prompt].some(value => String(value ?? '').toLocaleLowerCase().includes(query)));
    list.replaceChildren(...visible.map(record => {
      const option = document.createElement('option'); option.value = record.id;
      option.textContent = (record.favorite ? '★ ' : '') + record.metadata.label + ' / ' + record.created; return option;
    }));
    list.value = visible.some(record => record.id === preferred) ? preferred : visible[0]?.id ?? '';
    update();
  }
  async function run(operation) {
    if (busy) return;
    busy = true; update(); status.textContent = format('gui_audio_gallery_working');
    try { await operation(); } catch { status.textContent = format('gui_audio_gallery_failed'); }
    finally { busy = false; update(); }
  }
  const reload = () => run(async () => {
    records = await loadMediaPages(api.list); render(); status.textContent = format('gui_audio_gallery_loaded');
  });
  const importAudio = () => run(async () => {
    const record = await api['import'](kind.value);
    if (!record) { status.textContent = format('gui_speech_cancelled'); return; }
    records = [record, ...records.filter(item => item.id !== record.id)];
    search.value = ''; favorites.checked = false; render(record.id); status.textContent = format('gui_audio_gallery_saved');
  });
  const toggle = () => run(async () => {
    const record = selected(); if (!record) return;
    const value = await api.favorite(record, !record.favorite);
    if (value === null) return;
    record.favorite = value; render(record.id); status.textContent = format('gui_audio_gallery_saved');
  });
  const playAudio = () => run(async () => {
    const record = selected(); if (!record) return;
    clearPreview(); const data = await api.preview(record);
    if (!data) return;
    preview.src = data; status.textContent = format('gui_audio_gallery_preview');
  });
  const exportAudio = () => run(async () => {
    const record = selected(); if (!record) return;
    const name = await api.export(record);
    status.textContent = name ? format('gui_audio_gallery_saved') + ' / ' + name : format('gui_speech_cancelled');
  });
  const revokeAudio = () => run(async () => {
    const record = selected(); if (!record) return;
    if (await api.revoke(record)) {
      records = records.filter(item => item.id !== record.id).map(item => ({ ...item, metadata: { ...item.metadata,
        parents: item.metadata.parents.filter(parent => parent.id !== record.id) } })); render();
      onRevoke?.();
      if (forgetFromMix) await forgetFromMix(record);
    }
    status.textContent = format('gui_audio_gallery_loaded');
  });
  const useInMix = () => run(async () => {
    const record = selected(); if (!record) return;
    await addToMix(record); status.textContent = format('gui_audio_gallery_mix_added');
  });
  const reuseSettings = () => run(async () => {
    const recipe = readAudioGalleryRecipe(selected()?.metadata);
    if (!recipe) return;
    await reuseRecipe(recipe);
    status.textContent = format('gui_audio_gallery_reuse');
  });
  const filter = () => render();
  const change = () => { clearPreview(); update(); };
  const changeKind = () => { status.textContent = format('gui_audio_gallery_kind') + ' / ' + kind.value; };
  load.addEventListener('click', reload); importButton.addEventListener('click', importAudio);
  if (favorite) favorite.addEventListener('click', toggle);
  if (mix) mix.addEventListener('click', useInMix);
  if (reuse) reuse.addEventListener('click', reuseSettings);
  play.addEventListener('click', playAudio); exportButton.addEventListener('click', exportAudio); revoke.addEventListener('click', revokeAudio);
  search.addEventListener('input', filter); favorites.addEventListener('change', filter); list.addEventListener('change', change);
  kind.addEventListener('change', changeKind);
  update();
  return { async focusRecord(id) {
    if (busy) throw new Error('Audio gallery is busy.');
    search.value = ''; favorites.checked = false; await reload();
    if (!records.some(record => record.id === id)) throw new Error('Audio is unavailable.');
    render(id); list.focus(); list.scrollIntoView({ block: 'nearest' });
  }, dispose() {
    load.removeEventListener('click', reload); importButton.removeEventListener('click', importAudio);
    favorite?.removeEventListener('click', toggle); play.removeEventListener('click', playAudio);
    mix?.removeEventListener('click', useInMix);
    reuse?.removeEventListener('click', reuseSettings);
    exportButton.removeEventListener('click', exportAudio); revoke.removeEventListener('click', revokeAudio);
    search.removeEventListener('input', filter); favorites.removeEventListener('change', filter); list.removeEventListener('change', change);
    kind.removeEventListener('change', changeKind);
    clearPreview(); if (busy) void api.cancel();
  } };
}
