// 素材や本文を含まない画面設定だけを会話計画へ補う。
const fields = Object.freeze({
  music: ['music', 'part'], speech: ['segment', 'processing'], effect: ['kind', 'durationMs', 'volume', 'seed', 'loop'],
  'video-edit': ['speed', 'scale', 'fps'], composition: ['width', 'height', 'sceneDuration', 'audioGain'],
  'audio-mix': ['normalize', 'gain'], 'audio-separation': ['stem']
});
const nested = { music: ['duration', 'bpm', 'key', 'mode', 'style', 'seed', 'volume', 'loop'],
  segment: ['backend', 'speaker', 'pauseMs', 'settings'], settings: ['speed', 'pitch', 'intonation', 'volume'],
  processing: ['trimSilence', 'noiseGate', 'normalize'], scale: ['width', 'height'] };

export function validateOtherMediaDefaults(kind, value) {
  if (!fields[kind] || !value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !fields[kind].includes(key))) throw new TypeError('Invalid media defaults.');
  const check = (object, allowed) => {
    if (!object || typeof object !== 'object' || Array.isArray(object) || Object.keys(object).some(key => !allowed.includes(key))) {
      throw new TypeError('Invalid nested media defaults.');
    }
    for (const [key, entry] of Object.entries(object)) {
      if (nested[key]) check(entry, nested[key]);
      else if (!(typeof entry === 'boolean' || (typeof entry === 'number' && Number.isFinite(entry))
          || (typeof entry === 'string' && entry.length <= 64))) throw new TypeError('Invalid media default value.');
    }
  };
  check(value, fields[kind]);
  return structuredClone(value);
}

export function inheritOtherMediaSettings(kind, settings, defaults) {
  if (!defaults || !fields[kind]) return settings;
  const result = structuredClone(settings ?? {});
  if (kind === 'music') {
    if (defaults.part !== undefined && result.part === undefined) result.part = defaults.part;
    result.music = { ...defaults.music, ...result.music };
  } else if (kind === 'speech') {
    result.processing = { ...defaults.processing, ...result.processing };
    if (Array.isArray(result.segments)) result.segments = result.segments.map(segment => ({
      ...defaults.segment, ...segment, settings: { ...defaults.segment?.settings, ...segment.settings }
    }));
  } else if (kind === 'effect') {
    return { ...defaults, ...result };
  } else if (kind === 'video-edit') {
    result.edit = { ...defaults, ...result.edit };
    if (defaults.scale && result.edit.scale) result.edit.scale = { ...defaults.scale, ...result.edit.scale };
  } else if (kind === 'composition') {
    for (const key of ['width', 'height']) if (result[key] === undefined && defaults[key] !== undefined) result[key] = defaults[key];
    if (Array.isArray(result.scenes)) result.scenes = result.scenes.map(scene => ({
      ...(defaults.sceneDuration === undefined ? {} : { duration: defaults.sceneDuration }), ...scene
    }));
    if (Array.isArray(result.audio)) result.audio = result.audio.map(track => ({
      ...(defaults.audioGain === undefined ? {} : { gain: defaults.audioGain }), ...track
    }));
  } else if (kind === 'audio-mix') {
    if (result.normalize === undefined && defaults.normalize !== undefined) result.normalize = defaults.normalize;
    if (Array.isArray(result.tracks) && defaults.gain !== undefined) result.tracks = result.tracks.map(track => ({ gain: defaults.gain, ...track }));
  } else if (kind === 'audio-separation' && result.stem === undefined && defaults.stem !== undefined) result.stem = defaults.stem;
  return result;
}
