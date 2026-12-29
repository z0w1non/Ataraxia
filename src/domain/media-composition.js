import { validateMediaCheckpoint } from './media-checkpoint.js';
import { validateVideoSubtitles } from './video-edit.js';

// 素材は識別子と指紋で指定する。時刻は秒単位のミリ秒精度とする。
export function validateMediaComposition(value) {
  const keys = (object, allowed) => object && typeof object === 'object' && !Array.isArray(object)
    && Object.keys(object).every(key => allowed.includes(key));
  const time = n => Number.isFinite(n) && n >= 0 && n <= 120 && Math.abs(n * 1000 - Math.round(n * 1000)) < 0.000001;
  if (!keys(value, ['scenes', 'audio', 'subtitles', 'width', 'height']) || !Array.isArray(value.scenes)
      || !value.scenes.length || value.scenes.length > 16 || !Array.isArray(value.audio ?? [])
      || (value.audio?.length ?? 0) > 8 || ![[640, 360], [1280, 720], [1920, 1080]]
        .some(([w, h]) => w === value.width && h === value.height)) throw new TypeError('Invalid media composition.');
  let duration = 0;
  const scenes = value.scenes.map(scene => {
    if (!keys(scene, ['source', 'start', 'duration']) || !time(scene.start ?? 0) || !time(scene.duration)
        || scene.duration < 0.04) throw new TypeError('Invalid composition scene.');
    const source = validateMediaCheckpoint('scene', scene.source);
    if (!['image', 'video'].includes(source.kind) || (source.kind === 'image' && (scene.start ?? 0) !== 0)) {
      throw new TypeError('Invalid scene source.');
    }
    duration += scene.duration;
    return { source, start: scene.start ?? 0, duration: scene.duration };
  });
  duration = Math.round(duration * 1000) / 1000;
  if (duration > 120) throw new RangeError('Composition exceeds duration limit.');
  const audio = (value.audio ?? []).map(track => {
    if (!keys(track, ['source', 'start', 'gain']) || !time(track.start) || track.start >= duration
        || !Number.isFinite(track.gain) || track.gain < 0 || track.gain > 2) throw new TypeError('Invalid composition audio.');
    const source = validateMediaCheckpoint('audio', track.source);
    if (source.kind !== 'audio') throw new TypeError('Invalid audio source.');
    return { source, start: track.start, gain: track.gain };
  });
  const subtitles = validateVideoSubtitles(value.subtitles ?? [], duration);
  return { width: value.width, height: value.height, scenes, audio, subtitles, duration };
}

// 場面の尺と他の素材を保ったまま、選択した映像素材だけを差し替える。
export function replaceCompositionScene(value, index, reference, start = 0) {
  const { duration: _duration, ...plan } = validateMediaComposition(value);
  if (!Number.isInteger(index) || index < 0 || index >= plan.scenes.length) {
    throw new RangeError('Invalid scene index.');
  }
  const source = validateMediaCheckpoint('scene', reference);
  if (!['image', 'video'].includes(source.kind)) throw new TypeError('Invalid scene source.');
  plan.scenes[index] = { ...plan.scenes[index], source, start: source.kind === 'image' ? 0 : start };
  const { duration: _updatedDuration, ...updated } = validateMediaComposition(plan);
  return updated;
}

// 音声の配置と音量を保持して、選択したトラックの素材だけを差し替える。
export function replaceCompositionAudio(value, index, reference) {
  const { duration: _duration, ...plan } = validateMediaComposition(value);
  if (!Number.isInteger(index) || index < 0 || index >= plan.audio.length) {
    throw new RangeError('Invalid audio index.');
  }
  const source = validateMediaCheckpoint('audio', reference);
  if (source.kind !== 'audio') throw new TypeError('Invalid audio source.');
  plan.audio[index] = { ...plan.audio[index], source };
  const { duration: _updatedDuration, ...updated } = validateMediaComposition(plan);
  return updated;
}
