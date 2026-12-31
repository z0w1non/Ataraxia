import { validateSampling } from '../domain/image-workflow-catalog.js';
import { createComfyImageWorkflow, imageLoras, validateComfyImageOutput } from '../domain/comfy-image-workflow.js';

export function createComfyImageGeneration({ resolveModel, planCapacity, executePhase, backend, artifacts, createId, validateImage,
  authorizeOrigin = async () => false } = {}) {
  if (![resolveModel, planCapacity, executePhase, createId, validateImage].every(port => typeof port === 'function')
      || ['ensure', 'submit', 'wait', 'read', 'cancelOwned'].some(key => typeof backend?.[key] !== 'function')
      || typeof artifacts?.save !== 'function') throw new TypeError('Image generation ports are required.');
  let busy = false;
  return async function generate(request, { signal, referenceName, workflow, loras = [], control, detailer, reportStage = async () => {} } = {}) {
    if (busy) throw Object.assign(new Error('Image backend is busy.'), { code: 'MEDIA_BACKEND_BUSY' });
    busy = true;
    let promptId, finished = false;
    try {
      signal?.throwIfAborted();
      const checkOrigin = async () => {
        if (request?.originSession && !await authorizeOrigin(request.originSession)) throw new Error('Media origin is not authorized.');
        signal?.throwIfAborted();
      };
      await checkOrigin();
      const model = await resolveModel(request?.modelId);
      if (!model || !/^[a-f0-9]{64}$/u.test(model.sha256)) throw new TypeError('A verified image model is required.');
      const prefix = 'ataraxia-' + createId();
      const verifiedLoras = loras, requestedLoras = imageLoras(request);
      if (verifiedLoras.length !== requestedLoras.length || verifiedLoras.some((asset, index) =>
        asset.id !== requestedLoras[index].id || asset.strength !== requestedLoras[index].strength || !/^[a-f0-9]{64}$/u.test(asset.sha256))) {
        throw new TypeError('LoRA selection mismatch.');
      }
      if (control && (['id', 'imageId', 'strength', 'start', 'end'].some(key => request.control?.[key] !== control[key])
          || !/^[a-f0-9]{64}$/u.test(control.sha256) || !/^[a-f0-9]{64}$/u.test(control.imageSha256))) throw new TypeError('Control selection mismatch.');
      if (detailer && ['id', 'confidence', 'denoise'].some(key => request.detailer?.[key] !== detailer[key])) {
        throw new TypeError('Detailer selection mismatch.');
      }
      const workflowGraph = createComfyImageWorkflow(request, { checkpoint: model.checkpoint, diffusion: model.diffusion,
        outputPrefix: prefix, referenceName, loras: verifiedLoras, control, detailer });
      if (workflow) {
        if (workflow.mode !== (request.edit?.mode ?? 'text')) throw new TypeError('Workflow mode mismatch.');
        const workflowLoras = workflow.assets?.loras ?? [];
        if (workflow.assets && (workflowLoras.length !== verifiedLoras.length || Boolean(workflow.assets.control) !== Boolean(control)
            || workflowLoras.some((asset, index) => asset.sha256 !== verifiedLoras[index]?.sha256 || asset.strength !== verifiedLoras[index]?.strength)
            || (control && (workflow.assets.control.sha256 !== control.sha256
              || ['strength', 'start', 'end'].some(key => workflow.assets.control[key] !== control[key]))))) {
          throw new TypeError('Workflow assets mismatch.');
        }
        const sampling = validateSampling(workflow.sampling);
        Object.assign(workflowGraph['5'].inputs, { sampler_name: sampling.sampler, scheduler: sampling.scheduler });
      } else if (request.sampling) {
        const sampling = validateSampling(request.sampling);
        Object.assign(workflowGraph['5'].inputs, { sampler_name: sampling.sampler, scheduler: sampling.scheduler });
      }
      const plan = await planCapacity({ model, width: request.width, height: request.height }, { signal });
      return await executePhase({ phase: 'generation', plan, operation: async () => {
        signal?.throwIfAborted();
        const connection = await backend.ensure({ signal });
        signal?.throwIfAborted();
        await reportStage('generating');
        promptId = await backend.submit(connection, workflowGraph, { signal, trackProgress: true });
        const result = await backend.wait(connection, promptId, { signal, onProgress: percent => reportStage('generating', percent) });
        finished = true;
        const reference = validateComfyImageOutput(result, prefix);
        const bytes = await backend.read(connection, reference, { signal });
        signal?.throwIfAborted();
        const image = await validateImage(bytes);
        if (image.format !== 'png' || image.width !== request.width || image.height !== request.height) {
          throw new Error('Generated image dimensions or format are invalid.');
        }
        await reportStage('saving');
        await checkOrigin();
        return artifacts.save({ bytes, format: 'png', width: request.width, height: request.height,
          modelId: model.id, modelSha256: model.sha256, ...(model.version ? { modelVersion: model.version } : {}), seed: request.seed,
          prompt: request.prompt, negative: request.negative ?? '', ...(request.promptComposition ? { promptComposition: request.promptComposition } : {}),
          steps: request.steps, cfg: request.cfg,
          sampling: { sampler: workflowGraph['5'].inputs.sampler_name, scheduler: workflowGraph['5'].inputs.scheduler },
          parentId: request.parentId ?? null, edit: request.edit ?? null, originSession: request.originSession ?? null,
          loras: verifiedLoras.map(({ id, sha256, strength }) => ({ id, sha256, strength })),
          control: control ? { id: control.id, imageId: control.imageId, strength: control.strength, start: control.start,
            end: control.end, sha256: control.sha256, imageSha256: control.imageSha256 } : null,
          detailer: detailer ?? null,
          workflow: workflow ? { id: workflow.id, version: workflow.version } : null }, { signal });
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
