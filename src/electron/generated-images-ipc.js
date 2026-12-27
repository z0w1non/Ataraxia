import { isWorkflowId } from '../domain/image-workflow-catalog.js';
import { validateImageEdit, validateImageLora, validateImageControl } from '../domain/comfy-image-workflow.js';
import { validateImageUpscale } from '../domain/image-upscale.js';
import { validateBackgroundRemoval } from '../domain/image-background-removal.js';
import { validateImagePostprocessing } from '../domain/image-postprocessing.js';

const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const modelPattern = /^[a-z][a-z0-9-]{0,63}$/u;
const text = value => typeof value === 'string' && value.length <= 16000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(value);

function validateRequest(input) {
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
  const edit = validateImageEdit(input.edit, input.width, input.height);
  const lora = validateImageLora(input.lora);
  const control = validateImageControl(input.control);
  const postprocess = validateImagePostprocessing(input.postprocess, input);
  if (edit && !input.parentId) throw new TypeError('A reference image is required.');
  return { modelId: input.modelId, prompt: input.prompt, negative: input.negative ?? '',
    width: input.width, height: input.height, steps: input.steps, cfg: input.cfg, seed: input.seed,
    parentId: input.parentId ?? null, ...(input.count ? { count: input.count } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
    ...(input.seriesDenoise !== undefined ? { seriesDenoise: input.seriesDenoise } : {}),
    ...(edit ? { edit } : {}), ...(lora ? { lora } : {}), ...(control ? { control } : {}),
    ...(input.workflowId ? { workflowId: input.workflowId } : {}), ...(postprocess ? { postprocess } : {}) };
}

export function registerGeneratedImagesIpc({ ipcMain, getMainWindow, images, confirmGeneration, chooseExport, chooseReference = async () => null, makeThumbnail = null } = {}) {
  if (![getMainWindow, images?.generate, images?.list, images?.read, images?.exportTo, images?.jobs, images?.retry,
    images?.cancelJob, confirmGeneration, chooseExport, chooseReference]
    .every(port => typeof port === 'function')) throw new TypeError('Generated image IPC ports are required.');
  let active = null;
  const channels = ['generate', 'enqueue', 'upscale', 'remove-background', 'cancel', 'list', 'preview', 'export', 'jobs', 'retry', 'cancel-job', 'import-reference', 'favorite', 'thumbnail'];
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted image sender.');
    return window;
  }
  function id(value) { if (typeof value !== 'string' || !idPattern.test(value)) throw new TypeError('Invalid image ID.'); return value; }
  async function run(window, request, operation) {
    if (active) throw new Error('Image generation is busy.');
    const controller = new AbortController();
    active = controller;
    try {
      if (!await confirmGeneration(window, request)) return { cancelled: true };
      controller.signal.throwIfAborted();
      const result = await operation({ signal: AbortSignal.any([controller.signal, AbortSignal.timeout(1200000)]) });
      return { cancelled: false, result };
    } catch (error) {
      if (controller.signal.aborted) return { cancelled: true };
      throw error;
    } finally { if (active === controller) active = null; }
  }
  ipcMain.handle('ataraxia:generated-images:generate', async (event, input) => {
    const window = trusted(event), request = validateRequest(input);
    return run(window, request, options => images.generate(request, options));
  });
  ipcMain.handle('ataraxia:generated-images:enqueue', async (event, input) => {
    const window = trusted(event), request = validateRequest(input);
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
  ipcMain.handle('ataraxia:generated-images:retry', async (event, jobId) => {
    const window = trusted(event);
    const job = (await images.jobs()).find(item => item.id === id(jobId));
    if (!job || !['failed', 'cancelled', 'interrupted'].includes(job.status)) throw new Error('Image job cannot be retried.');
    const request = job.request.operation === 'upscale' ? validateImageUpscale(job.request)
      : job.request.operation === 'remove-background' ? validateBackgroundRemoval(job.request) : validateRequest(job.request);
    return run(window, request, options => images.retry(jobId, options));
  });
  ipcMain.handle('ataraxia:generated-images:cancel-job', (event, jobId) => {
    trusted(event); return images.cancelJob(id(jobId));
  });
  ipcMain.handle('ataraxia:generated-images:cancel', event => {
    trusted(event); active?.abort(); return Boolean(active);
  });
  ipcMain.handle('ataraxia:generated-images:list', event => { trusted(event); return images.list(); });
  ipcMain.handle('ataraxia:generated-images:favorite', (event, imageId, favorite) => {
    trusted(event);
    if (typeof favorite !== 'boolean' || typeof images.setFavorite !== 'function') throw new TypeError('Invalid favorite request.');
    return images.setFavorite(id(imageId), favorite);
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
