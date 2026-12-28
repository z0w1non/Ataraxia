import { createImageQualityEvaluation } from './image-quality-evaluation.js';
import { validateMediaQualityPolicy } from '../domain/media-quality.js';

// 各生成は既存の永続キューを通し、評価と再試行を同じ期限で取り消す。
export function createQualityImageGeneration({ images, assessment, now = () => Date.now() } = {}) {
  if (![assessment?.check, assessment?.evaluate, assessment?.revise, now].every(port => typeof port === 'function')) {
    throw new TypeError('Image quality assessment ports are required.');
  }
  const evaluate = createImageQualityEvaluation({ images, now, evaluateImage: assessment.evaluate, reviseImage: assessment.revise });
  return async (request, policy, { signal } = {}) => {
    const limits = validateMediaQualityPolicy(policy);
    if ((request.count ?? 1) !== 1 || request.postprocess || request.seriesDenoise !== undefined) {
      throw new TypeError('Quality evaluation requires a single image without postprocessing.');
    }
    await assessment.check();
    const deadline = AbortSignal.timeout(limits.maxElapsedMs);
    return evaluate(request, limits, { signal, deadline });
  };
}
