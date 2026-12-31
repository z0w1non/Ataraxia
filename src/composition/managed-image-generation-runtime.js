import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { validateImageEdit, imageLoras, validateImageControl, validateImageDetailer, validateComfyImageOutput } from '../domain/comfy-image-workflow.js';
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
import { birefnetSha256, validateBackgroundRemoval } from '../domain/image-background-removal.js';
import { isMediaComputeShortage } from '../domain/media-resource-policy.js';
import { composeMediaPrompts } from '../domain/common-media-prompts.js';

async function releaseImageBackend(lease, resourceLease) {
  try { await lease.release(); }
  catch (error) {
    await resourceLease?.release({ restoreAllowed: false });
    throw error;
  }
}

// 確認済みの依頼だけを受け取り、所有バックエンドと検証済みモデルを使用する。
export function createManagedImageGeneration({ directory, catalog, installer, prepareAsset, backendManager, checkCapacity,
  getCommonPrompts = () => ({}),
  authorizeBackend, authorizeOrigin = async () => false, workflowCatalog, resourceCoordinator, gpuLeases, stageCheckpoint, processPorts = {}, fetchImpl, storage, removeBackgroundPixels, applyForegroundMask } = {}) {
  if (!path.isAbsolute(directory ?? '') || ![catalog?.select, catalog?.markUsed, installer?.inspect,
    checkCapacity, authorizeBackend].every(port => typeof port === 'function')) throw new TypeError('Image runtime ports are required.');
  const workspace = path.join(directory, 'comfyui-image-workspace');
  const stage = stageCheckpoint ?? createComfyCheckpointStaging({ prepareWorkspace: createComfyUiWorkspace(workspace) });
  const stageReference = createComfyImageReferenceStage(workspace);
  const images = storage ?? createGeneratedImageStorage({ root: path.join(directory, 'generated-images') });
  const gate = createMediaCapacityGate({ checkCapacity });
  let busy = false;
  async function selectAsset(id, capability, signal, localOnly = false) {
    const select = () => catalog.select({ mode: 'custom', modelId: id, capability, platform: 'win32',
      backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER, vram_bytes: Number.MAX_SAFE_INTEGER });
    let selected = await select();
    if (!localOnly && selected.model?.source_asset_id && selected.requiresAcquisition && typeof prepareAsset === 'function') {
      await prepareAsset(selected.model.source_asset_id, { signal });
      signal?.throwIfAborted();
      selected = await select();
    }
    if (!selected.model?.locations?.[0]?.ref || selected.requiresAcquisition) {
      const label = { 'image-lora': 'image LoRA', 'image-controlnet': 'ControlNet', 'image-upscale': 'upscale model',
        'image-face-detailer': 'face detector' }[capability];
      throw new Error('A verified ' + label + ' is required.');
    }
    return selected.model;
  }
  async function settleOwned(assessment, assess, signal) {
    const ownedShortage = value => value.status === 'insufficient' && Array.isArray(value.checks)
      && value.checks.some(check => ['ram', 'vram'].includes(check.kind) && check.status === 'insufficient')
      && value.checks.every(check => ['ram', 'vram'].includes(check.kind) || check.status === 'available');
    while (gpuLeases && ownedShortage(assessment) && await gpuLeases.waitForRelease({ signal })) assessment = await assess();
    return assessment;
  }
  async function generate(request, { signal, reportStage = async () => {}, localOnly = false } = {}) {
    if (busy && !gpuLeases) throw Object.assign(new Error('Image generation is busy.'), { code: 'MEDIA_BACKEND_BUSY' });
    busy = true;
    let backend, lease, reference, controlReference, resourceLease, gpuLease;
    try {
      signal?.throwIfAborted();
      request = composeMediaPrompts(request, getCommonPrompts('image'));
      if (request?.originSession && !await authorizeOrigin(request.originSession)) throw new Error('Media origin is not authorized.');
      signal?.throwIfAborted();
      await reportStage('preparing');
      validateImageEdit(request?.edit, request?.width, request?.height);
      const requestedLoras = imageLoras(request);
      const requestedControl = validateImageControl(request?.control);
      const requestedDetailer = validateImageDetailer(request?.detailer);
      const workflow = request.workflowId === 'standard' ? null : workflowCatalog
        ? await workflowCatalog.resolve({ id: request.workflowId, version: request.workflowVersion, modelId: request.modelId, edit: request.edit,
          loras: requestedLoras, control: requestedControl }) : null;
      if (request.workflowId && request.workflowId !== 'standard' && !workflow) throw new Error('Unknown workflow.');
      const select = () => catalog.select({ mode: 'custom', modelId: request?.modelId, capability: 'image',
        platform: 'win32', backends: ['comfyui-nvidia'], ram_bytes: Number.MAX_SAFE_INTEGER,
        vram_bytes: Number.MAX_SAFE_INTEGER });
      let selection = await select();
      if (!localOnly && !request.originSession && selection.model?.source_asset_id && selection.requiresAcquisition && typeof prepareAsset === 'function') {
        await prepareAsset(selection.model.source_asset_id, { signal });
        signal?.throwIfAborted();
        selection = await select();
      }
      const model = selection.model, ref = model?.locations?.[0]?.ref;
      if (!model || selection.requiresAcquisition || !ref) throw new Error('A verified image model is required.');
      let diffusionComponents;
      if (model.capabilities?.includes('image-diffusion')) {
        const components = model.imageComponents;
        if (!components) throw new Error('Configure the image diffusion text encoders and VAE in the model catalog.');
        const encoders = [];
        for (const id of components.encoderIds) encoders.push(await selectAsset(id, 'media-encoder', signal, !!request.originSession));
        const vae = await selectAsset(components.vaeId, 'media-vae', signal, !!request.originSession);
        diffusionComponents = { encoders, vae, clipType: components.clipType };
      }
      const loraModels = [];
      for (const selected of requestedLoras) loraModels.push(await selectAsset(selected.id, 'image-lora', signal, !!request.originSession));
      let controlModel, controlImage;
      if (requestedControl) {
        controlModel = await selectAsset(requestedControl.id, 'image-controlnet', signal, !!request.originSession);
        controlImage = await images.read(requestedControl.imageId);
        if (controlImage.metadata.width !== request.width || controlImage.metadata.height !== request.height) {
          throw new TypeError('Control image dimensions must match.');
        }
      }
      const detailerModel = requestedDetailer ? await selectAsset(requestedDetailer.id, 'image-face-detailer', signal, !!request.originSession) : null;
      if (workflow?.assets && ((workflow.assets.loras ?? [])
        .some((asset, index) => asset.sha256 !== loraModels[index]?.sha256)
          || (workflow.assets.control && workflow.assets.control.sha256 !== controlModel?.sha256))) {
        throw new Error('Workflow asset fingerprint mismatch.');
      }
      let installed = await installer.inspect('comfyui-nvidia', { signal });
      if (!localOnly && !request.originSession && !installed && typeof prepareAsset === 'function') {
        await prepareAsset('comfyui-nvidia', { signal });
        signal?.throwIfAborted();
        installed = await installer.inspect('comfyui-nvidia', { signal });
      }
      if (!installed) throw new Error('ComfyUI is not installed.');
      const loraTotal = key => loraModels.reduce((sum, item) => sum + item[key], 0);
      const componentModels = diffusionComponents ? [...diffusionComponents.encoders, diffusionComponents.vae] : [];
      const componentTotal = key => componentModels.reduce((sum, item) => sum + item[key], 0);
      const requirements = { ram_bytes: model.ram_bytes + loraTotal('ram_bytes') + componentTotal('ram_bytes') + (controlModel?.ram_bytes ?? 0) + (detailerModel?.ram_bytes ?? 0),
        vram_bytes: model.vram_bytes + loraTotal('vram_bytes') + componentTotal('vram_bytes') + (controlModel?.vram_bytes ?? 0),
        storage_bytes: model.bytes + loraTotal('bytes') + componentTotal('bytes') + (controlModel?.bytes ?? 0) + (detailerModel?.bytes ?? 0) + 64 * 1024 ** 2, temporary_bytes: 0 };
      const paths = { destination: directory, temporary: directory };
      await reportStage('checking');
      const assess = () => checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      let assessment = await settleOwned(await assess(), assess, signal);
      if (resourceCoordinator && (assessment.status === 'available' || isMediaComputeShortage(assessment))) {
        resourceLease = await resourceCoordinator.acquireMedia({ capacity: assessment.status, assessment, signal, onStage: reportStage });
        if (resourceLease.offloaded) assessment = await checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      }
      if (assessment.status !== 'available' || !/^GPU-[A-Za-z0-9-]+$/u.test(assessment.gpu_ids?.[0] ?? '')) {
        throw Object.assign(new Error('Image capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
      }
      if (gpuLeases) gpuLease = await gpuLeases.acquire({ paths, requirements }, { signal });
      const gpuId = gpuLease?.gpuId ?? assessment.gpu_ids[0];
      await reportStage('preparing');
      const filename = await stage({ ref, sha256: model.sha256, bytes: model.bytes,
        kind: diffusionComponents ? 'diffusion_model' : 'checkpoint' }, { signal });
      let diffusion;
      if (diffusionComponents) {
        const stageComponent = (item, kind) => stage({ ...item.locations[0], sha256: item.sha256, bytes: item.bytes, kind }, { signal });
        const encoders = [];
        for (const encoder of diffusionComponents.encoders) encoders.push(await stageComponent(encoder, 'text_encoder'));
        diffusion = { filename, encoders, vae: await stageComponent(diffusionComponents.vae, 'vae'), clipType: diffusionComponents.clipType };
      }
      let detailer = null;
      if (detailerModel) {
        await stage({ ...detailerModel.locations[0], sha256: detailerModel.sha256, bytes: detailerModel.bytes, kind: 'face_detector' }, { signal });
        detailer = { ...requestedDetailer, sha256: detailerModel.sha256 };
      }
      const loras = [];
      for (const [index, loraModel] of loraModels.entries()) {
        loras.push({ ...requestedLoras[index], sha256: loraModel.sha256,
          filename: await stage({ ...loraModel.locations[0], sha256: loraModel.sha256, bytes: loraModel.bytes, kind: 'lora' }, { signal }) });
      }
      let control = null;
      if (controlModel) {
        const filename = await stage({ ...controlModel.locations[0], sha256: controlModel.sha256, bytes: controlModel.bytes, kind: 'controlnet' }, { signal });
        controlReference = await stageReference(controlImage.bytes, { signal });
        control = { ...requestedControl, sha256: controlModel.sha256, imageSha256: controlImage.metadata.sha256,
          filename, referenceName: controlReference.name };
      }
      await reportStage('starting');
      if (backendManager) {
        lease = await backendManager.acquire(gpuId, { signal, unloadAfter: resourceLease?.offloaded });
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
      const render = createComfyImageRuntime({ resolveModel: async id => id === model.id ? { ...model, ...(diffusion ? { diffusion } : { checkpoint: filename }) } : null,
        planCapacity: async () => ({ paths, requirements: { generation: { ...requirements, storage_bytes: 64 * 1024 ** 2, gpu_id: gpuId } } }),
        checkCapacity, fetchImpl, backendConnection: { ensure: backend.ensure, verifyConnection: backend.verifyConnection }, artifacts: images,
        createId: randomUUID, authorizeOrigin });
      // 生成直前にも同じ GPU の空き容量を照合する。
      const result = await render(request, { signal, referenceName: reference?.name, workflow, loras, control, detailer, reportStage });
      await catalog.markUsed(model.id);
      for (const component of componentModels) await catalog.markUsed(component.id);
      for (const loraModel of loraModels) await catalog.markUsed(loraModel.id);
      if (controlModel) await catalog.markUsed(controlModel.id);
      if (detailerModel) await catalog.markUsed(detailerModel.id);
      return result;
    } finally {
      try {
        try { try { if (reference) await reference.release(); } finally { if (controlReference) await controlReference.release(); } }
        finally {
          try {
            if (lease) await releaseImageBackend(lease, resourceLease);
            else if (backend?.lifecycle) await backend.lifecycle.stop('comfyui-nvidia');
          } finally {
            try { if (gpuLease) await gpuLease.release(); }
            finally {
              try { if (resourceLease?.offloaded && !signal?.aborted) await reportStage('restoring'); }
              finally { if (resourceLease) await resourceLease.release(); }
            }
          }
        }
      }
      finally { busy = false; }
    }
  }
  async function upscale(input, { signal, localOnly = false } = {}) {
    const request = validateImageUpscale(input);
    if (busy && !gpuLeases) throw Object.assign(new Error('Image generation is busy.'), { code: 'MEDIA_BACKEND_BUSY' });
    busy = true;
    let backend, lease, reference, resourceLease, gpuLease;
    try {
      signal?.throwIfAborted();
      const source = await images.read(request.imageId);
      if (source.metadata.width * request.scale > 2048 || source.metadata.height * request.scale > 2048) {
        throw new TypeError('Upscale dimensions exceed the limit.');
      }
      const model = await selectAsset(request.modelId, 'image-upscale', signal, localOnly);
      let installed = await installer.inspect('comfyui-nvidia', { signal });
      if (!localOnly && !installed && typeof prepareAsset === 'function') {
        await prepareAsset('comfyui-nvidia', { signal });
        installed = await installer.inspect('comfyui-nvidia', { signal });
      }
      if (!installed) throw new Error('ComfyUI is not installed.');
      const paths = { destination: directory, temporary: directory };
      const requirements = { ram_bytes: model.ram_bytes, vram_bytes: model.vram_bytes,
        storage_bytes: model.bytes + 64 * 1024 ** 2, temporary_bytes: 0 };
      const assess = () => checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      let assessment = await settleOwned(await assess(), assess, signal);
      if (resourceCoordinator && (assessment.status === 'available' || isMediaComputeShortage(assessment))) {
        resourceLease = await resourceCoordinator.acquireMedia({ capacity: assessment.status, assessment, signal });
        if (resourceLease.offloaded) assessment = await assess();
      }
      if (gpuLeases && assessment.status === 'available') gpuLease = await gpuLeases.acquire({ paths, requirements }, { signal });
      const gpuId = gpuLease?.gpuId ?? assessment.gpu_ids?.[0];
      if (assessment.status !== 'available' || !/^GPU-[A-Za-z0-9-]+$/u.test(gpuId ?? '')) {
        throw Object.assign(new Error('Image capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
      }
      const filename = await stage({ ...model.locations[0], sha256: model.sha256, bytes: model.bytes, kind: 'upscale' }, { signal });
      reference = await stageReference(source.bytes, { signal });
      if (backendManager) {
        lease = await backendManager.acquire(gpuId, { signal, unloadAfter: resourceLease?.offloaded });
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
            if (lease) await releaseImageBackend(lease, resourceLease);
            else if (backend?.lifecycle) await backend.lifecycle.stop('comfyui-nvidia');
          } finally {
            try { if (gpuLease) await gpuLease.release(); }
            finally { if (resourceLease) await resourceLease.release(); }
          }
        }
      } finally { busy = false; }
    }
  }
  async function removeBackground(input, { signal } = {}) {
    const request = validateBackgroundRemoval(input);
    if (typeof images.saveBackgroundRemoved !== 'function') throw new Error('Background removal unavailable.');
    if (request.method === 'birefnet') return removeSemanticBackground(request, { signal });
    if (typeof removeBackgroundPixels !== 'function') throw new Error('Background removal unavailable.');
    signal?.throwIfAborted();
    const source = await images.read(request.imageId);
    const bytes = await removeBackgroundPixels(source.bytes, request, { signal });
    signal?.throwIfAborted();
    return images.saveBackgroundRemoved({ bytes, request }, { signal });
  }
  async function removeSemanticBackground(request, { signal }) {
    if (typeof applyForegroundMask !== 'function') throw new Error('Foreground mask application unavailable.');
    if (busy && !gpuLeases) throw Object.assign(new Error('Image generation is busy.'), { code: 'MEDIA_BACKEND_BUSY' });
    busy = true;
    let backend, lease, reference, resourceLease, gpuLease;
    try {
      signal?.throwIfAborted();
      const source = await images.read(request.imageId);
      const model = await installer.inspect('birefnet', { signal });
      if (!model?.directory) throw Object.assign(new Error('BiRefNet must be installed first.'), { code: 'ASSET_APPROVAL_REQUIRED' });
      const installed = await installer.inspect('comfyui-nvidia', { signal });
      if (!installed) throw new Error('ComfyUI is not installed.');
      const paths = { destination: directory, temporary: directory };
      const requirements = { ram_bytes: 8 * 1024 ** 3, vram_bytes: 4 * 1024 ** 3,
        storage_bytes: 444473596 + 64 * 1024 ** 2, temporary_bytes: 0 };
      const assess = () => checkCapacity({ phase: 'generation', paths, requirements }, { signal });
      let assessment = await settleOwned(await assess(), assess, signal);
      if (resourceCoordinator && (assessment.status === 'available' || isMediaComputeShortage(assessment))) {
        resourceLease = await resourceCoordinator.acquireMedia({ capacity: assessment.status, assessment, signal });
        if (resourceLease.offloaded) assessment = await assess();
      }
      if (gpuLeases && assessment.status === 'available') gpuLease = await gpuLeases.acquire({ paths, requirements }, { signal });
      const gpuId = gpuLease?.gpuId ?? assessment.gpu_ids?.[0];
      if (assessment.status !== 'available' || !/^GPU-[A-Za-z0-9-]+$/u.test(gpuId ?? '')) {
        throw Object.assign(new Error('Image capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
      }
      const filename = await stage({ ref: path.join(model.directory, 'birefnet.safetensors'),
        sha256: birefnetSha256, bytes: 444473596, kind: 'background_removal' }, { signal });
      reference = await stageReference(source.bytes, { signal });
      if (backendManager) {
        lease = await backendManager.acquire(gpuId, { signal, unloadAfter: resourceLease?.offloaded });
        backend = { ensure: async () => lease.connection, verifyConnection: lease.verifyConnection };
      } else {
        backend = createComfyUiRuntime({ installer: { inspect: async () => installed }, workspace,
          authorize: authorizeBackend, processPorts: { ...processPorts, gpuId } });
      }
      const port = createComfyImageHttpPort({ ...backend, fetchImpl });
      const connection = await port.ensure({ signal }), prefix = 'ataraxia-' + randomUUID();
      let promptId, finished = false;
      try {
        promptId = await port.submitBackground(connection, { filename, referenceName: reference.name, outputPrefix: prefix }, { signal });
        const output = await port.wait(connection, promptId, { signal });
        finished = true;
        const mask = await port.read(connection, validateComfyImageOutput(output, prefix), { signal });
        const bytes = await applyForegroundMask(source.bytes, mask, { signal });
        signal?.throwIfAborted();
        return await images.saveBackgroundRemoved({ bytes, request }, { signal });
      } catch (error) {
        if (promptId && !finished) {
          try { await port.cancelOwned(promptId); }
          catch (cancelError) { throw new AggregateError([error, cancelError], 'Background cancellation failed.'); }
        }
        throw error;
      }
    } finally {
      try {
        try { if (reference) await reference.release(); }
        finally {
          try {
            if (lease) await releaseImageBackend(lease, resourceLease);
            else if (backend?.lifecycle) await backend.lifecycle.stop('comfyui-nvidia');
          } finally {
            try { if (gpuLease) await gpuLease.release(); }
            finally { if (resourceLease) await resourceLease.release(); }
          }
        }
      } finally { busy = false; }
    }
  }
  return Object.freeze({ generate, upscale, removeBackground, list: options => images.list(options), read: id => images.read(id),
    isRevoked: id => images.isRevoked(id),
    revoke: id => images.revoke(id),
    setFavorite: (id, favorite) => images.setFavorite(id, favorite),
    importReference: bytes => images.importReference(bytes),
    exportTo: (id, destination) => images.exportTo(id, destination) });
}
