import { randomUUID } from 'node:crypto';
import { createMediaJobQueue } from '../application/media-job-queue.js';
import { createMediaJobStorage } from '../platform/media-job-storage.js';
import { validateImageUpscale } from '../domain/image-upscale.js';
import { validateBackgroundRemoval } from '../domain/image-background-removal.js';
import { validateImagePostprocessing } from '../domain/image-postprocessing.js';

export function createQueuedImageGeneration({ directory, images } = {}) {
  if (['generate', 'list', 'read', 'exportTo'].some(key => typeof images?.[key] !== 'function')) {
    throw new TypeError('Image ports are required.');
  }
  const queue = createMediaJobQueue({ store: createMediaJobStorage({ directory }), createId: randomUUID,
    now: () => new Date().toISOString(), execute: async (request, { signal, checkpoints, checkpoint, reportProgress }) => {
      if (request.operation === 'remove-background') {
        const input = validateBackgroundRemoval(request), saved = checkpoints.background;
        if (saved) {
          const { metadata } = await images.read(saved.id);
          if (saved.kind !== 'image' || metadata.sha256 !== saved.sha256 || metadata.source !== 'background_removed'
              || metadata.parentId !== input.imageId || metadata.backgroundRemoval?.color !== input.color
              || metadata.backgroundRemoval?.tolerance !== input.tolerance) throw new Error('Background checkpoint does not match.');
          return metadata;
        }
        if (typeof images.removeBackground !== 'function') throw new Error('Background removal unavailable.');
        const result = await images.removeBackground(input, { signal });
        await checkpoint('background', { kind: 'image', id: result.id, sha256: result.sha256 });
        await reportProgress(95);
        return result;
      }
      if (request.operation === 'upscale') {
        const input = validateImageUpscale(request), saved = checkpoints.upscale;
        if (saved) {
          const { metadata } = await images.read(saved.id);
          if (saved.kind !== 'image' || metadata.sha256 !== saved.sha256 || metadata.source !== 'upscaled'
              || metadata.parentId !== input.imageId || metadata.upscale?.modelId !== input.modelId
              || metadata.upscale?.scale !== input.scale) throw new Error('Upscale checkpoint does not match.');
          return metadata;
        }
        if (typeof images.upscale !== 'function') throw new Error('Upscale unavailable.');
        const result = await images.upscale(input, { signal });
        await checkpoint('upscale', { kind: 'image', id: result.id, sha256: result.sha256 });
        await reportProgress(95);
        return result;
      }
      const count = request.count ?? 1;
      const postprocess = validateImagePostprocessing(request.postprocess, request);
      if (!Number.isSafeInteger(count) || count < 1 || count > 4
          || (count > 1 && (!Number.isSafeInteger(request.seed + count - 1)))) throw new TypeError('Invalid image count.');
      if (request.seriesDenoise !== undefined && (count < 2 || !Number.isFinite(request.seriesDenoise)
          || request.seriesDenoise <= 0 || request.seriesDenoise > 1
          || (request.workflowId && request.workflowId !== 'standard'))) throw new TypeError('Invalid image series.');
      const results = [];
      for (let index = 0; index < count; index++) {
        signal.throwIfAborted();
        const name = count === 1 ? 'image' : 'image-' + (index + 1);
        const current = count === 1 ? request : { ...request, seed: request.seed + index,
          ...(request.seriesDenoise !== undefined && index > 0 ? { parentId: results.at(-1).id,
            edit: { mode: 'reference', denoise: request.seriesDenoise } } : {}) };
        const saved = checkpoints[name];
        let result;
        if (saved) {
          if (saved.kind !== 'image') throw new Error('Invalid image checkpoint.');
          const { metadata } = await images.read(saved.id);
          if (metadata.sha256 !== saved.sha256 || metadata.modelId !== current.modelId
              || ['prompt', 'negative', 'width', 'height', 'steps', 'cfg', 'seed'].some(key => metadata[key] !== current[key])
              || (metadata.parentId ?? null) !== (current.parentId ?? null)
              || JSON.stringify(metadata.edit ?? null) !== JSON.stringify(current.edit ?? null)
              || (metadata.lora?.id ?? null) !== (current.lora?.id ?? null)
              || (metadata.lora?.strength ?? null) !== (current.lora?.strength ?? null)
              || ['id', 'imageId', 'strength', 'start', 'end'].some(key => (metadata.control?.[key] ?? null) !== (current.control?.[key] ?? null))
              || (current.workflowId && current.workflowId !== 'standard' && metadata.workflow?.id !== current.workflowId)) {
            throw new Error('Image checkpoint does not match the request.');
          }
          result = metadata;
        } else {
          result = await images.generate(current, { signal });
          await checkpoint(name, { kind: 'image', id: result.id, sha256: result.sha256 });
        }
        results.push(result);
        await reportProgress(postprocess ? Math.floor(95 / (1 + Object.keys(postprocess).length))
          : Math.floor(95 * (index + 1) / count));
      }
      if (postprocess) {
        let result = results[0], completed = 1;
        for (const [stage, settings] of Object.entries(postprocess)) {
          signal.throwIfAborted();
          const saved = checkpoints[stage];
          if (saved) {
            const { metadata } = await images.read(saved.id);
            const matches = stage === 'background'
              ? metadata.source === 'background_removed' && metadata.backgroundRemoval?.color === settings.color
                && metadata.backgroundRemoval?.tolerance === settings.tolerance
              : metadata.source === 'upscaled' && metadata.upscale?.modelId === settings.modelId
                && metadata.upscale?.scale === settings.scale;
            if (saved.kind !== 'image' || metadata.sha256 !== saved.sha256 || metadata.parentId !== result.id || !matches) {
              throw new Error('Postprocessing checkpoint does not match.');
            }
            result = metadata;
          } else {
            const operation = stage === 'background' ? images.removeBackground : images.upscale;
            if (typeof operation !== 'function') throw new Error('Postprocessing unavailable.');
            result = await operation({ imageId: result.id, ...settings }, { signal });
            await checkpoint(stage, { kind: 'image', id: result.id, sha256: result.sha256 });
          }
          await reportProgress(Math.floor(95 * ++completed / (1 + Object.keys(postprocess).length)));
        }
        return result;
      }
      return count === 1 ? results[0] : { ...results.at(-1), candidates: results.map(item => item.id) };
    } });
  async function waitFor(job, signal) {
    const cancel = () => { void queue.cancel(job.id).catch(() => {}); };
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel, { once: true });
    try {
      const result = await queue.wait(job.id);
      if (result.status !== 'completed') throw Object.assign(new Error('Image job did not complete.'), {
        code: result.error ?? 'MEDIA_JOB_' + result.status.toUpperCase() });
      return result.result;
    } finally { signal?.removeEventListener('abort', cancel); }
  }
  return Object.freeze({
    enqueue(request) { return queue.enqueue(request, { priority: request.priority ?? 0 }); },
    enqueueUpscale(request) { return queue.enqueue(validateImageUpscale(request)); },
    enqueueBackgroundRemoval(request) { return queue.enqueue(validateBackgroundRemoval(request)); },
    async generate(request, { signal } = {}) {
      signal?.throwIfAborted();
      const job = await queue.enqueue(request, { priority: request.priority ?? 0 });
      return waitFor(job, signal);
    },
    async retry(id, { signal } = {}) {
      signal?.throwIfAborted();
      const job = await queue.retry(id);
      return waitFor(job, signal);
    },
    jobs: () => queue.list(), cancelJob: id => queue.cancel(id), close: () => queue.close(),
    importReference: bytes => images.importReference(bytes),
    setFavorite: (id, favorite) => images.setFavorite(id, favorite),
    list: () => images.list(), read: id => images.read(id), exportTo: (id, destination) => images.exportTo(id, destination)
  });
}
