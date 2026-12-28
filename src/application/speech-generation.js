import { joinSpeechWaves, processSpeechWave, splitSpeechPlan, validateSpeechProcessing } from '../domain/speech-plan.js';

export function createSpeechGeneration({ synthesize, save } = {}) {
  if (![synthesize, save].every(port => typeof port === 'function')) throw new TypeError('Speech ports are required.');
  return async function generate(segments, { signal, processing = {} } = {}) {
    const plan = splitSpeechPlan(segments), options = validateSpeechProcessing(processing), waves = [];
    let size = 0;
    for (const segment of plan) {
      signal?.throwIfAborted();
      const bytes = await synthesize(segment, { signal });
      signal?.throwIfAborted();
      if (!(bytes instanceof Uint8Array) || (size += bytes.byteLength) > 128 * 1024 ** 2) {
        throw new RangeError('Speech output exceeds limit.');
      }
      waves.push({ bytes, pauseMs: segment.pauseMs });
    }
    const joined = joinSpeechWaves(waves);
    const bytes = Object.values(options).some(Boolean) ? processSpeechWave(joined, options) : joined;
    signal?.throwIfAborted();
    return save({ bytes, format: 'wav', segments: plan }, { signal });
  };
}
