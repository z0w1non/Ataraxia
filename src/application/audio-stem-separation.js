import { AUDIO_STEMS, separateStereoPcmSteps } from '../domain/audio-stem-separation.js';
import { separateReferencePcm } from '../domain/audio-reference-separation.js';

function snapshotAudio(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44 || bytes.length > 32 * 1024 ** 2) throw new TypeError('Invalid WAV.');
  return Uint8Array.from(bytes);
}

async function verifyAudio(readAuthorized, id, snapshot, signal) {
  signal?.throwIfAborted();
  const current = await readAuthorized(id, { signal });
  if (!(current instanceof Uint8Array) || current.length !== snapshot.length
      || !current.every((value, index) => value === snapshot[index])) throw new Error('Audio reference changed.');
}

export function createAudioStemSeparation({ readAuthorized, save } = {}) {
  if (![readAuthorized, save].every(port => typeof port === 'function')) throw new TypeError('Separation ports are required.');
  return async function separate({ id, stem } = {}, { signal } = {}) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/u.test(id) || !AUDIO_STEMS.includes(stem)) {
      throw new TypeError('Invalid separation request.');
    }
    signal?.throwIfAborted();
    const source = snapshotAudio(await readAuthorized(id, { signal }));
    signal?.throwIfAborted();
    const steps = separateStereoPcmSteps(source, stem);
    let result = steps.next();
    while (!result.done) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      result = steps.next();
    }
    await verifyAudio(readAuthorized, id, source, signal);
    signal?.throwIfAborted();
    return save(result.value, { signal });
  };
}

export function createAudioReferenceSeparation({ readAuthorized, save } = {}) {
  if (![readAuthorized, save].every(port => typeof port === 'function')) throw new TypeError('Separation ports are required.');
  return async ({ id, referenceId, interferenceId, stem } = {}, { signal } = {}) => {
    const ids = interferenceId === undefined ? [id, referenceId] : [id, referenceId, interferenceId];
    if (!ids.every(value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/u.test(value))
        || new Set(ids).size !== ids.length || !['reference', 'residual'].includes(stem)) throw new TypeError('Invalid reference separation.');
    signal?.throwIfAborted();
    const mixture = snapshotAudio(await readAuthorized(id, { signal }));
    const reference = snapshotAudio(await readAuthorized(referenceId, { signal }));
    const interference = interferenceId === undefined ? null : snapshotAudio(await readAuthorized(interferenceId, { signal }));
    const steps = separateReferencePcm(mixture, reference, stem, interference);
    let result = steps.next();
    while (!result.done) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      result = steps.next();
    }
    for (const [sourceId, bytes] of [[id, mixture], [referenceId, reference],
      ...(interferenceId === undefined ? [] : [[interferenceId, interference]])]) {
      await verifyAudio(readAuthorized, sourceId, bytes, signal);
    }
    signal?.throwIfAborted();
    return save(result.value, { signal });
  };
}
