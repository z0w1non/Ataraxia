import { formatAudioOutputObservation } from './audio-output-observation.js';
import { refreshStructuredJsonForm } from './structured-json-form.js';

export function connectMusic({ document, api, format, getOriginSession = () => null }) {
  const form = document.querySelector('#music-form'), status = document.querySelector('#music-status');
  const controls = {
    prompt: document.querySelector('#music-prompt'), duration: document.querySelector('#music-duration'),
    bpm: document.querySelector('#music-bpm'), key: document.querySelector('#music-key'),
    mode: document.querySelector('#music-mode'), style: document.querySelector('#music-style'),
    seed: document.querySelector('#music-seed'), volume: document.querySelector('#music-volume'),
    loop: document.querySelector('#music-loop'), stems: document.querySelector('#music-stems'), part: document.querySelector('#music-part'),
    vocal: document.querySelector('#music-vocal'), score: document.querySelector('#music-score'),
    singer: document.querySelector('#music-singer'), decoder: document.querySelector('#music-decoder'),
    styles: document.querySelector('#music-styles'), cancel: document.querySelector('#music-cancel'),
    submit: document.querySelector('#music-submit')
  };
  if (!form || !status || Object.values(controls).some(x => !x) || !api) return () => {};
  let busy = false, restoredVocal = null;
  const update = () => { controls.submit.disabled = busy; controls.cancel.disabled = !busy;
    controls.vocal.disabled = controls.part.value !== 'mix'; };
  const changePart = () => { if (controls.part.value !== 'mix') controls.vocal.checked = false; update(); };
  const run = async event => {
    event.preventDefault(); if (busy) return;
    busy = true; update();
    try {
      const part = controls.part.value;
      const music = { prompt: controls.prompt.value, mode: controls.mode.value, style: controls.style.value,
        loop: controls.loop.checked };
      for (const key of ['duration', 'bpm', 'key', 'seed', 'volume']) music[key] = Number(controls[key].value);
      const vocal = controls.vocal.checked ? { singer: Number(controls.singer.value), decoder: Number(controls.decoder.value),
        notes: JSON.parse(controls.score.value) } : null;
      const saveStems = controls.stems.checked;
      const result = await api.generate({ music, vocal, part, saveStems, originSession: getOriginSession() });
      status.textContent = format(result.cancelled ? 'gui_audio_mix_cancelled' : 'gui_audio_mix_saved');
      if (result.observation) status.textContent += ' / ' + formatAudioOutputObservation(result.observation, format);
      if (saveStems && !result.cancelled) status.textContent += ' / ' + format(result.gallerySaved && (part !== 'mix' || result.stemsSaved === 3) ? 'gui_audio_gallery_saved' : 'gui_audio_gallery_failed');
    } catch { status.textContent = format('gui_audio_mix_failed'); }
    finally { busy = false; update(); }
  };
  const styles = async () => {
    try {
      const list = await api.styles();
      for (const [control, types] of [[controls.singer, ['sing', 'singing_teacher']], [controls.decoder, ['frame_decode']]]) {
        control.replaceChildren(...list.filter(s => types.includes(s.type)).map(s => {
          const option = document.createElement('option'); option.value = String(s.id); option.textContent = s.name; return option;
        }));
      }
      if (restoredVocal) { controls.singer.value = String(restoredVocal.singer); controls.decoder.value = String(restoredVocal.decoder); }
    } catch { status.textContent = format('gui_audio_mix_failed'); }
  };
  const cancel = () => { void api.cancel(); };
  form.addEventListener('submit', run); controls.styles.addEventListener('click', styles); controls.cancel.addEventListener('click', cancel);
  controls.part.addEventListener('change', changePart);
  update();
  const dispose = () => {
    form.removeEventListener('submit', run); controls.styles.removeEventListener('click', styles); controls.cancel.removeEventListener('click', cancel);
    controls.part.removeEventListener('change', changePart);
    if (busy) cancel();
  };
  dispose.restoreRecipe = recipe => {
    if (busy) throw new Error('Music generation is busy.');
    const { settings: { vocal, ...music }, stem } = recipe;
    for (const key of ['prompt', 'duration', 'bpm', 'key', 'mode', 'style', 'seed', 'volume']) controls[key].value = String(music[key]);
    controls.loop.checked = music.loop; controls.vocal.checked = Boolean(vocal);
    controls.part.value = stem ?? 'mix'; controls.stems.checked = true; changePart();
    restoredVocal = vocal;
    if (vocal) { controls.score.value = JSON.stringify(vocal.notes); refreshStructuredJsonForm(controls.score);
      controls.singer.value = String(vocal.singer); controls.decoder.value = String(vocal.decoder); }
    controls.prompt.focus();
  };
  return dispose;
}
