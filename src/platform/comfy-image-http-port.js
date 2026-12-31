import { setTimeout as delay } from 'node:timers/promises';
import { validateComfyImageOutput } from '../domain/comfy-image-workflow.js';
import { createComfyUpscaleWorkflow } from '../domain/image-upscale.js';
import { createComfyBackgroundWorkflow } from '../domain/image-background-removal.js';
import { createComfyLtxWorkflow } from '../domain/comfy-video-workflow.js';
import { createComfyWanVideoWorkflow } from '../domain/comfy-wan-video-workflow.js';
import { createComfyWanA14BWorkflow } from '../domain/comfy-wan-a14b-workflow.js';
import { createComfyLipSyncWorkflow } from '../domain/comfy-lip-sync-workflow.js';
import { isDeepStrictEqual } from 'node:util';
import { openComfyProgressSocket } from './comfy-progress-socket.js';

const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const classes = new Set(['CheckpointLoaderSimple', 'CLIPTextEncode', 'EmptyLatentImage', 'KSampler', 'VAEDecode', 'SaveImage',
  'LoadImage', 'VAEEncode', 'VAEEncodeForInpaint', 'SolidMask', 'MaskComposite', 'ImageCompositeMasked', 'ImagePadForOutpaint',
  'LoraLoader', 'ControlNetLoader', 'ControlNetApplyAdvanced', 'AtaraxiaFaceMask', 'SetLatentNoiseMask',
  'UNETLoader', 'CLIPLoader', 'DualCLIPLoader', 'VAELoader', 'EmptySD3LatentImage', 'FluxGuidance']);
export function createComfyImageHttpPort({ ensure, verifyConnection, fetchImpl = globalThis.fetch, wait = delay,
  timeoutMs = 600000, openProgress = fetchImpl === globalThis.fetch ? openComfyProgressSocket : async () => null } = {}) {
  if (![ensure, verifyConnection, fetchImpl, wait].every(port => typeof port === 'function')
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 1800000) throw new TypeError('Invalid ComfyUI ports.');
  const owned = new Map(), progressSockets = new Map();
  async function request(connection, route, { body, signal, binary = false } = {}) {
    const port = connection?.port;
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535 || await verifyConnection(connection) !== true) {
      throw new Error('ComfyUI listener ownership is unverified.');
    }
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(15000);
    const response = await fetchImpl('http://127.0.0.1:' + port + route, {
      method: body === undefined ? 'GET' : 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store',
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout
    });
    if (!response.ok) { await response.body?.cancel(); throw new Error('ComfyUI request failed.'); }
    const limit = binary ? 64 * 1024 ** 2 : 4 * 1024 ** 2;
    const declared = response.headers.get('content-length');
    if (declared && (!/^\d+$/u.test(declared) || Number(declared) > limit)) {
      await response.body?.cancel(); throw new Error('ComfyUI response exceeds the limit.');
    }
    const reader = response.body?.getReader();
    if (!reader) {
      if (!binary && body !== undefined) return {};
      throw new Error('ComfyUI response is empty.');
    }
    const chunks = []; let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) throw new Error('ComfyUI response exceeds the limit.');
        chunks.push(Buffer.from(value));
      }
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
    const bytes = Buffer.concat(chunks);
    return binary ? bytes : bytes.length ? JSON.parse(bytes.toString('utf8')) : {};
  }
  function requireOwned(id, connection) {
    if (!idPattern.test(id) || !owned.has(id) || owned.get(id) !== connection) throw new Error('Unknown ComfyUI prompt.');
  }
  async function cancelOwned(id) {
    const connection = owned.get(id);
    requireOwned(id, connection);
    try {
      await request(connection, '/queue', { body: { delete: [id] } });
      await request(connection, '/interrupt', { body: { prompt_id: id } });
      owned.delete(id);
    } finally { progressSockets.get(id)?.close(); progressSockets.delete(id); }
  }
  async function submitGraph(connection, workflow, signal, trackProgress = false) {
    let socket;
    if (trackProgress && Number.isSafeInteger(connection?.port) && await verifyConnection(connection) === true) {
      socket = await openProgress(connection.port, { signal });
    }
    let result;
    try { result = await request(connection, '/prompt', { body: { prompt: workflow, ...(socket ? { client_id: socket.clientId } : {}) }, signal }); }
    catch (error) { socket?.close(); throw error; }
    if (!idPattern.test(result.prompt_id) || owned.has(result.prompt_id)) { socket?.close(); throw new Error('ComfyUI rejected the workflow.'); }
    owned.set(result.prompt_id, connection);
    if (socket) progressSockets.set(result.prompt_id, socket);
    if (result.node_errors && Object.keys(result.node_errors).length) {
      await cancelOwned(result.prompt_id);
      throw new Error('ComfyUI rejected part of the workflow.');
    }
    return result.prompt_id;
  }
  async function history(connection, id, signal, onProgress) {
    requireOwned(id, connection);
    const deadline = Date.now() + timeoutMs;
    let previous;
    try {
      while (Date.now() < deadline) {
        signal?.throwIfAborted();
        const percent = progressSockets.get(id)?.get(id);
        if (percent !== undefined && percent !== previous) { await onProgress?.(percent); previous = percent; }
        const result = (await request(connection, '/history/' + id, { signal }))[id];
        if (result?.status?.status_str === 'error') throw Object.assign(new Error('ComfyUI generation failed.'), { code: 'MEDIA_BACKEND_FAILED' });
        if (result?.status?.completed === true) return result;
        await wait(Math.min(1000, Math.max(1, deadline - Date.now())), undefined, { signal });
      }
      throw Object.assign(new Error('ComfyUI generation timed out.'), { code: 'MEDIA_BACKEND_TIMEOUT' });
    } finally { progressSockets.get(id)?.close(); progressSockets.delete(id); }
  }
  return Object.freeze({ ensure,
    async unload(connection) {
      if ([...owned.values()].includes(connection)) throw new Error('ComfyUI has active prompts.');
      await request(connection, '/free', { body: { unload_models: true, free_memory: true } });
      // ComfyUI は解放要求をワーカー側で処理するため、完了を待つ。
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        const stats = await request(connection, '/system_stats');
        if (Array.isArray(stats.devices) && stats.devices.length
            && stats.devices.every(device => Number.isFinite(device.torch_vram_total) && device.torch_vram_total <= 512 * 1024 ** 2)) return;
        await wait(500);
      }
      throw new Error('ComfyUI memory release was not confirmed.');
    },
    async submit(connection, workflow, { signal, trackProgress = false } = {}) {
      let upscale = false;
      if (workflow?.['2']?.class_type === 'UpscaleModelLoader') {
        const expected = createComfyUpscaleWorkflow({ filename: workflow['2'].inputs?.model_name,
          referenceName: workflow['1']?.inputs?.image, outputPrefix: workflow['7']?.inputs?.filename_prefix,
          width: workflow['4']?.inputs?.width, height: workflow['4']?.inputs?.height });
        upscale = isDeepStrictEqual(workflow, expected);
      }
      if (!upscale && (!workflow || Object.keys(workflow).length < 7 || Object.keys(workflow).length > 30 || Object.values(workflow).some(node => !classes.has(node?.class_type)))) {
        throw new TypeError('Unsupported ComfyUI workflow.');
      }
      return submitGraph(connection, workflow, signal, trackProgress);
    },
    async wait(connection, id, { signal, onProgress } = {}) {
      const result = await history(connection, id, signal, onProgress), images = result.outputs?.['7']?.images;
      if (!Array.isArray(images) || images.length !== 1) throw new Error('ComfyUI output is invalid.');
      owned.delete(id); return images[0];
    },
    async submitBackground(connection, assets, { signal } = {}) {
      return submitGraph(connection, createComfyBackgroundWorkflow(assets), signal);
    },
    async submitVideo(connection, request, assets, { signal, trackProgress = false } = {}) {
      return submitGraph(connection, assets.audioName ? createComfyLipSyncWorkflow(request, assets)
        : request.modelId === 'wan22-a14b' ? createComfyWanA14BWorkflow(request, assets.wanA14b)
        : request.modelId === 'wan22-ti2v-5b' ? createComfyWanVideoWorkflow(request, assets)
          : createComfyLtxWorkflow(request, assets), signal, trackProgress);
    },
    async waitVideo(connection, id, { frames, prefix, signal, onProgress } = {}) {
      if (!Number.isSafeInteger(frames) || frames < 9 || frames > 97 || !/^ataraxia-[a-f0-9-]{36}$/u.test(prefix ?? '')) {
        throw new TypeError('Invalid video output request.');
      }
      const result = await history(connection, id, signal, onProgress), images = result.outputs?.['7']?.images;
      if (!Array.isArray(images) || images.length !== frames) throw new Error('ComfyUI video frame count is invalid.');
      const references = images.map(image => validateComfyImageOutput(image, prefix));
      if (new Set(references.map(image => image.filename)).size !== frames) throw new Error('Duplicate video frames.');
      owned.delete(id); return references;
    },
    async read(connection, reference, { signal } = {}) {
      const prefix = /^ataraxia-[a-f0-9-]{16,64}/u.exec(reference?.filename ?? '')?.[0];
      const valid = validateComfyImageOutput(reference, prefix ?? '');
      if (!prefix) throw new TypeError('Invalid image reference.');
      const query = new URLSearchParams(valid);
      return request(connection, '/view?' + query, { signal, binary: true });
    },
    cancelOwned
  });
}
