import { assessMediaCapacity } from '../domain/media-capacity.js';

// Every phase obtains a fresh observation; a previous result never grants permission.
export function createMediaCapacityApplication({ observe } = {}) {
  if (typeof observe !== 'function') throw new TypeError('A capacity observation port is required.');
  return async function check({ phase, paths, requirements, alternatives = [] }, { signal } = {}) {
    if (!['acquisition', 'extraction', 'generation'].includes(phase) || !Array.isArray(alternatives)) {
      throw new TypeError('Invalid media capacity phase or alternatives.');
    }
    signal?.throwIfAborted();
    const snapshot = await observe(paths, { signal });
    signal?.throwIfAborted();
    const assessment = assessMediaCapacity(snapshot, requirements);
    const availableAlternatives = [];
    if (assessment.status !== 'available') {
      for (const alternative of alternatives) {
        if (!alternative || typeof alternative.id !== 'string' || !alternative.id) throw new TypeError('Invalid capacity alternative.');
        const result = assessMediaCapacity(snapshot, alternative.requirements);
        if (result.status === 'available') availableAlternatives.push(alternative.id);
      }
    }
    return { phase, ...assessment, available_alternatives: availableAlternatives };
  };
}
