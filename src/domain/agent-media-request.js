import { validateLtxVideoRequest, videoGenerationPreset, videoGenerationNegative } from './comfy-video-workflow.js';
import { createMusicPlan } from './music-plan.js';
import { validateSoundEffectSettings } from './sound-effect.js';
import { splitSpeechPlan, validateSpeechProcessing } from './speech-plan.js';
import { validateMediaCheckpoint } from './media-checkpoint.js';
import { validateImageUpscale } from './image-upscale.js';
import { validateBackgroundRemoval } from './image-background-removal.js';
import { validateMediaComposition } from './media-composition.js';
import { validateVideoEdit } from './video-edit.js';
import { AUDIO_STEMS } from './audio-stem-separation.js';

// モデルへ公開する生成条件。参照 ID は利用者が指定した管理素材に限る。
export const agentMediaCatalog = Object.freeze({
  'audio-separation': { required: { source: 'audio checkpoint', stem: 'center|side|harmonic|percussive|reference|residual' },
    optional: { reference: 'audio checkpoint required for reference or residual', interference: 'optional audio checkpoint for guided separation' } },
  composition: { required: { width: '640|1280|1920', height: '360|720|1080 matching width',
    scenes: [{ source: 'image or video checkpoint', start: 'seconds', duration: 'seconds' }] },
    optional: { audio: [{ source: 'audio checkpoint', start: 'seconds', gain: '0..2' }],
      subtitles: [{ start: 'seconds', end: 'seconds', text: 'subtitle' }] } },
  'video-edit': { required: { source: 'video checkpoint', edit: 'object with optional start, end, speed, crop {x,y,width,height}, ranges [{start,end}], scale {width,height}, fps, subtitles [{start,end,text}]' } },
  'audio-mix': { required: { tracks: [{ source: 'audio checkpoint', offsetMs: '0..600000', gain: '0..2', loopMs: 'optional milliseconds' }], normalize: 'boolean' } },
  upscale: { required: { imageId: 'managed image UUID', modelId: 'managed upscale model ID', scale: '2 or 4' } },
  'background-removal': { required: { imageId: 'managed image UUID' },
    optional: { method: 'birefnet', color: '#rrggbb', tolerance: '0..100 when method omitted' } },
  image: {
    required: { modelId: 'sdxl-base-1', prompt: 'description', negative: '', width: 768, height: 768, steps: 20, cfg: 6, seed: 1 },
    optional: { promptPolicy: 'optional {positive|negative: {mode: auto|replace|off, text: replacement only, reason: explicit user request only}}',
      count: '1..4', priority: '-100..100', seriesDenoise: '0..1 for count > 1',
      parentId: 'existing image UUID', edit: { mode: 'reference | region | outpaint', denoise: '0..1',
        region: { x: 'integer', y: 'integer', width: 'integer', height: 'integer' },
        padding: { left: 'integer', top: 'integer', right: 'integer', bottom: 'integer' } },
      loras: [{ id: 'managed model ID', strength: '-2..2, applied in array order' }],
      control: { id: 'managed model ID', imageId: 'existing image UUID', strength: '0..2', start: '0..1', end: '0..1' },
      detailer: { id: 'managed detector ID', confidence: '0.1..1', denoise: '0.01..1' },
      workflowId: 'standard or installed workflow UUID', workflowVersion: 'positive integer',
      postprocess: { upscale: { modelId: 'realesrgan-x4plus', scale: '2 or 4' },
        background: { method: 'birefnet OR omit method and specify color and tolerance', color: 'hex color', tolerance: '0..100' } } },
    limits: 'width/height 64..2048 multiples of 8; steps 1..100; cfg 0..30. Postprocess count must be 1.'
  },
  video: {
    required: { modelId: 'wan22-ti2v-5b', prompt: 'description', negative: videoGenerationNegative('wan22-ti2v-5b'),
      ...videoGenerationPreset('wan22-ti2v-5b'), seed: 123 },
    optional: { promptPolicy: 'optional {positive|negative: {mode: auto|replace|off, text: replacement only, reason: explicit user request only}}',
      image: 'image checkpoint {kind,id,sha256}',
      endImage: 'image checkpoint (LTX only)', continueVideo: 'video checkpoint', loras: 'ordered video LoRAs [{id,strength}]',
      transform: { source: 'video checkpoint', start: 'seconds', strength: '0.1..0.95' },
      lipSync: { audio: 'audio checkpoint; requires image, steps 8 and cfg 1' } },
    limits: 'width/height 256..768 multiples of 32; frames 9..97, 8n+1; steps 4..40; cfg 1..10. modelId may be wan22-ti2v-5b or wan22-a14b; omit for LTX. Wan cannot use endImage, transform or lipSync.'
  },
  music: {
    required: { music: { prompt: 'description', duration: 12, bpm: 100, key: 60, mode: 'major', style: 'ambient', seed: 123, volume: 0.4, loop: false } },
    optional: { part: 'mix|harmony|bass|melody', vocal: { singer: 'speaker ID', decoder: 'speaker ID',
      notes: [{ key: 'MIDI key', frame_length: 'integer', lyric: 'phonetic text' }] } },
    limits: 'duration 4..60 seconds; bpm 60..180; MIDI key 48..72; mode major|minor; style ambient|acoustic|electronic; volume 0..0.8'
  },
  speech: {
    required: { segments: [{ text: 'speech text', speaker: 0, pauseMs: 0, settings: { speed: 1, pitch: 0, intonation: 1, volume: 1 } }] },
    optional: { processing: { trimSilence: false, noiseGate: false, normalize: false },
      segmentBackend: 'voicevox or windows (set backend per segment)', segmentMorph: '{target: speaker ID, rate: 0..1} (VOICEVOX only)' },
    limits: 'up to 64 segments and 20000 characters; pauseMs 0..5000; speed 0.5..2, pitch -0.15..0.15, intonation 0..2, volume 0..2. Windows supports speed and volume up to 1.'
  },
  effect: {
    required: { kind: 'tone', durationMs: 1000, volume: 0.4, seed: 123, loop: false },
    limits: 'kind tone|sweep|noise; durationMs 100..30000; volume 0..0.8'
  }
});

const allowedImage = ['modelId', 'prompt', 'negative', 'promptPolicy', 'width', 'height', 'steps', 'cfg', 'seed', 'parentId',
  'count', 'priority', 'seriesDenoise', 'edit', 'loras', 'control', 'detailer', 'workflowId', 'workflowVersion', 'postprocess'];

export function validateAgentMediaRequest(input, { validateImage } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).some(key => !['type', 'settings'].includes(key))
      || !Object.hasOwn(agentMediaCatalog, input.type)) throw new TypeError('Invalid agent media request.');
  const { type, settings } = input;
  if (type === 'audio-separation') {
    if (!settings || Object.keys(settings).some(key => !['source', 'stem', 'reference', 'interference'].includes(key))
        || !(settings.reference ? ['reference', 'residual'].includes(settings.stem) : AUDIO_STEMS.includes(settings.stem))
        || (settings.interference && !settings.reference)) throw new TypeError('Invalid audio separation.');
    const refs = Object.fromEntries(['source', 'reference', 'interference'].filter(key => settings[key] != null)
      .map(key => [key, validateMediaCheckpoint(key, settings[key])]));
    if (!refs.source || Object.values(refs).some(ref => ref.kind !== 'audio')
        || new Set(Object.values(refs).map(ref => ref.id)).size !== Object.values(refs).length) throw new TypeError('Invalid audio sources.');
    return { type, settings: { ...refs, stem: settings.stem } };
  }
  if (type === 'composition') {
    validateMediaComposition(settings);
    return { type, settings: structuredClone(settings) };
  }
  if (type === 'video-edit') {
    if (!settings || Object.keys(settings).some(key => !['source', 'edit'].includes(key))) throw new TypeError('Invalid video edit.');
    const source = validateMediaCheckpoint('source', settings.source);
    if (source.kind !== 'video') throw new TypeError('Invalid video source.');
    // 実素材の寸法と尺は実行時に照合する。ここでは編集条件自体の範囲を検査する。
    const edit = settings.edit ?? {};
    const duration = edit.end ?? (Array.isArray(edit.ranges) && edit.ranges.length
      ? Math.max(...edit.ranges.map(range => range.end)) : Math.min(86400, (edit.start ?? 0) + 60 * Math.min(1, Number.isFinite(edit.speed) && edit.speed > 0 ? edit.speed : 1)));
    const width = edit.fps === undefined ? Math.max(1920, (edit.crop?.x ?? 0) + (edit.crop?.width ?? 0)) : 1920;
    const height = edit.fps === undefined ? Math.max(1080, (edit.crop?.y ?? 0) + (edit.crop?.height ?? 0)) : 1080;
    validateVideoEdit(settings.edit, { duration, width, height, fps: 1 });
    return { type, settings: { source, edit: structuredClone(settings.edit) } };
  }
  if (type === 'audio-mix') {
    if (!settings || Object.keys(settings).some(key => !['tracks', 'normalize'].includes(key))
        || typeof settings.normalize !== 'boolean' || !Array.isArray(settings.tracks) || !settings.tracks.length || settings.tracks.length > 8) {
      throw new TypeError('Invalid audio mix.');
    }
    const tracks = settings.tracks.map(track => {
      if (!track || Object.keys(track).some(key => !['source', 'offsetMs', 'gain', 'loopMs'].includes(key))
          || (track.offsetMs !== undefined && (!Number.isSafeInteger(track.offsetMs) || track.offsetMs < 0 || track.offsetMs > 600000))
          || (track.gain !== undefined && (!Number.isFinite(track.gain) || track.gain < 0 || track.gain > 2))
          || (track.loopMs != null && (!Number.isSafeInteger(track.loopMs) || track.loopMs < 1 || track.loopMs > 600000))) throw new TypeError('Invalid audio track.');
      const source = validateMediaCheckpoint('source', track.source);
      if (source.kind !== 'audio') throw new TypeError('Invalid audio source.');
      return { ...track, source };
    });
    return { type, settings: { tracks, normalize: settings.normalize } };
  }
  if (type === 'upscale' || type === 'background-removal') {
    if (!settings || Object.keys(settings).some(key => !(type === 'upscale'
      ? ['imageId', 'modelId', 'scale'] : ['imageId', 'method', 'color', 'tolerance']).includes(key))) {
      throw new TypeError('Invalid image processing settings.');
    }
    const { operation: _operation, ...checked } = type === 'upscale' ? validateImageUpscale(settings) : validateBackgroundRemoval(settings);
    return { type, settings: checked };
  }
  if (type === 'image') {
    if (!settings || Object.keys(settings).some(key => !allowedImage.includes(key)) || typeof validateImage !== 'function') {
      throw new TypeError('Invalid agent image settings.');
    }
    return { type, settings: validateImage(settings) };
  }
  if (type === 'video') {
    // 素材参照は実行時にも管理ストレージと照合する。
    const normalized = validateLtxVideoRequest(settings);
    if (settings.originSession != null) throw new TypeError('Agent origin must be supplied by the application.');
    const references = Object.fromEntries(['image', 'endImage', 'continueVideo'].filter(key => settings[key] != null)
      .map(key => {
        const ref = validateMediaCheckpoint(key === 'continueVideo' ? 'video' : 'image', settings[key]);
        if (ref.kind !== (key === 'continueVideo' ? 'video' : 'image')) throw new TypeError('Invalid video reference.');
        return [key, ref];
      }));
    return { type, settings: { ...normalized, ...references } };
  }
  if (type === 'music') {
    if (!settings || Object.keys(settings).some(key => !['music', 'vocal', 'part'].includes(key))
        || !['mix', 'harmony', 'bass', 'melody'].includes(settings.part ?? 'mix')
        || (settings.vocal != null && (settings.part ?? 'mix') !== 'mix')) throw new TypeError('Invalid music settings.');
    createMusicPlan(settings.music);
    if (settings.vocal != null) {
      const { singer, decoder, notes } = settings.vocal;
      if (Object.keys(settings.vocal).some(key => !['singer', 'decoder', 'notes'].includes(key))
          || ![singer, decoder].every(id => Number.isSafeInteger(id) && id >= 0 && id <= 2147483647)
          || !Array.isArray(notes) || !notes.length || notes.length > 256
          || notes.some(n => !n || Object.keys(n).some(key => !['key', 'frame_length', 'lyric'].includes(key))
            || !Number.isSafeInteger(n.frame_length) || n.frame_length < 1 || n.frame_length > 4096
            || !(n.key === null ? n.lyric === '' : Number.isSafeInteger(n.key) && n.key >= 36 && n.key <= 84
              && typeof n.lyric === 'string' && /^[ぁ-ゖァ-ヺー]{1,3}$/u.test(n.lyric)))
          || notes.reduce((sum, n) => sum + n.frame_length, 0) > Math.min(5600, settings.music.duration * 93.75)) {
        throw new TypeError('Invalid vocal score.');
      }
    }
    return { type, settings: structuredClone(settings) };
  }
  if (type === 'effect') return { type, settings: validateSoundEffectSettings(settings) };
  if (!settings || Object.keys(settings).some(key => !['segments', 'processing'].includes(key))) throw new TypeError('Invalid speech settings.');
  return { type, settings: { segments: splitSpeechPlan(settings.segments), processing: validateSpeechProcessing(settings.processing) } };
}
