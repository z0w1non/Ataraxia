import { mixPcmWaves } from '../domain/audio-mix.js';

// 素材の識別子を受け取り、読み取り権限と保存先は構成側の Port に委ねる。
export function createAudioMixing({ readAuthorized, save } = {}) {
  if (![readAuthorized, save].every(port => typeof port === 'function')) throw new TypeError('Audio mixing ports are required.');
  return async function mix(tracks, { signal, normalize = false } = {}) {
    if (!Array.isArray(tracks) || !tracks.length || tracks.length > 32 || typeof normalize !== 'boolean'
        || tracks.some(track => !track || Object.keys(track).some(key => !['id', 'offsetMs', 'gain', 'loopMs'].includes(key))
          || typeof track.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/u.test(track.id)
          || (track.offsetMs !== undefined && (!Number.isSafeInteger(track.offsetMs) || track.offsetMs < 0 || track.offsetMs > 600000))
          || (track.gain !== undefined && (!Number.isFinite(track.gain) || track.gain < 0 || track.gain > 2))
          || (track.loopMs != null && (!Number.isSafeInteger(track.loopMs) || track.loopMs < 1 || track.loopMs > 600000)))) {
      throw new TypeError('Invalid audio mix request.');
    }
    const sources = [], snapshots = []; let size = 0;
    for (const { id, ...settings } of tracks) {
      signal?.throwIfAborted();
      const bytes = await readAuthorized(id, { signal });
      if (!(bytes instanceof Uint8Array) || (size += bytes.byteLength) > 128 * 1024 ** 2) throw new RangeError('Audio sources exceed limit.');
      const snapshot = Uint8Array.from(bytes);
      snapshots.push({ id, bytes: snapshot });
      sources.push({ bytes: snapshot, ...settings });
    }
    signal?.throwIfAborted();
    const bytes = mixPcmWaves(sources, { normalize });
    for (const source of snapshots) {
      signal?.throwIfAborted();
      const current = await readAuthorized(source.id, { signal });
      if (!(current instanceof Uint8Array) || current.length !== source.bytes.length
          || !current.every((value, index) => value === source.bytes[index])) throw new Error('Audio reference changed.');
    }
    signal?.throwIfAborted();
    return save({ bytes, format: 'wav', sourceIds: tracks.map(track => track.id) }, { signal });
  };
}
