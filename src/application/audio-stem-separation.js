import { AUDIO_STEMS, separateStereoPcmSteps } from '../domain/audio-stem-separation.js';
import { separateReferencePcm } from '../domain/audio-reference-separation.js';

export function createAudioStemSeparation({ readAuthorized, save } = {}) {
  if (![readAuthorized, save].every(port => typeof port === 'function')) throw new TypeError('Separation ports are required.');
  return async function separate({ id, stem } = {}, { signal } = {}) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/u.test(id) || !AUDIO_STEMS.includes(stem)) {
      throw new TypeError('Invalid separation request.');
    }
    signal?.throwIfAborted();
    const source = await readAuthorized(id, { signal });
    signal?.throwIfAborted();
    const steps = separateStereoPcmSteps(source, stem);
    let result = steps.next();
    while (!result.done) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      result = steps.next();
    }
    signal?.throwIfAborted();
    return save(result.value, { signal });
  };
}

export function createAudioReferenceSeparation({ readAuthorized, save } = {}) {
  if (![readAuthorized, save].every(port => typeof port === 'function')) throw new TypeError('Separation ports are required.');
  return async ({ id, referenceId, stem } = {}, { signal } = {}) => {
    if (![id, referenceId].every(value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/u.test(value))
        || id === referenceId || !['reference', 'residual'].includes(stem)) throw new TypeError('Invalid reference separation.');
    signal?.throwIfAborted();
    const mixture = await readAuthorized(id, { signal }), reference = await readAuthorized(referenceId, { signal });
    const steps = separateReferencePcm(mixture, reference, stem);
    let result = steps.next();
    while (!result.done) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      result = steps.next();
    }
    for (const [sourceId, bytes] of [[id, mixture], [referenceId, reference]]) {
      const current = await readAuthorized(sourceId, { signal });
      if (current.length !== bytes.length || !current.every((value, index) => value === bytes[index])) {
        throw new Error('Audio reference changed.');
      }
    }
    signal?.throwIfAborted();
    return save(result.value, { signal });
  };
}
