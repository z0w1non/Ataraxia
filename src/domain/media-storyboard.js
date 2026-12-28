import { validateMediaCheckpoint } from './media-checkpoint.js';
import { validateMediaComposition } from './media-composition.js';
import { validateSpeechPlan } from './speech-plan.js';
import { createMusicPlan } from './music-plan.js';

export function validateStoryboard(input) {
  const keys = (value, allowed) => value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => allowed.includes(key));
  if (!keys(input, ['width', 'height', 'scenes', 'music', 'effect']) || !Array.isArray(input.scenes)
      || !input.scenes.length || input.scenes.length > 6) throw new TypeError('Invalid storyboard.');
  let cursor = 0;
  const scenes = input.scenes.map(scene => {
    if (!keys(scene, ['source', 'start', 'duration', 'narration', 'description'])
        || (scene.description !== undefined && (typeof scene.description !== 'string' || !scene.description.trim()
          || scene.description.length > 2000 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(scene.description)))) {
      throw new TypeError('Invalid storyboard scene.');
    }
    const source = validateMediaCheckpoint('scene', scene.source);
    const start = scene.start ?? 0, duration = scene.duration;
    if (!['image', 'video'].includes(source.kind) || !Number.isFinite(start) || start < 0 || start > 120
        || !Number.isFinite(duration) || duration < 0.04 || duration > 120
        || Math.abs(duration * 1000 - Math.round(duration * 1000)) > 0.000001
        || (source.kind === 'image' && start !== 0)) throw new TypeError('Invalid storyboard scene timing.');
    let narration = null;
    if (scene.narration != null) {
      if (!keys(scene.narration, ['text', 'speaker', 'settings', 'backend'])) throw new TypeError('Invalid narration.');
      [narration] = validateSpeechPlan([scene.narration]);
    }
    const at = cursor;
    cursor = Math.round((cursor + duration) * 1000) / 1000;
    return { source, start, duration, at, narration, ...(scene.description ? { description: scene.description.trim() } : {}) };
  });
  if (cursor > 120) throw new RangeError('Storyboard exceeds duration limit.');
  if (input.music != null) {
    createMusicPlan(input.music);
    if (input.music.duration > cursor) throw new RangeError('Music exceeds storyboard duration.');
  }
  let effect = null;
  if (input.effect != null) {
    if (!keys(input.effect, ['source', 'start', 'gain'])) throw new TypeError('Invalid storyboard effect.');
    const source = validateMediaCheckpoint('effect', input.effect.source);
    if (source.kind !== 'audio' || !Number.isFinite(input.effect.start) || input.effect.start < 0 || input.effect.start >= cursor
        || !Number.isFinite(input.effect.gain) || input.effect.gain < 0 || input.effect.gain > 2) throw new TypeError('Invalid storyboard effect.');
    effect = { ...input.effect, source };
  }
  // 合成と同じ寸法・時刻の制約を副作用の前に確認する。
  validateMediaComposition({ width: input.width, height: input.height,
    scenes: scenes.map(({ source, start, duration }) => ({ source, start, duration })) });
  return { width: input.width, height: input.height, scenes, music: input.music ?? null, effect, duration: cursor };
}
