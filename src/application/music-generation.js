import { renderMusicStems } from '../domain/music-plan.js';
import { mixPcmWaves } from '../domain/audio-mix.js';

export function createMusicGeneration({ sing, save } = {}) {
  if (typeof sing !== 'function' || typeof save !== 'function') throw new TypeError('Music ports are required.');
  return async function generate({ music, vocal = null }, { signal } = {}) {
    signal?.throwIfAborted();
    const { mix, stems } = renderMusicStems(music);
    let bytes = mix;
    if (vocal !== null) {
      if (!vocal || !Array.isArray(vocal.notes) || vocal.notes.reduce((sum, note) => sum + (note.frame_length ?? 0), 0) / 93.75 > music.duration) {
        throw new RangeError('Vocal score exceeds music duration.');
      }
      const voice = await sing(vocal, { signal });
      signal?.throwIfAborted();
      bytes = mixPcmWaves([{ bytes: mix, gain: 0.8 }, { bytes: voice, gain: 0.8 }], { normalize: false });
    }
    signal?.throwIfAborted();
    return save({ bytes, stems, music, vocal }, { signal });
  };
}
