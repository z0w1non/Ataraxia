import { validateAudioGalleryMetadata } from './audio-gallery.js';
import { validateSpeechPlan, validateSpeechProcessing } from './speech-plan.js';
import { createMusicPlan } from './music-plan.js';
import { validateSoundEffectSettings } from './sound-effect.js';
import { validateMediaCheckpoint } from './media-checkpoint.js';

// 保存された条件を検査し、元の入力を再構成できる場合だけ返す。
export function readAudioGalleryRecipe(value) {
  try {
    const metadata = validateAudioGalleryMetadata(value), settings = metadata.settings;
    if (metadata.source === 'music') {
      const { vocal, stem, ...values } = settings;
      if (stem !== undefined && !['harmony', 'bass', 'melody'].includes(stem)) return null;
      const music = { ...values, prompt: metadata.prompt };
      createMusicPlan(music);
      const score = vocal ? JSON.parse(vocal) : null;
      if (score && (!Array.isArray(score.notes) || !Number.isSafeInteger(score.singer) || !Number.isSafeInteger(score.decoder))) return null;
      return { kind: 'music', settings: { ...music, vocal: score }, stem: stem ?? null };
    }
    if (metadata.source === 'effect') return { kind: 'effect', settings: validateSoundEffectSettings(settings) };
    if (metadata.source === 'speech') {
      const lengths = JSON.parse(settings.segments), processing = validateSpeechProcessing(JSON.parse(settings.processing));
      if (!Array.isArray(lengths) || lengths.length > 64) return null;
      let offset = 0;
      const segments = lengths.map(({ length, speaker, pauseMs, settings: controls, morph, backend }) => {
        if (!Number.isSafeInteger(length) || length < 1) throw new Error('Invalid segment length.');
        const text = metadata.prompt.slice(offset, offset + length); offset += length;
        return { text, speaker, pauseMs, settings: controls, ...(morph ? { morph } : {}), ...(backend ? { backend } : {}) };
      });
      if (offset !== metadata.prompt.length) return null;
      return { kind: 'speech', segments: validateSpeechPlan(segments), processing };
    }
    if (metadata.source === 'mix') {
      const tracks = JSON.parse(settings.tracks);
      if (!Array.isArray(tracks) || !tracks.length || tracks.length > 8 || typeof settings.normalize !== 'boolean') return null;
      const checked = tracks.map(({ source, offsetMs, gain, loopMs }) => {
        const ref = validateMediaCheckpoint('source', source);
        if (ref.kind !== 'audio' || !metadata.parents.some(parent => parent.id === ref.id && parent.sha256 === ref.sha256)
            || !Number.isSafeInteger(offsetMs) || offsetMs < 0 || offsetMs > 600000 || !Number.isFinite(gain) || gain < 0 || gain > 2
            || (loopMs !== null && (!Number.isSafeInteger(loopMs) || loopMs < 1 || loopMs > 600000))) throw new Error('Invalid track.');
        return { source: ref, offsetMs, gain, loopMs };
      });
      return { kind: 'mix', tracks: checked, normalize: settings.normalize };
    }
    return null;
  } catch { return null; }
}
