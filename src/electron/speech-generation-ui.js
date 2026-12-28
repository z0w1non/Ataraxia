export function connectSpeechGeneration({ document, api, format, getOriginSession = () => null } = {}) {
  const form = document.querySelector('#speech-generation-form');
  const rows = document.querySelector('#speech-generation-rows');
  const template = document.querySelector('#speech-generation-row');
  const add = document.querySelector('#speech-generation-add');
  const cancel = document.querySelector('#speech-generation-cancel');
  const refresh = document.querySelector('#speech-generation-refresh');
  const speakers = document.querySelector('#speech-generation-speakers');
  const backend = document.querySelector('#speech-backend');
  const status = document.querySelector('#speech-generation-status');
  const quality = document.querySelector('#speech-quality');
  const gallery = document.querySelector('#speech-gallery');
  const attempts = document.querySelector('#speech-quality-attempts'), seconds = document.querySelector('#speech-quality-seconds');
  let busy = false, loading = false, sequence = 0;
  function update() {
    for (const control of form.querySelectorAll('input, textarea, select, button')) control.disabled = busy || loading;
    if (backend.value === 'windows') for (const row of rows.children) {
      for (const key of ['target', 'morphRate', 'pitch', 'intonation']) row.querySelector('[data-speech-field="' + key + '"]').disabled = true;
      row.querySelector('[data-speech-field="volume"]').max = '1';
    } else for (const row of rows.children) row.querySelector('[data-speech-field="volume"]').max = '2';
    add.disabled = busy || loading || rows.children.length >= 64;
    cancel.disabled = !busy;
    for (const button of rows.querySelectorAll('[data-speech-remove]')) button.disabled = busy || loading || rows.children.length <= 1;
  }
  function append(segment) {
    if (busy || rows.children.length >= 64) return;
    const row = template.cloneNode(true), id = ++sequence;
    row.removeAttribute('id'); row.hidden = false; row.disabled = false;
    for (const label of row.querySelectorAll('[data-i18n]')) label.textContent = format(label.dataset.i18n);
    for (const input of row.querySelectorAll('[data-speech-field]')) {
      input.id = `speech-${id}-${input.dataset.speechField}`;
      input.removeAttribute('aria-labelledby');
      if (['speaker', 'target'].includes(input.dataset.speechField)) input.setAttribute('list', 'speech-generation-speakers');
      const label = row.querySelector(`[data-speech-label="${input.dataset.speechField}"]`);
      label.removeAttribute('id'); label.htmlFor = input.id;
      if (segment) {
        const key = input.dataset.speechField;
        const value = key === 'pause' ? segment.pauseMs : key === 'target' ? segment.morph?.target
          : key === 'morphRate' ? segment.morph?.rate : segment[key] ?? segment.settings?.[key];
        if (value !== undefined) input.value = String(value);
      }
    }
    const remove = row.querySelector('[data-speech-remove]');
    remove.id = `speech-${id}-remove`;
    remove.addEventListener('click', () => { row.remove(); update(); });
    rows.append(row); update();
  }
  const onSubmit = async (event, evaluate = false) => {
    event?.preventDefault();
    if (busy || loading) return;
    if (evaluate && (!form.reportValidity() || !attempts || !seconds)) return;
    const segments = [...rows.children].map(row => {
      const value = key => row.querySelector(`[data-speech-field="${key}"]`).value;
      return { text: value('text'), speaker: Number(value('speaker')), pauseMs: Number(value('pause')),
        ...(backend.value === 'windows' ? { backend: 'windows' } : {}),
        settings: Object.fromEntries(['speed', 'pitch', 'intonation', 'volume'].map(key => [key, Number(value(key))])),
        ...(value('target') !== '' ? { morph: { target: Number(value('target')), rate: Number(value('morphRate')) } } : {}) };
    });
    busy = true; update(); status.textContent = format('gui_speech_running');
    try {
      const processing = Object.fromEntries(['trimSilence', 'noiseGate', 'normalize'].map(key =>
        [key, document.querySelector(`[data-speech-processing="${key}"]`).checked]));
      const originSession = gallery?.checked ? getOriginSession() : null;
      const galleryChoice = gallery?.checked ? { saveToGallery: true, ...(originSession ? { originSession } : {}) } : {};
      const result = evaluate ? await api.quality({ segments, processing, ...galleryChoice, policy: {
        maxAttempts: Number(attempts.value), maxElapsedMs: Number(seconds.value) * 1000
      } }) : await api.generate({ segments, processing, ...galleryChoice });
      status.textContent = result.cancelled ? format('gui_speech_cancelled') : [
        ...(evaluate ? [format('gui_image_quality_' + result.status)] : []),
        ...(result.name ? [format('gui_speech_saved') + ': ' + result.name] : []),
        ...(result.evidence ? [result.evidence] : []),
        ...(result.gallerySaved === false ? [format('gui_audio_gallery_failed')] : []),
        ...(result.gallerySaved === true ? [format('gui_audio_gallery_saved')] : [])
      ].join(' / ');
    } catch { status.textContent = format('gui_speech_failed'); }
    finally { busy = false; update(); }
  };
  const onQuality = () => { void onSubmit(null, true); };
  const onGenerate = event => { void onSubmit(event); };
  const onCancel = () => { void api.cancel(); };
  const onRefresh = async () => {
    if (busy || loading) return;
    loading = true; update();
    try {
      const list = await api.speakers(backend.value);
      speakers.replaceChildren(...list.map(speaker => {
        const option = document.createElement('option'); option.value = String(speaker.id); option.label = speaker.name; return option;
      }));
      if (list.length) for (const input of rows.querySelectorAll('[data-speech-field="speaker"]')) {
        if (!list.some(speaker => String(speaker.id) === input.value)) input.value = String(list[0].id);
      }
      status.textContent = format('gui_speech_speakers_loaded');
    } catch { status.textContent = format('gui_speech_failed'); }
    finally { loading = false; update(); }
  };
  const onAdd = () => append();
  add.addEventListener('click', onAdd); form.addEventListener('submit', onGenerate); if (quality) quality.addEventListener('click', onQuality); cancel.addEventListener('click', onCancel);
  refresh.addEventListener('click', onRefresh);
  const onBackend = () => {
    speakers.replaceChildren();
    for (const row of rows.children) {
      row.querySelector('[data-speech-field="target"]').value = '';
      row.querySelector('[data-speech-field="pitch"]').value = '0';
      row.querySelector('[data-speech-field="intonation"]').value = '1';
      row.querySelector('[data-speech-field="volume"]').value = '1';
    }
    void onRefresh();
  };
  backend.addEventListener('change', onBackend);
  append();
  return { restoreRecipe({ segments, processing }) {
    if (busy || loading) throw new Error('Speech is busy.');
    backend.value = segments[0]?.backend ?? 'voicevox';
    speakers.replaceChildren();
    rows.replaceChildren(); for (const segment of segments) append(segment);
    for (const key of ['trimSilence', 'noiseGate', 'normalize']) {
      document.querySelector(`[data-speech-processing="${key}"]`).checked = processing[key] === true;
    }
    rows.querySelector('textarea')?.focus();
  }, dispose() { add.removeEventListener('click', onAdd); form.removeEventListener('submit', onGenerate); quality?.removeEventListener('click', onQuality);
    cancel.removeEventListener('click', onCancel); refresh.removeEventListener('click', onRefresh);
    backend.removeEventListener('change', onBackend); if (busy) void api.cancel(); } };
}
