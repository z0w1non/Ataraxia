import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { validateImageEdit, validateImageLora, validateImageControl } from '../domain/comfy-image-workflow.js';
import { createMediaCapacityGate } from '../application/managed-asset-installation.js';
import { createComfyImageRuntime } from './comfy-image-runtime.js';
import { createComfyUiRuntime } from './comfyui-runtime.js';
import { createComfyUiWorkspace } from '../platform/comfyui-workspace.js';
import { createComfyCheckpointStaging } from '../platform/comfyui-checkpoint-staging.js';
import { createComfyImageReferenceStage } from '../platform/comfy-image-reference-stage.js';
import { createGeneratedImageStorage } from '../platform/generated-image-storage.js';
import { validateImageUpscale } from '../domain/image-upscale.js';
import { createComfyImageUpscaling } from '../application/comfy-image-upscaling.js';
import { createComfyImageHttpPort } from '../platform/comfy-image-http-port.js';
import { validateGeneratedPng } from '../platform/validate-generated-png.js';
import { validateBackgroundRemoval } from '../domain/image-background-removal.js';

// 確認済みの依頼だけを受け取り、所有バックエンドと検証済みモデルを使用する。
export function createManagedImageGeneration({ directory, catalog, installer, prepareAsset, backendManager, checkCapacity,
  authorizeBackend, workflowCatalog, resourceCoordinator, processPorts = {}, fetchImpl, storage, removeBackgroundPixels } = {}) {
  if (!path.isAbsolute(directory ?? '') || ![catalog?.select, catalog?.markUsed, installer?.inspect,
    checkCapacity, authorizeBackend].every(port => typeof port === 'function')) throw new TypeError('Image runtime ports are required.');
  const workspace = path.join(directory, 'comfyui-image-workspace');
  const stage = createComfyCheckpointStaging({ prepareWorkspace: createComfyUiWorkspace(workspace) });
  const stageReference = createComfyImageReferenceStage(workspace);
  const images = storage ?? createGeneratedImageStorage({ root: path.join(directory, 'generated-images') });
  const gate = createMediaCapacityGate({ checkCapacity });
  let busy = false;
  async function generate(request, { signal } = {}) {
    if (busy) throw Object.assign(new Error('Image generation is busy.'), { code: 'MEDIA_BACKEND_BUSY' });
    busy = true;
    let backend, lease, reference, controlReference, resourceLease;
    try {
      signal?.throwIfAborted();
      validateImageEdit(request?.edit, request?.width, request?.height);
      const requestedLora = validateImageLora(request?.lora);
      const requestedControl = validateImageControl(request?.control);
      const workflow = request.workflowId === 'standard' ? null : workflowCatalog
        ? await workflowCatalog.resolve({ id: request.workflowId, modelId: request.modelId, edit: request.edit,
          lora: requestedLora, control: requestedControl }) : null;
      if (request.workflowId && request.workflowId !== 'standard' && !workflow) throw new Error('Unknown workflow.');
      const select = () => catalog.select({ mode: 'custom', modelId: request?.modelId, capability: 'image',
        platform: 'win32', backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER,
        vram_bytes: Number.MAX_SAFE_INTEGER });
      let selection = await select();
      if (selection.model?.source_asset_id && selection.requiresAcquisition && typeof prepareAsset === 'function') {
        await prepareAsset(selection.model.source_asset_id, { signal });
        signal?.throwIfAborted();
        selection = await select();
      }
      const model = selection.model, ref = model?.locations?.[0]?.ref;
      if (!model || selection.requiresAcquisition || !ref) throw new Error('A verified image model is required.');
      let loraModel;
      if (requestedLora) {
        const selected = await catalog.select({ mode: 'custom', modelId: requestedLora.id, capability: 'image-lora',
          platform: 'win32', backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
        loraModel = selected.model;
        if (!loraModel || selected.requiresAcquisition || !loraModel.locations?.[0]?.ref) throw new Error('A verified image LoRA is required.');
      }
      let controlModel, controlImage;
      if (requestedControl) {
        const selected = await catalog.select({ mode: 'custom', modelId: requestedControl.id, capability: 'image-controlnet',
          platform: 'win32', backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
        controlModel = selected.model;
        if (!controlModel || selected.requiresAcquisition || !controlModel.locations?.[0]?.ref) throw new Error('A verified ControlNet is required.');
        controlImage = await images.read(requestedControl.imageId);
        if (controlImage.metadata.width !== request.width || controlImage.metadata.height !== request.height) {
          throw new TypeError('Control image dimensions must match.');
        }
      }
      if (workflow?.assets && ((workflow.assets.lora && workflow.assets.lora.sha256 !== loraModel?.sha256)
          || (workflow.assets.control && workflow.assets.control.sha256 !== controlModel?.sha256))) {
        throw new Error('Workflow asset fingerprint mismatch.');
      }
      let installed = await installer.inspect('comfyui-nvidia', { signal });
      if (!installed && typeof prepareAsset === 'function') {
        await prepareAsset('comfyui-nvidia', { signal });
        signal?.throwIfAborted();
        installed = await installer.inspect('comfyui-nvidia', { signal });
      }
      if (!installed) throw new Error('ComfyUI is not installed.');
      const requirements = { ram_bytes: model.ram_bytes + (loraModel?.ram_bytes ?? 0) + (controlModel?.ram_bytes ?? 0),
        vram_bytes: model.vram_bytes + (loraModel?.vram_bytes ?? 0) + (controlModel?.vram_bytes ?? 0),
        storage_bytes: model.bytes + (loraModel?.bytes ?? 0) + (controlModel?.bytes ?? 0) + 64 * 1024 ** 2, temporary_bytes: 0 };
      const paths = { destination: directory, temporary: directory };
      let assessment = await checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      const gpuOnlyShortage = assessment.status === 'insufficient' && Array.isArray(assessment.checks)
        && assessment.checks.some(check => check.kind === 'vram' && check.status === 'insufficient')
        && assessment.checks.every(check => check.kind === 'vram' || check.status === 'available');
      if (resourceCoordinator && (assessment.status === 'available' || gpuOnlyShortage)) {
        resourceLease = await resourceCoordinator.acquireMedia({ capacity: assessment.status, signal });
        if (resourceLease.offloaded) assessment = await checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      }
      if (assessment.status !== 'available' || !/^GPU-[A-Za-z0-9-]+$/u.test(assessment.gpu_ids?.[0] ?? '')) {
        throw Object.assign(new Error('Image capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
      }
      const gpuId = assessment.gpu_ids[0];
      const checkpoint = await stage({ ref, sha256: model.sha256, bytes: model.bytes }, { signal });
      const lora = loraModel ? { ...requestedLora, sha256: loraModel.sha256,
        filename: await stage({ ...loraModel.locations[0], sha256: loraModel.sha256, bytes: loraModel.bytes, kind: 'lora' }, { signal }) } : null;
      let control = null;
      if (controlModel) {
        const filename = await stage({ ...controlModel.locations[0], sha256: controlModel.sha256, bytes: controlModel.bytes, kind: 'controlnet' }, { signal });
        controlReference = await stageReference(controlImage.bytes, { signal });
        control = { ...requestedControl, sha256: controlModel.sha256, imageSha256: controlImage.metadata.sha256,
          filename, referenceName: controlReference.name };
      }
      if (backendManager) {
        lease = await backendManager.acquire(gpuId, { signal });
        backend = { ensure: async () => lease.connection, verifyConnection: lease.verifyConnection };
      } else {
        backend = createComfyUiRuntime({ installer: { inspect: async () => installed }, workspace,
          authorize: authorizeBackend, processPorts: { ...processPorts, gpuId } });
      }
      if (request.edit) {
        const source = await images.read(request.parentId);
        const padding = request.edit.mode === 'outpaint' ? request.edit.padding : { left: 0, right: 0, top: 0, bottom: 0 };
        if (source.metadata.width + padding.left + padding.right !== request.width
            || source.metadata.height + padding.top + padding.bottom !== request.height) throw new TypeError('Reference dimensions must match.');
        reference = await stageReference(source.bytes, { signal });
      }
      const render = createComfyImageRuntime({ resolveModel: async id => id === model.id ? { ...model, checkpoint } : null,
        planCapacity: async () => ({ paths, requirements: { generation: { ...requirements, storage_bytes: 64 * 1024 ** 2, gpu_id: gpuId } } }),
        checkCapacity, fetchImpl, backendConnection: { ensure: backend.ensure, verifyConnection: backend.verifyConnection }, artifacts: images,
        createId: randomUUID });
      // 生成直前にも同じ GPU の空き容量を照合する。
      const result = await render(request, { signal, referenceName: reference?.name, workflow, lora, control });
      await catalog.markUsed(model.id);
      if (loraModel) await catalog.markUsed(loraModel.id);
      if (controlModel) await catalog.markUsed(controlModel.id);
      return result;
    } finally {
      try {
        try { try { if (reference) await reference.release(); } finally { if (controlReference) await controlReference.release(); } }
        finally {
          try {
            if (lease) await lease.release();
            else if (backend?.lifecycle) await backend.lifecycle.stop('comfyui-nvidia');
          } finally { if (resourceLease) await resourceLease.release(); }
        }
      }
      finally { busy = false; }
    }
  }
  async function upscale(input, { signal } = {}) {
    const request = validateImageUpscale(input);
    if (busy) throw Object.assign(new Error('Image generation is busy.'), { code: 'MEDIA_BACKEND_BUSY' });
    busy = true;
    let backend, lease, reference, resourceLease;
    try {
      signal?.throwIfAborted();
      const source = await images.read(request.imageId);
      if (source.metadata.width * request.scale > 2048 || source.metadata.height * request.scale > 2048) {
        throw new TypeError('Upscale dimensions exceed the limit.');
      }
      const selection = await catalog.select({ mode: 'custom', modelId: request.modelId, capability: 'image-upscale',
        platform: 'win32', backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
      const model = selection.model;
      if (!model?.locations?.[0]?.ref || selection.requiresAcquisition) throw new Error('A verified upscale model is required.');
      let installed = await installer.inspect('comfyui-nvidia', { signal });
      if (!installed && typeof prepareAsset === 'function') {
        await prepareAsset('comfyui-nvidia', { signal });
        installed = await installer.inspect('comfyui-nvidia', { signal });
      }
      if (!installed) throw new Error('ComfyUI is not installed.');
      const paths = { destination: directory, temporary: directory };
      const requirements = { ram_bytes: model.ram_bytes, vram_bytes: model.vram_bytes,
        storage_bytes: model.bytes + 64 * 1024 ** 2, temporary_bytes: 0 };
      const assess = () => checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      let assessment = await assess();
      const gpuOnlyShortage = assessment.status === 'insufficient' && Array.isArray(assessment.checks)
        && assessment.checks.some(check => check.kind === 'vram' && check.status === 'insufficient')
        && assessment.checks.every(check => check.kind === 'vram' || check.status === 'available');
      if (resourceCoordinator && (assessment.status === 'available' || gpuOnlyShortage)) {
        resourceLease = await resourceCoordinator.acquireMedia({ capacity: assessment.status, signal });
        if (resourceLease.offloaded) assessment = await assess();
      }
      const gpuId = assessment.gpu_ids?.[0];
      if (assessment.status !== 'available' || !/^GPU-[A-Za-z0-9-]+$/u.test(gpuId ?? '')) {
        throw Object.assign(new Error('Image capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
      }
      const filename = await stage({ ...model.locations[0], sha256: model.sha256, bytes: model.bytes, kind: 'upscale' }, { signal });
      reference = await stageReference(source.bytes, { signal });
      if (backendManager) {
        lease = await backendManager.acquire(gpuId, { signal });
        backend = { ensure: async () => lease.connection, verifyConnection: lease.verifyConnection };
      } else {
        backend = createComfyUiRuntime({ installer: { inspect: async () => installed }, workspace,
          authorize: authorizeBackend, processPorts: { ...processPorts, gpuId } });
      }
      const render = createComfyImageUpscaling({ backend: createComfyImageHttpPort({ ...backend, fetchImpl }),
        validateImage: validateGeneratedPng, artifacts: images, createId: randomUUID });
      const result = await render(request, { source, filename, referenceName: reference.name, model, signal });
      await catalog.markUsed(model.id);
      return result;
    } finally {
      try {
        try { if (reference) await reference.release(); }
        finally {
          try {
            if (lease) await lease.release();
            else if (backend?.lifecycle) await backend.lifecycle.stop('comfyui-nvidia');
          } finally { if (resourceLease) await resourceLease.release(); }
        }
      } finally { busy = false; }
    }
  }
  async function removeBackground(input, { signal } = {}) {
    const request = validateBackgroundRemoval(input);
    if (typeof removeBackgroundPixels !== 'function' || typeof images.saveBackgroundRemoved !== 'function') throw new Error('Background removal unavailable.');
    signal?.throwIfAborted();
    const source = await images.read(request.imageId);
    const bytes = await removeBackgroundPixels(source.bytes, request, { signal });
    signal?.throwIfAborted();
    return images.saveBackgroundRemoved({ bytes, request }, { signal });
  }
  return Object.freeze({ generate, upscale, removeBackground, list: () => images.list(), read: id => images.read(id),
    setFavorite: (id, favorite) => images.setFavorite(id, favorite),
    importReference: bytes => images.importReference(bytes),
    exportTo: (id, destination) => images.exportTo(id, destination) });
}
