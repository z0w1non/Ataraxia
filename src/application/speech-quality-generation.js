import { inspectSpeechSignal, splitSpeechPlan, validateSpeechProcessing, speechResourceUnits } from '../domain/speech-plan.js';
import { validateMediaQualityPolicy, resolveMediaQualityResourceLimit } from '../domain/media-quality.js';
import { createMediaQualityRetry } from './media-quality-retry.js';

const normalized = value => value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu, '');

// 原稿と文字起こしの差を文字単位で測る。音色の品質は推定しない。
export function compareSpeechTranscript(expected, transcript) {
  if (typeof expected !== 'string' || typeof transcript !== 'string') throw new TypeError('Speech text is required.');
  const a = [...normalized(expected)], b = [...normalized(transcript)];
  if (!a.length || !b.length || a.length > 4000 || b.length > 4000) {
    return { outcome: 'indeterminate', evidence: '比較可能な文字起こしの範囲を超えています。' };
  }
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  const distance = previous[b.length], score = Math.max(0, 1 - distance / Math.max(a.length, b.length));
  return { outcome: distance === 0 ? 'pass' : 'improve', score,
    evidence: '正規化した原稿と文字起こしの相違は ' + distance + ' 文字です。' };
}

export function createSpeechQualityGeneration({ generate, checkTranscription, transcribe, now } = {}) {
  if (![generate, checkTranscription, transcribe, now].every(port => typeof port === 'function')) {
    throw new TypeError('Speech quality ports are required.');
  }
  const evaluate = createMediaQualityRetry({ now,
    validateRequest: request => ({ segments: splitSpeechPlan(request.segments), processing: validateSpeechProcessing(request.processing ?? {}) }),
    generate: async (request, { signal, budget }) => {
      const resourceUnits = speechResourceUnits(request.segments);
      if (resourceUnits > budget.resourceUnits) throw Object.assign(new RangeError('Speech exceeds resource budget.'),
        { code: 'MEDIA_QUALITY_BUDGET' });
      const output = await generate(request.segments, { signal, processing: request.processing });
      return { artifact: { bytes: output.bytes, request }, resourceUnits };
    },
    inspect: async ({ bytes }) => inspectSpeechSignal(bytes),
    evaluate: async ({ bytes, request }, { signal }) => {
      const text = await transcribe(bytes, { signal });
      return compareSpeechTranscript(request.segments.map(segment => segment.text).join(''), text);
    },
    revise: (request, evaluation) => {
      if (evaluation.checks.technical.outcome === 'improve') {
        if (request.segments.every(segment => (segment.settings.volume ?? 1) <= 0.1)) return null;
        return { ...request, segments: request.segments.map(segment => ({ ...segment, settings: {
          ...segment.settings, volume: Math.max(0.1, Math.round((segment.settings.volume ?? 1) * 0.8 * 100) / 100)
        } })) };
      }
      if (request.segments.every(segment => (segment.settings.speed ?? 1) <= 0.75)) return null;
      return { ...request, segments: request.segments.map(segment => ({ ...segment, settings: {
        ...segment.settings, speed: Math.max(0.75, Math.round((segment.settings.speed ?? 1) * 0.9 * 100) / 100)
      } })) };
    }
  });
  return async (request, policy, { signal } = {}) => {
    const limits = validateMediaQualityPolicy({ ...policy,
      maxResourceUnits: resolveMediaQualityResourceLimit(policy.maxResourceUnits,
        speechResourceUnits(splitSpeechPlan(request.segments)) * policy.maxAttempts) });
    await checkTranscription();
    const deadline = AbortSignal.timeout(limits.maxElapsedMs);
    return evaluate(request, limits, { signal, deadline });
  };
}
