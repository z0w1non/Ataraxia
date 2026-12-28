import { synthesizeSoundEffect } from '../domain/sound-effect.js';

export function createSoundEffectGeneration({ save } = {}) {
  if (typeof save !== 'function') throw new TypeError('A sound effect save port is required.');
  return async (settings, { signal } = {}) => {
    signal?.throwIfAborted();
    const bytes = synthesizeSoundEffect(settings);
    signal?.throwIfAborted();
    return save(bytes, { signal });
  };
}
