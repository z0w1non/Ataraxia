import { formatAudioOutputObservation } from './audio-output-observation.js';

export function connectSoundEffect({ document, api, format, getOriginSession = () => null }) {
  const form = document.querySelector('#sound-effect-form');
  const submit = document.querySelector('#sound-effect-submit');
  const status = document.querySelector('#sound-effect-status');
  const value = key => document.querySelector('#sound-effect-' + key);
  let busy = false;
  const run = async event => {
    event.preventDefault();
    if (busy) return;
    busy = true; submit.disabled = true;
    status.dataset.result = '';
    try {
      const originSession = value('gallery')?.checked ? getOriginSession() : null;
      const result = await api.effect({ kind: value('kind').value, durationMs: Number(value('duration').value),
        volume: Number(value('volume').value), seed: Number(value('seed').value), loop: value('loop').checked,
        ...(value('gallery')?.checked ? { saveToGallery: true, ...(originSession ? { originSession } : {}) } : {}) });
      status.dataset.result = result.cancelled ? 'cancelled' : 'saved';
      status.textContent = format(result.cancelled ? 'gui_audio_mix_cancelled' : 'gui_audio_mix_saved');
      if (result.observation) status.textContent += ' / ' + formatAudioOutputObservation(result.observation, format);
      if (result.gallerySaved !== undefined) status.textContent += ' / ' + format(result.gallerySaved ? 'gui_audio_gallery_saved' : 'gui_audio_gallery_failed');
    } catch { status.dataset.result = 'failed'; status.textContent = format('gui_audio_mix_failed'); }
    finally { busy = false; submit.disabled = false; }
  };
  form.addEventListener('submit', run);
  return { restoreRecipe(settings) {
    if (busy) throw new Error('Sound effect is busy.');
    for (const [key, field] of Object.entries({ kind: 'kind', durationMs: 'duration', volume: 'volume', seed: 'seed', loop: 'loop' })) {
      const control = value(field);
      if (key === 'loop') control.checked = settings[key]; else control.value = String(settings[key]);
    }
    value('kind').focus();
  }, dispose() { form.removeEventListener('submit', run); if (busy) void api.cancel(); } };
}
