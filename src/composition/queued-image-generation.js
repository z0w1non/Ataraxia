import { randomUUID } from 'node:crypto';
import { createMediaJobQueue } from '../application/media-job-queue.js';
import { createMediaJobStorage } from '../platform/media-job-storage.js';
import { createMediaGoalStorage } from '../platform/media-goal-storage.js';
import { createMediaGoalReconciliation } from '../application/media-goal-reconciliation.js';
import { validateImageUpscale } from '../domain/image-upscale.js';
import { birefnetSha256, validateBackgroundRemoval } from '../domain/image-background-removal.js';
import { validateImagePostprocessing } from '../domain/image-postprocessing.js';
import { matchesImageGenerationRequest } from '../domain/comfy-image-workflow.js';

export function createQueuedImageGeneration({ directory, images, concurrency = 1, onCompleted } = {}) {
  if (['generate', 'list', 'read', 'exportTo'].some(key => typeof images?.[key] !== 'function')) {
    throw new TypeError('Image ports are required.');
  }
  const stageListeners = new Map();
  const queue = createMediaJobQueue({ store: createMediaJobStorage({ directory }), createId: randomUUID, concurrency, onCompleted,
    now: () => new Date().toISOString(), execute: async (request, { signal, jobId, checkpoints, checkpoint, reportProgress: persistProgress, reportStage: persistStage }) => {
      const reportProgress = async percent => {
        await persistProgress(percent);
      };
      const reportStage = async (stage, progress) => {
        await persistStage(stage);
        stageListeners.get(jobId)?.(stage, progress);
      };
      await reportStage('preparing');
      if (request.operation === 'remove-background') {
        await reportStage('postprocessing');
        const input = validateBackgroundRemoval(request), saved = checkpoints.background;
        if (saved) {
          const { metadata } = await images.read(saved.id);
          if (saved.kind !== 'image' || metadata.sha256 !== saved.sha256 || metadata.source !== 'background_removed'
              || metadata.parentId !== input.imageId || (input.method === 'birefnet'
                ? metadata.backgroundRemoval?.method !== 'birefnet' || metadata.backgroundRemoval?.modelSha256 !== birefnetSha256
                : metadata.backgroundRemoval?.method !== undefined || metadata.backgroundRemoval?.color !== input.color
                  || metadata.backgroundRemoval?.tolerance !== input.tolerance)) throw new Error('Background checkpoint does not match.');
          return metadata;
        }
        if (typeof images.removeBackground !== 'function') throw new Error('Background removal unavailable.');
        const result = await images.removeBackground(input, { signal });
        await checkpoint('background', { kind: 'image', id: result.id, sha256: result.sha256 });
        await reportProgress(95);
        return result;
      }
      if (request.operation === 'upscale') {
        await reportStage('postprocessing');
        const input = validateImageUpscale(request), saved = checkpoints.upscale;
        if (saved) {
          const { metadata } = await images.read(saved.id);
          if (saved.kind !== 'image' || metadata.sha256 !== saved.sha256 || metadata.source !== 'upscaled'
              || metadata.parentId !== input.imageId || metadata.upscale?.modelId !== input.modelId
              || metadata.upscale?.scale !== input.scale) throw new Error('Upscale checkpoint does not match.');
          return metadata;
        }
        if (typeof images.upscale !== 'function') throw new Error('Upscale unavailable.');
        const result = await images.upscale(input, { signal, localOnly: request.localOnly === true });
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
          if (metadata.sha256 !== saved.sha256 || !matchesImageGenerationRequest(metadata, current)) {
            throw new Error('Image checkpoint does not match the request.');
          }
          result = metadata;
        } else {
          result = await images.generate(current, { signal, reportStage });
          await checkpoint(name, { kind: 'image', id: result.id, sha256: result.sha256 });
        }
        results.push(result);
        await reportProgress(postprocess ? Math.floor(95 / (1 + Object.keys(postprocess).length))
          : Math.floor(95 * (index + 1) / count));
      }
      if (postprocess) {
        await reportStage('postprocessing');
        let result = results[0], completed = 1;
        for (const [stage, settings] of Object.entries(postprocess)) {
          signal.throwIfAborted();
          const saved = checkpoints[stage];
          if (saved) {
            const { metadata } = await images.read(saved.id);
            const matches = stage === 'background'
              ? metadata.source === 'background_removed' && (settings.method === 'birefnet'
                ? metadata.backgroundRemoval?.method === 'birefnet' && metadata.backgroundRemoval?.modelSha256 === birefnetSha256
                : metadata.backgroundRemoval?.method === undefined && metadata.backgroundRemoval?.color === settings.color
                  && metadata.backgroundRemoval?.tolerance === settings.tolerance)
              : metadata.source === 'upscaled' && metadata.upscale?.modelId === settings.modelId
                && metadata.upscale?.scale === settings.scale;
            if (saved.kind !== 'image' || metadata.sha256 !== saved.sha256 || metadata.parentId !== result.id || !matches) {
              throw new Error('Postprocessing checkpoint does not match.');
            }
            result = metadata;
          } else {
            const operation = stage === 'background' ? images.removeBackground : images.upscale;
            if (typeof operation !== 'function') throw new Error('Postprocessing unavailable.');
            result = await operation({ imageId: result.id, ...settings }, { signal, localOnly: !!request.originSession });
            await checkpoint(stage, { kind: 'image', id: result.id, sha256: result.sha256 });
          }
          await reportProgress(Math.floor(95 * ++completed / (1 + Object.keys(postprocess).length)));
        }
        return result;
      }
      return count === 1 ? results[0] : { ...results.at(-1), candidates: results.map(item => item.id) };
    } });
  const goalStore = createMediaGoalStorage({ directory });
  const reconcileGoal = createMediaGoalReconciliation({ listJobs: () => queue.list(),
    async readArtifact(reference, options) {
      if (reference.kind !== 'image') throw new Error('Unsupported media goal kind.');
      const { metadata } = await images.read(reference.id, options);
      return { kind: 'image', id: metadata.id, sha256: metadata.sha256 };
    } });
  async function waitFor(job, signal) {
    const cancel = () => { void queue.cancel(job.id).catch(() => {}); };
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel, { once: true });
    try {
      const result = await queue.wait(job.id);
      if (result.status !== 'completed') throw Object.assign(new Error('Image job did not complete.'), {
        code: result.error ?? 'MEDIA_JOB_' + result.status.toUpperCase(), ...(result.failureReason ? { reason: result.failureReason } : {}) });
      return result.result;
    } finally { signal?.removeEventListener('abort', cancel); }
  }
  async function publicJob(job) {
    if (!job || typeof images.isRevoked !== 'function') return job;
    const ids = new Set([job.request?.parentId, job.request?.imageId, job.request?.control?.imageId,
      job.result?.id, ...(job.result?.candidates ?? []),
      ...Object.values(job.checkpoints ?? {}).map(value => value?.id)].filter(Boolean));
    for (const id of ids) {
      if (await images.isRevoked(id)) {
        const { request: _request, result: _result, checkpoints: _checkpoints, ...status } = job;
        return status;
      }
    }
    return job;
  }
  async function checkGoalAccess(plan) {
    if (!plan || !Array.isArray(plan.items) || plan.items.some(item => item.kind !== 'image')) throw new TypeError('Invalid image goal.');
    const jobs = await queue.list();
    for (const item of plan.items) {
      if (item.jobId) {
        const job = jobs.find(entry => entry.id === item.jobId);
        if (job && !(await publicJob(job))?.request) throw new Error('Image goal reference is unavailable.');
      }
      for (const id of [item.request?.parentId, item.request?.imageId, item.request?.control?.imageId].filter(Boolean)) {
        if (typeof images.isRevoked === 'function' && await images.isRevoked(id)) throw new Error('Image goal reference is unavailable.');
      }
    }
  }
  return Object.freeze({
    goal: Object.freeze({ async read() {
      const saved = await goalStore.read();
      if (saved) await checkGoalAccess(saved.plan);
      return saved;
    }, async save(plan, revision) {
      await checkGoalAccess(plan);
      return goalStore.save(plan, revision);
    },
      async dispatch(itemId, revision, { signal } = {}) {
        signal?.throwIfAborted();
        const saved = await goalStore.read();
        if (!saved || saved.revision !== revision) throw new Error('Image goal revision changed.');
        await checkGoalAccess(saved.plan);
        const result = await reconcileGoal(saved.plan, { signal });
        const item = saved.plan.items.find(entry => entry.id === itemId);
        if (!item || !result.ready.includes(itemId)) throw new Error('Image goal item is not ready.');
        const jobId = randomUUID(), plan = structuredClone(saved.plan);
        plan.items.find(entry => entry.id === itemId).jobId = jobId;
        // 先に予約を保存する。中断時は未確認として残し、自動再発行しない。
        signal?.throwIfAborted();
        const state = await goalStore.save(plan, revision);
        signal?.throwIfAborted();
        const job = await queue.enqueue(item.request, { id: jobId, priority: item.request.priority ?? 0 });
        return { state, job };
      },
      async reconcile(plan, options) {
        if (plan?.items?.some(item => item.kind !== 'image')) throw new TypeError('This queue supports image goals only.');
        return reconcileGoal(plan, options);
      } }),
    enqueue(request) { return queue.enqueue(request, { priority: request.priority ?? 0 }); },
    enqueueUpscale(request) { return queue.enqueue(validateImageUpscale(request)); },
    enqueueBackgroundRemoval(request) { return queue.enqueue(validateBackgroundRemoval(request)); },
    async generate(request, { signal, onStage } = {}) {
      signal?.throwIfAborted();
      const id = randomUUID();
      if (onStage) stageListeners.set(id, onStage);
      try {
        const job = await queue.enqueue(request, { id, priority: request.priority ?? 0 });
        return await waitFor(job, signal);
      } finally { stageListeners.delete(id); }
    },
    async upscale(request, { signal } = {}) {
      signal?.throwIfAborted();
      return waitFor(await queue.enqueue({ ...validateImageUpscale(request), localOnly: true }), signal);
    },
    async removeBackground(request, { signal } = {}) {
      signal?.throwIfAborted();
      return waitFor(await queue.enqueue(validateBackgroundRemoval(request)), signal);
    },
    async retry(id, { signal } = {}) {
      signal?.throwIfAborted();
      const job = await queue.retry(id);
      return waitFor(job, signal);
    },
    jobs: async () => Promise.all((await queue.list()).map(publicJob)),
    cancelJob: async id => publicJob(await queue.cancel(id)), close: () => queue.close(),
    importReference: bytes => images.importReference(bytes),
    setFavorite: (id, favorite) => images.setFavorite(id, favorite),
    revoke: id => images.revoke(id),
    list: options => images.list(options), read: id => images.read(id), exportTo: (id, destination) => images.exportTo(id, destination)
  });
}
