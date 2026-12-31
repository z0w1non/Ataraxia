import { isWorkflowId, validateSampling } from '../domain/image-workflow-catalog.js';
import { resolveMediaQualityResourceLimit } from '../domain/media-quality.js';
import { validateImageEdit, imageLoras, validateImageControl, validateImageDetailer } from '../domain/comfy-image-workflow.js';
import { validateImageUpscale } from '../domain/image-upscale.js';
import { validateBackgroundRemoval } from '../domain/image-background-removal.js';
import { validateImagePostprocessing } from '../domain/image-postprocessing.js';
import { validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { compareImageLineage } from '../application/image-lineage-comparison.js';
import { validatePromptPolicy } from '../domain/common-media-prompts.js';

const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const modelPattern = /^[a-z][a-z0-9-]{0,63}$/u;
const text = value => typeof value === 'string' && value.length <= 16000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(value);

export function validateGeneratedImageRequest(input) {
  if (!input || typeof input.modelId !== 'string' || !modelPattern.test(input.modelId) || !text(input.prompt) || !input.prompt.trim()
      || !text(input.negative ?? '') || ![input.width, input.height].every(n => Number.isSafeInteger(n) && n >= 64 && n <= 2048 && n % 8 === 0)
      || !Number.isSafeInteger(input.steps) || input.steps < 1 || input.steps > 100
      || !Number.isFinite(input.cfg) || input.cfg < 0 || input.cfg > 30
      || !Number.isSafeInteger(input.seed) || input.seed < 0
      || (input.count !== undefined && (!Number.isSafeInteger(input.count) || input.count < 1 || input.count > 4
        || !Number.isSafeInteger(input.seed + input.count - 1)))
      || (input.priority !== undefined && (!Number.isSafeInteger(input.priority) || Math.abs(input.priority) > 100))
      || (input.seriesDenoise !== undefined && ((input.count ?? 1) < 2 || !Number.isFinite(input.seriesDenoise)
        || input.seriesDenoise <= 0 || input.seriesDenoise > 1 || (input.workflowId && input.workflowId !== 'standard')))
      || (input.parentId != null && !idPattern.test(input.parentId))) {
    throw new TypeError('Invalid image request.');
  }
  if (input.workflowId !== undefined && input.workflowId !== 'standard' && !isWorkflowId(input.workflowId)) throw new TypeError('Invalid workflow ID.');
  if (input.workflowVersion !== undefined && (!isWorkflowId(input.workflowId)
      || !Number.isSafeInteger(input.workflowVersion) || input.workflowVersion < 1)) throw new TypeError('Invalid workflow version.');
  const edit = validateImageEdit(input.edit, input.width, input.height);
  const loras = imageLoras(input);
  const control = validateImageControl(input.control);
  const detailer = validateImageDetailer(input.detailer);
  const postprocess = validateImagePostprocessing(input.postprocess, input);
  const originSession = validateMediaOriginSession(input.originSession);
  const sampling = input.sampling === undefined ? undefined : validateSampling(input.sampling);
  if (edit && !input.parentId) throw new TypeError('A reference image is required.');
  const promptPolicy = validatePromptPolicy(input.promptPolicy);
  return { modelId: input.modelId, prompt: input.prompt, negative: input.negative ?? '', ...(promptPolicy ? { promptPolicy } : {}),
    width: input.width, height: input.height, steps: input.steps, cfg: input.cfg, seed: input.seed,
    parentId: input.parentId ?? null, ...(originSession ? { originSession } : {}), ...(input.count ? { count: input.count } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
    ...(input.seriesDenoise !== undefined ? { seriesDenoise: input.seriesDenoise } : {}),
    ...(edit ? { edit } : {}), ...(sampling ? { sampling } : {}), ...(loras.length ? { loras } : {}),
    ...(control ? { control } : {}), ...(detailer ? { detailer } : {}),
    ...(input.workflowId ? { workflowId: input.workflowId } : {}),
    ...(input.workflowVersion !== undefined ? { workflowVersion: input.workflowVersion } : {}), ...(postprocess ? { postprocess } : {}) };
}

export function registerGeneratedImagesIpc({ ipcMain, getMainWindow, images, qualityGenerate = null, compareImages = null, confirmGeneration, chooseExport, chooseReference = async () => null, makeThumbnail = null, attachImage = null, confirmRevoke = async () => false, authorizeOrigin = async () => false } = {}) {
  if (![getMainWindow, images?.generate, images?.list, images?.read, images?.exportTo, images?.jobs, images?.retry,
    images?.cancelJob, confirmGeneration, chooseExport, chooseReference]
    .every(port => typeof port === 'function')) throw new TypeError('Generated image IPC ports are required.');
  let active = null;
  let activeOperationId = null;
  const channels = ['generate', 'generate-scene', 'cancel-scene', 'quality', 'compare', 'enqueue', 'upscale', 'remove-background', 'cancel', 'list', 'preview', 'export', 'jobs', 'retry', 'cancel-job', 'import-reference', 'favorite', 'revoke', 'thumbnail', 'attach', 'goal-read', 'goal-save', 'goal-reconcile', 'goal-dispatch'];
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted image sender.');
    return window;
  }
  function id(value) { if (typeof value !== 'string' || !idPattern.test(value)) throw new TypeError('Invalid image ID.'); return value; }
  async function run(window, request, operation, operationId = null) {
    if (active) throw new Error('Image generation is busy.');
    const controller = new AbortController();
    active = controller;
    activeOperationId = operationId;
    try {
      if (request.originSession && !await authorizeOrigin(request.originSession)) throw new Error('Media origin is not authorized.');
      controller.signal.throwIfAborted();
      if (!await confirmGeneration(window, request)) return { cancelled: true };
      controller.signal.throwIfAborted();
      const result = await operation({ signal: AbortSignal.any([controller.signal, AbortSignal.timeout(1200000)]) });
      return { cancelled: false, result };
    } catch (error) {
      if (controller.signal.aborted) return { cancelled: true };
      throw error;
    } finally { if (active === controller) { active = null; activeOperationId = null; } }
  }
  ipcMain.handle('ataraxia:generated-images:generate', async (event, input) => {
    const window = trusted(event), request = validateGeneratedImageRequest(input);
    return run(window, request, options => images.generate(request, options));
  });
  ipcMain.handle('ataraxia:generated-images:generate-scene', async (event, input) => {
    const window = trusted(event), operationId = id(input?.id), request = validateGeneratedImageRequest(input?.request);
    if ((request.count ?? 1) !== 1 || request.edit || request.control || request.postprocess || request.seriesDenoise !== undefined || request.parentId) {
      throw new TypeError('A storyboard scene requires a single text-to-image request.');
    }
    return run(window, request, options => images.generate(request, options), operationId);
  });
  ipcMain.handle('ataraxia:generated-images:cancel-scene', (event, operationId) => {
    trusted(event);
    if (id(operationId) !== activeOperationId) return false;
    active?.abort(); return Boolean(active);
  });
  ipcMain.handle('ataraxia:generated-images:quality', async (event, input) => {
    const window = trusted(event), request = validateGeneratedImageRequest(input?.request);
    const { maxAttempts, maxElapsedMs, maxResourceUnits } = input?.policy ?? {};
    if (typeof qualityGenerate !== 'function' || (request.count ?? 1) !== 1 || request.postprocess
        || request.seriesDenoise !== undefined || !Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 4
        || !Number.isSafeInteger(maxElapsedMs) || maxElapsedMs < 1000 || maxElapsedMs > 1200000) {
      throw new TypeError('Invalid image quality budget.');
    }
    const policy = { maxAttempts, maxElapsedMs, maxResourceUnits: resolveMediaQualityResourceLimit(maxResourceUnits,
      request.width * request.height * request.steps * maxAttempts) };
    return run(window, { ...request, operation: 'quality', policy }, options => qualityGenerate(request, policy, options));
  });
  ipcMain.handle('ataraxia:generated-images:compare', async (event, imageId) => {
    const window = trusted(event), candidateId = id(imageId);
    if (typeof compareImages !== 'function') throw new Error('Image comparison unavailable.');
    const { metadata } = await images.read(candidateId);
    if (id(metadata.parentId) === candidateId) throw new TypeError('Invalid image reference.');
    return run(window, { operation: 'compare' }, options => compareImageLineage(candidateId, {
      readImage: (imageId, settings) => images.read(imageId, settings), compareImages, validateId: id
    }, { signal: AbortSignal.any([options.signal, AbortSignal.timeout(120000)]) }));
  });
  ipcMain.handle('ataraxia:generated-images:enqueue', async (event, input) => {
    const window = trusted(event), request = validateGeneratedImageRequest(input);
    if (typeof images.enqueue !== 'function') throw new Error('Image queue unavailable.');
    return run(window, request, () => images.enqueue(request));
  });
  ipcMain.handle('ataraxia:generated-images:upscale', async (event, input) => {
    const window = trusted(event), request = validateImageUpscale(input);
    if (typeof images.enqueueUpscale !== 'function') throw new Error('Image upscale unavailable.');
    return run(window, request, () => images.enqueueUpscale(request));
  });
  ipcMain.handle('ataraxia:generated-images:remove-background', async (event, input) => {
    const window = trusted(event), request = validateBackgroundRemoval(input);
    if (typeof images.enqueueBackgroundRemoval !== 'function') throw new Error('Background removal unavailable.');
    return run(window, request, () => images.enqueueBackgroundRemoval(request));
  });
  ipcMain.handle('ataraxia:generated-images:jobs', event => { trusted(event); return images.jobs(); });
  ipcMain.handle('ataraxia:generated-images:goal-read', event => { trusted(event); return images.goal.read(); });
  ipcMain.handle('ataraxia:generated-images:goal-save', async (event, input) => {
    trusted(event);
    if (!input || Object.keys(input).some(key => !['plan', 'revision'].includes(key))) throw new TypeError('Invalid media goal.');
    if (!Array.isArray(input.plan?.items) || input.plan.items.length > 1000) throw new TypeError('Invalid image goal.');
    const plan = structuredClone(input.plan);
    for (const item of plan.items) {
      if (item.kind !== 'image') throw new TypeError('Invalid image goal kind.');
      item.request = validateGeneratedImageRequest(item.request);
      if ((item.request.count ?? 1) !== 1 || item.request.postprocess || item.request.seriesDenoise !== undefined) {
        throw new TypeError('Image goal items must produce one image.');
      }
      if (item.request.originSession && !await authorizeOrigin(item.request.originSession)) throw new Error('Media origin is not authorized.');
    }
    return images.goal.save(plan, input.revision);
  });
  ipcMain.handle('ataraxia:generated-images:goal-reconcile', (event, plan) => {
    trusted(event); return images.goal.reconcile(plan);
  });
  ipcMain.handle('ataraxia:generated-images:goal-dispatch', async (event, input) => {
    const window = trusted(event), state = await images.goal.read();
    if (!input || !state || input.revision !== state.revision) throw new Error('Image goal revision changed.');
    const item = state.plan.items.find(entry => entry.id === input.itemId);
    if (!item || item.kind !== 'image') throw new TypeError('Invalid image goal item.');
    const request = validateGeneratedImageRequest(item.request);
    return run(window, request, options => images.goal.dispatch(item.id, state.revision, options));
  });
  ipcMain.handle('ataraxia:generated-images:retry', async (event, jobId) => {
    const window = trusted(event);
    const job = (await images.jobs()).find(item => item.id === id(jobId));
    if (!job || !['failed', 'cancelled', 'interrupted'].includes(job.status)) throw new Error('Image job cannot be retried.');
    const request = job.request.operation === 'upscale' ? validateImageUpscale(job.request)
      : job.request.operation === 'remove-background' ? validateBackgroundRemoval(job.request) : validateGeneratedImageRequest(job.request);
    return run(window, request, options => images.retry(jobId, options));
  });
  ipcMain.handle('ataraxia:generated-images:cancel-job', (event, jobId) => {
    trusted(event); return images.cancelJob(id(jobId));
  });
  ipcMain.handle('ataraxia:generated-images:cancel', event => {
    trusted(event); active?.abort(); return Boolean(active);
  });
  ipcMain.handle('ataraxia:generated-images:list', (event, offset) => {
    trusted(event);
    return offset === undefined ? images.list() : images.list({ offset, withNextOffset: true });
  });
  ipcMain.handle('ataraxia:generated-images:favorite', (event, imageId, favorite) => {
    trusted(event);
    if (typeof favorite !== 'boolean' || typeof images.setFavorite !== 'function') throw new TypeError('Invalid favorite request.');
    return images.setFavorite(id(imageId), favorite);
  });
  ipcMain.handle('ataraxia:generated-images:revoke', async (event, imageId) => {
    const window = trusted(event); id(imageId);
    if (typeof images.revoke !== 'function' || !await confirmRevoke(window)) return false;
    await images.revoke(imageId); return true;
  });
  ipcMain.handle('ataraxia:generated-images:import-reference', async event => {
    const window = trusted(event);
    const bytes = await chooseReference(window);
    if (!bytes) return { cancelled: true };
    if (typeof images.importReference !== 'function') throw new Error('Reference import unavailable.');
    return { cancelled: false, result: await images.importReference(bytes) };
  });
  ipcMain.handle('ataraxia:generated-images:preview', async (event, imageId) => {
    trusted(event);
    const { metadata, bytes } = await images.read(id(imageId));
    return { metadata, data: 'data:image/png;base64,' + bytes.toString('base64') };
  });
  ipcMain.handle('ataraxia:generated-images:attach', (event, projectName, sessionId, imageId) => {
    trusted(event);
    if (typeof attachImage !== 'function') throw new Error('Image attachment unavailable.');
    return attachImage({ projectName, sessionId, imageId: id(imageId) });
  });
  ipcMain.handle('ataraxia:generated-images:thumbnail', async (event, imageId) => {
    trusted(event);
    if (typeof makeThumbnail !== 'function') throw new Error('Image thumbnail unavailable.');
    const { bytes } = await images.read(id(imageId));
    return makeThumbnail(bytes);
  });
  ipcMain.handle('ataraxia:generated-images:export', async (event, imageId) => {
    const window = trusted(event);
    id(imageId);
    const destination = await chooseExport(window, imageId);
    if (!destination) return false;
    await images.exportTo(imageId, destination);
    return true;
  });
  return () => {
    active?.abort();
    for (const channel of channels) ipcMain.removeHandler('ataraxia:generated-images:' + channel);
  };
}
