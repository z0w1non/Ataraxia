import { createComfyImageWorkflow, validateComfyImageOutput } from '../domain/comfy-image-workflow.js';

export function createComfyImageGeneration({ resolveModel, planCapacity, executePhase, backend, artifacts, createId, validateImage } = {}) {
  if (![resolveModel, planCapacity, executePhase, createId, validateImage].every(port => typeof port === 'function')
      || ['ensure', 'submit', 'wait', 'read', 'cancelOwned'].some(key => typeof backend?.[key] !== 'function')
      || typeof artifacts?.save !== 'function') throw new TypeError('Image generation ports are required.');
  let busy = false;
  return async function generate(request, { signal } = {}) {
    if (busy) throw Object.assign(new Error('Image backend is busy.'), { code: 'MEDIA_BACKEND_BUSY' });
    busy = true;
    let promptId, finished = false;
    try {
      signal?.throwIfAborted();
      const model = await resolveModel(request?.modelId);
      if (!model || !/^[a-f0-9]{64}$/u.test(model.sha256)) throw new TypeError('A verified image model is required.');
      const prefix = 'ataraxia-' + createId();
      const workflow = createComfyImageWorkflow(request, { checkpoint: model.checkpoint, outputPrefix: prefix });
      const plan = await planCapacity({ model, width: request.width, height: request.height }, { signal });
      return await executePhase({ phase: 'generation', plan, operation: async () => {
        signal?.throwIfAborted();
        const connection = await backend.ensure({ signal });
        signal?.throwIfAborted();
        promptId = await backend.submit(connection, workflow, { signal });
        const result = await backend.wait(connection, promptId, { signal });
        finished = true;
        const reference = validateComfyImageOutput(result, prefix);
        const bytes = await backend.read(connection, reference, { signal });
        signal?.throwIfAborted();
        const image = await validateImage(bytes);
        if (image.format !== 'png' || image.width !== request.width || image.height !== request.height) {
          throw new Error('Generated image dimensions or format are invalid.');
        }
        return artifacts.save({ bytes, format: 'png', width: request.width, height: request.height,
          modelId: model.id, modelSha256: model.sha256, seed: request.seed }, { signal });
      } }, { signal });
    } catch (error) {
      if (promptId && !finished) {
        try { await backend.cancelOwned(promptId); }
        catch (cancelError) { throw new AggregateError([error, cancelError], 'Image generation and cancellation failed.'); }
      }
      throw error;
    } finally { busy = false; }
  };
}
