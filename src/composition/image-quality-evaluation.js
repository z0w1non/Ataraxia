import { createMediaQualityRetry } from '../application/media-quality-retry.js';
import { createComfyImageWorkflow, imageLoras, matchesImageGenerationRequest } from '../domain/comfy-image-workflow.js';

// 意味評価器は明示的に構成する。未提供の場合に合格を推定しない。
export function createImageQualityEvaluation({ images, evaluateImage, reviseImage, now } = {}) {
  if (![images?.generate, images?.read, evaluateImage, reviseImage, now].every(port => typeof port === 'function')) {
    throw new TypeError('Image quality ports are required.');
  }
  function validateRequest(request) {
    const filename = 'a'.repeat(64) + '.safetensors';
    const referenceName = 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png';
    createComfyImageWorkflow(request, { checkpoint: 'synthetic.safetensors',
      outputPrefix: 'ataraxia-1234567890123456',
      referenceName: request?.edit ? referenceName : undefined,
      loras: imageLoras(request).map(lora => ({ ...lora, filename })),
      ...(request?.control ? { control: { ...request.control, filename, referenceName } } : {}),
      ...(request?.detailer ? { detailer: { ...request.detailer, sha256: 'a'.repeat(64) } } : {}) });
    return structuredClone(request);
  }
  return createMediaQualityRetry({ now, validateRequest,
    generate: async (request, { signal, budget }) => {
      const resourceUnits = request.width * request.height * request.steps;
      if (resourceUnits > budget.resourceUnits) throw Object.assign(new RangeError('Image generation exceeds resource budget.'),
        { code: 'MEDIA_QUALITY_BUDGET' });
      const metadata = await images.generate(request, { signal });
      return { artifact: { metadata, request }, resourceUnits };
    },
    inspect: async ({ metadata, request }, { signal }) => {
      signal?.throwIfAborted();
      const stored = await images.read(metadata.id);
      const matches = /^[a-f0-9]{64}$/u.test(metadata.sha256 ?? '') && stored.metadata.sha256 === metadata.sha256
        && stored.metadata.id === metadata.id && matchesImageGenerationRequest(stored.metadata, request)
        && stored.bytes instanceof Uint8Array && stored.bytes.length > 0;
      return { outcome: matches ? 'pass' : 'failed', evidence: matches
        ? '保存画像の指紋、形式、寸法、シードを照合しました。' : '保存画像の記録が生成依頼と一致しません。' };
    },
  evaluate: (artifact, options) => evaluateImage(artifact.metadata, artifact.request, options),
    revise: async (request, evaluation, options) => {
      const revision = await reviseImage(request, evaluation, options);
      if (!revision) return null;
      // 再試行では許可済みのモデル、寸法、参照と資産を変更しない。
      const allowed = new Set(['prompt', 'negative', 'seed', 'steps', 'cfg']);
      for (const key of new Set([...Object.keys(request), ...Object.keys(revision)])) {
        if (!allowed.has(key) && JSON.stringify(request[key]) !== JSON.stringify(revision[key])) {
          throw new TypeError('Image revision changed protected settings.');
        }
      }
      return revision;
    } });
}
