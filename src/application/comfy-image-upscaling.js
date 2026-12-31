import { createComfyUpscaleWorkflow, validateImageUpscale } from '../domain/image-upscale.js';
import { validateComfyImageOutput } from '../domain/comfy-image-workflow.js';

// 生成と同じ所有接続を使用し、期待した倍率の PNG だけを保存する。
export function createComfyImageUpscaling({ backend, validateImage, artifacts, createId } = {}) {
  if (['ensure', 'submit', 'wait', 'read', 'cancelOwned'].some(key => typeof backend?.[key] !== 'function')
      || ![validateImage, artifacts?.saveUpscale, createId].every(port => typeof port === 'function')) throw new TypeError('Upscale ports required.');
  return async (input, { source, filename, referenceName, model, signal } = {}) => {
    const request = validateImageUpscale(input);
    const width = source.metadata.width * request.scale, height = source.metadata.height * request.scale;
    if (![width, height].every(n => Number.isSafeInteger(n) && n >= 64 && n <= 2048 && n % 8 === 0)
        || source.metadata.id !== request.imageId || model.id !== request.modelId || !/^[a-f0-9]{64}$/u.test(model.sha256)) {
      throw new TypeError('Invalid upscale dimensions or assets.');
    }
    const prefix = 'ataraxia-' + createId();
    // モデル固有の倍率にかかわらず、要求された寸法で保存する。
    const graph = createComfyUpscaleWorkflow({ filename, referenceName, outputPrefix: prefix, width, height });
    let promptId, finished = false;
    try {
      signal?.throwIfAborted();
      const connection = await backend.ensure({ signal });
      signal?.throwIfAborted();
      promptId = await backend.submit(connection, graph, { signal });
      const result = await backend.wait(connection, promptId, { signal });
      finished = true;
      const bytes = await backend.read(connection, validateComfyImageOutput(result, prefix), { signal });
      const image = await validateImage(bytes);
      signal?.throwIfAborted();
      if (image.format !== 'png' || image.width !== width || image.height !== height) throw new Error('Upscale dimensions do not match.');
      return await artifacts.saveUpscale({ bytes, width, height, parentId: request.imageId,
        upscale: { modelId: model.id, sha256: model.sha256, scale: request.scale } }, { signal });
    } catch (error) {
      if (promptId && !finished) {
        try { await backend.cancelOwned(promptId); }
        catch (cancelError) { throw new AggregateError([error, cancelError], 'Upscale cancellation failed.'); }
      }
      throw error;
    }
  };
}
