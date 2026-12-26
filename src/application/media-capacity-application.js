// @ts-check
import { assessMediaCapacity } from '../domain/media-capacity.js';
/** @typedef {import('../domain/media-capacity-types.js').MediaCapacitySnapshot} MediaCapacitySnapshot */
/** @typedef {import('../domain/media-capacity-types.js').MediaCapacityRequirements} MediaCapacityRequirements */
/** @typedef {'acquisition' | 'extraction' | 'generation'} MediaPhase */
/** @typedef {{ signal?: AbortSignal }} Cancellation */
/** @typedef {{ destination: string, temporary: string }} CapacityPaths */
/** @typedef {{ id: string, requirements: MediaCapacityRequirements }} CapacityAlternative */

// Every phase obtains a fresh observation; a previous result never grants permission.
/** @param {{ observe: (paths: CapacityPaths, options: Cancellation) => Promise<MediaCapacitySnapshot> }} ports */
export function createMediaCapacityApplication({ observe } = /** @type {never} */ ({})) {
  if (typeof observe !== 'function') throw new TypeError('A capacity observation port is required.');
  /** @param {{ phase: MediaPhase, paths: CapacityPaths, requirements: MediaCapacityRequirements, alternatives?: CapacityAlternative[] }} request
   * @param {Cancellation} [options] */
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
