export function connectAudioMixing({ document, api, format, getOriginSession = () => null }) {
  const form = document.querySelector('#audio-mix-form');
  const rows = document.querySelector('#audio-mix-rows');
  const select = document.querySelector('#audio-mix-select');
  const cancel = document.querySelector('#audio-mix-cancel');
  const submit = document.querySelector('#audio-mix-submit');
  const status = document.querySelector('#audio-mix-status');
  const normalize = document.querySelector('#audio-mix-normalize');
  const gallery = document.querySelector('#audio-mix-gallery');
  const reference = document.querySelector('#audio-mix-reference');
  const interference = document.querySelector('#audio-mix-interference');
  let tracks = [], busy = false;
  function update() {
    select.disabled = busy; submit.disabled = busy || !tracks.length; cancel.disabled = !busy;
    normalize.disabled = busy;
    if (reference) reference.disabled = busy || tracks.length < 2;
    if (interference) interference.disabled = busy || !reference?.value || tracks.length < 3;
    for (const row of rows.children) for (const input of row.querySelectorAll('input, button')) input.disabled = busy;
    for (const row of rows.children) for (const button of row.querySelectorAll('[data-reference-target]')) {
      button.disabled = busy || !reference?.value || reference.value === button.dataset.referenceTarget
        || interference?.value === button.dataset.referenceTarget || Boolean(interference?.value && interference.value === reference.value);
    }
  }
  function render() {
    for (const selector of [reference, interference].filter(Boolean)) {
      const previous = selector.value;
      const none = document.createElement('option'); none.value = ''; none.textContent = format('gui_audio_reference_none');
      selector.replaceChildren(none, ...tracks.map(track => {
        const option = document.createElement('option'); option.value = track.id; option.textContent = track.name; return option;
      }));
      selector.value = tracks.some(track => track.id === previous) ? previous : '';
    }
    rows.replaceChildren(...tracks.map((track, index) => {
      const group = document.createElement('fieldset'); group.className = 'settings-group ui-group';
      const legend = document.createElement('legend'); legend.textContent = track.name; group.append(legend);
      for (const [key, initial, min, max, step] of [['offsetMs', '0', '0', '600000', '1'], ['gain', '1', '0', '2', '0.1'],
        ['loopMs', '', '1', '600000', '1']]) {
        const label = document.createElement('label'); label.className = 'ui-label';
        const title = document.createElement('span'); title.textContent = format('gui_audio_mix_' + key);
        const input = document.createElement('input'); input.type = 'number'; input.className = 'ui-input';
        input.id = `audio-mix-track-${index + 1}-${key}`; label.htmlFor = input.id;
        Object.assign(input, { min, max, step, value: track.mixSettings?.[key] ?? initial }); input.dataset.mixField = key;
        label.append(title, input); group.append(label);
      }
      for (const stem of ['center', 'side', 'harmonic', 'percussive']) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'ui-button';
        button.setAttribute('data-icon', 'audio-transcribe');
        button.textContent = format('gui_audio_stem_' + stem); button.dataset.stem = stem;
        button.addEventListener('click', () => { void separate(track.id, stem); }); group.append(button);
      }
      if (reference) for (const stem of ['reference', 'residual']) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'ui-button';
        button.setAttribute('data-icon', 'action-apply');
        button.textContent = format('gui_audio_stem_' + stem); button.dataset.referenceTarget = track.id;
        button.addEventListener('click', () => { void separate(track.id, stem, reference.value); }); group.append(button);
      }
      return group;
    }));
    update();
  }
  function snapshot() {
    tracks = tracks.map((item, index) => ({ ...item, mixSettings: Object.fromEntries(
      ['offsetMs', 'gain', 'loopMs'].map(key => [key, rows.children[index].querySelector(`[data-mix-field="${key}"]`).value])) }));
  }
  const choose = async () => {
    if (busy) return;
    busy = true; update();
    try { const result = await api.select(); if (result) { tracks = result; render(); } }
    catch { status.textContent = format('gui_audio_mix_failed'); }
    finally { busy = false; update(); }
  };
  async function separate(id, stem, referenceId) {
    if (busy) return;
    busy = true; update(); status.textContent = format('gui_audio_stem_running');
    try {
      const result = await api.separate({ id, stem, ...(referenceId ? { referenceId,
        ...(interference?.value ? { interferenceId: interference.value } : {}) } : {}) });
      status.textContent = result.cancelled ? format('gui_audio_mix_cancelled') : format('gui_audio_mix_saved') + ': ' + result.name;
    } catch { status.textContent = format('gui_audio_stem_failed'); }
    finally { busy = false; update(); }
  }
  const run = async event => {
    event.preventDefault();
    if (busy || !tracks.length) return;
    const settings = tracks.map((track, index) => {
      const value = key => rows.children[index].querySelector(`[data-mix-field="${key}"]`).value;
      return { id: track.id, offsetMs: Number(value('offsetMs')), gain: Number(value('gain')),
        loopMs: value('loopMs') === '' ? null : Number(value('loopMs')) };
    });
    busy = true; update(); status.textContent = format('gui_audio_mix_running');
    try {
        const originSession = gallery?.checked ? getOriginSession() : null;
        const result = await api.run({ tracks: settings, normalize: normalize.checked,
          ...(gallery?.checked ? { saveToGallery: true, ...(originSession ? { originSession } : {}) } : {}) });
      status.textContent = result.cancelled ? format('gui_audio_mix_cancelled') : format('gui_audio_mix_saved') + ': ' + result.name;
      if (result.gallerySaved !== undefined) status.textContent += ' / ' + format(result.gallerySaved ? 'gui_audio_gallery_saved' : 'gui_audio_gallery_failed');
    } catch { status.textContent = format('gui_audio_mix_failed'); }
    finally { busy = false; update(); }
  };
  const stop = () => { void api.cancel(); };
  reference?.addEventListener('change', update); interference?.addEventListener('change', update);
  select.addEventListener('click', choose); form.addEventListener('submit', run); cancel.addEventListener('click', stop); update();
  return { async restoreRecipe({ tracks: recipe, normalize: normalized }) {
    if (busy) throw new Error('Audio mix is busy.');
    busy = true; update();
    try {
      const restored = await api.restore(recipe.map(track => track.source));
      tracks = restored.map((track, index) => ({ ...track, mixSettings: recipe[index] }));
      normalize.checked = normalized; render();
    } finally { busy = false; update(); }
  }, async addGallery(ref) {
    if (busy || tracks.length >= 8) throw new Error('Audio mix is unavailable.');
    busy = true; update();
    try {
      const track = await api.gallery(ref);
      snapshot();
      tracks.push({ ...track, galleryRef: { kind: ref.kind, id: ref.id, sha256: ref.sha256 } }); render();
    } finally { busy = false; update(); }
  }, async forgetGallery(ref) {
    snapshot();
    tracks = tracks.filter(item => item.galleryRef?.id !== ref.id || item.galleryRef.sha256 !== ref.sha256);
    render();
    await api.forgetGallery(ref);
  }, dispose() { reference?.removeEventListener('change', update); interference?.removeEventListener('change', update); select.removeEventListener('click', choose); form.removeEventListener('submit', run);
    cancel.removeEventListener('click', stop); if (busy) stop(); } };
}
