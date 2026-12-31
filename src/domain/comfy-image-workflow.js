import { matchesComposedPrompts } from './common-media-prompts.js';

const boundedText = value => typeof value === 'string' && value.length <= 16000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(value);

// 保存記録と依頼の一致を再開時と品質評価時で共通に検査する。
export function matchesImageGenerationRequest(metadata, request) {
  if (!metadata || !request) return false;
  return metadata.modelId === request.modelId
    && ['width', 'height', 'steps', 'cfg', 'seed'].every(key => metadata[key] === request[key])
    && matchesComposedPrompts(metadata, request)
    && (!request.sampling || (metadata.sampling?.sampler === request.sampling.sampler
      && metadata.sampling?.scheduler === request.sampling.scheduler))
    && (metadata.parentId ?? null) === (request.parentId ?? null)
    && JSON.stringify(metadata.edit ?? null) === JSON.stringify(request.edit ?? null)
    && JSON.stringify(imageLoras(metadata)) === JSON.stringify(imageLoras(request))
    && ['id', 'confidence', 'denoise'].every(key => (metadata.detailer?.[key] ?? null) === (request.detailer?.[key] ?? null))
    && ['id', 'imageId', 'strength', 'start', 'end'].every(key => (metadata.control?.[key] ?? null) === (request.control?.[key] ?? null))
    && JSON.stringify(metadata.originSession ?? null) === JSON.stringify(request.originSession ?? null)
    && (!request.workflowId || request.workflowId === 'standard' || metadata.workflow?.id === request.workflowId)
    && (request.workflowVersion === undefined || metadata.workflow?.version === request.workflowVersion);
}
export function validateImageLora(value) {
  if (value == null) return null;
  if (typeof value.id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(value.id)
      || !Number.isFinite(value.strength) || value.strength < -2 || value.strength > 2) throw new TypeError('Invalid image LoRA.');
  return { id: value.id, strength: value.strength };
}

export function imageLoras(value = {}) {
  if (Object.hasOwn(value, 'lora')) throw new TypeError('Use the LoRA list.');
  if (value.loras !== undefined && !Array.isArray(value.loras)) throw new TypeError('Invalid LoRA list.');
  return (value.loras ?? []).map(item => {
    const selected = validateImageLora(item);
    if (!selected) throw new TypeError('Invalid image LoRA.');
    return selected;
  });
}
export function validateImageDetailer(value) {
  if (value == null) return null;
  if (typeof value.id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(value.id)
      || !Number.isFinite(value.confidence) || value.confidence < 0.1 || value.confidence > 1
      || !Number.isFinite(value.denoise) || value.denoise < 0.01 || value.denoise > 1) {
    throw new TypeError('Invalid image detailer.');
  }
  return { id: value.id, confidence: value.confidence, denoise: value.denoise };
}
export function validateImageControl(value) {
  if (value == null) return null;
  if (typeof value.id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(value.id)
      || typeof value.imageId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(value.imageId)
      || !Number.isFinite(value.strength) || value.strength < 0 || value.strength > 2
      || !Number.isFinite(value.start) || !Number.isFinite(value.end) || value.start < 0 || value.end > 1
      || value.start >= value.end) throw new TypeError('Invalid image control.');
  return { id: value.id, imageId: value.imageId, strength: value.strength, start: value.start, end: value.end };
}
export function validateImageEdit(edit, width, height) {
  if (edit == null) return null;
  if (!['reference', 'region', 'outpaint'].includes(edit.mode) || !Number.isFinite(edit.denoise)
      || edit.denoise <= 0 || edit.denoise > 1) throw new TypeError('Invalid image edit.');
  if (edit.mode === 'reference') return { mode: 'reference', denoise: edit.denoise };
  if (edit.mode === 'outpaint') {
    const { left, top, right, bottom } = edit.padding ?? {};
    if (![left, top, right, bottom].every(n => Number.isSafeInteger(n) && n >= 0 && n % 8 === 0)
        || left + right + top + bottom === 0 || left + right >= width || top + bottom >= height) {
      throw new TypeError('Invalid image padding.');
    }
    return { mode: 'outpaint', denoise: edit.denoise, padding: { left, top, right, bottom } };
  }
  const { x, y, width: w, height: h } = edit.region ?? {};
  if (![x, y, w, h].every(n => Number.isSafeInteger(n) && n >= 0 && n % 8 === 0)
      || w < 8 || h < 8 || x + w > width || y + h > height) throw new TypeError('Invalid image region.');
  return { mode: 'region', denoise: edit.denoise, region: { x, y, width: w, height: h } };
}
export function createComfyImageWorkflow(request, { checkpoint, diffusion, outputPrefix, referenceName, loras = [], control, detailer } = {}) {
  const modelFile = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,160}\.safetensors$/u.test(value);
  if (diffusion && (!modelFile(diffusion.filename) || !modelFile(diffusion.vae)
      || !Array.isArray(diffusion.encoders) || !diffusion.encoders.every(modelFile)
      || !(diffusion.encoders.length === 1 ? ['stable_diffusion'] : diffusion.encoders.length === 2 ? ['sdxl', 'sd3', 'flux'] : []).includes(diffusion.clipType))) {
    throw new TypeError('Invalid image diffusion components.');
  }
  if (!request || !boundedText(request.prompt) || !request.prompt.trim() || !boundedText(request.negative ?? '')
      || !Number.isSafeInteger(request.width) || !Number.isSafeInteger(request.height)
      || request.width < 64 || request.height < 64 || request.width > 2048 || request.height > 2048
      || request.width % 8 || request.height % 8 || !Number.isSafeInteger(request.seed) || request.seed < 0
      || !Number.isSafeInteger(request.steps) || request.steps < 1 || request.steps > 100
      || !Number.isFinite(request.cfg) || request.cfg < 0 || request.cfg > 30
      || (!diffusion && !modelFile(checkpoint))
      || typeof outputPrefix !== 'string' || !/^ataraxia-[a-f0-9-]{16,64}$/u.test(outputPrefix)) {
    throw new TypeError('Invalid image workflow parameters.');
  }
  const node = (class_type, inputs) => ({ class_type, inputs });
  const edit = validateImageEdit(request.edit, request.width, request.height);
  if (edit && !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(referenceName ?? '')) throw new TypeError('Invalid image reference.');
  const graph = {
    '1': node('CheckpointLoaderSimple', { ckpt_name: checkpoint }),
    '2': node('CLIPTextEncode', { text: request.prompt, clip: ['1', 1] }),
    '3': node('CLIPTextEncode', { text: request.negative ?? '', clip: ['1', 1] }),
    '4': node('EmptyLatentImage', { width: request.width, height: request.height, batch_size: 1 }),
    '5': node('KSampler', { model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0],
      seed: request.seed, steps: request.steps, cfg: request.cfg, sampler_name: 'euler', scheduler: 'normal', denoise: 1 }),
    '6': node('VAEDecode', { samples: ['5', 0], vae: ['1', 2] }),
    '7': node('SaveImage', { images: ['6', 0], filename_prefix: outputPrefix })
  };
  if (edit) {
    graph['8'] = node('LoadImage', { image: referenceName });
    graph['4'] = node('VAEEncode', { pixels: ['8', 0], vae: ['1', 2] });
    graph['5'].inputs.denoise = edit.denoise;
    if (edit.mode === 'outpaint') {
      graph['9'] = node('ImagePadForOutpaint', { image: ['8', 0], ...edit.padding, feathering: 0 });
      graph['4'] = node('VAEEncodeForInpaint', { pixels: ['9', 0], vae: ['1', 2], mask: ['9', 1], grow_mask_by: 0 });
      graph['10'] = node('ImageCompositeMasked', { destination: ['9', 0], source: ['6', 0], mask: ['9', 1], x: 0, y: 0, resize_source: false });
      graph['7'].inputs.images = ['10', 0];
    }
    if (edit.mode === 'region') {
      const r = edit.region;
      graph['9'] = node('SolidMask', { value: 0, width: request.width, height: request.height });
      graph['10'] = node('SolidMask', { value: 1, width: r.width, height: r.height });
      graph['11'] = node('MaskComposite', { destination: ['9', 0], source: ['10', 0], x: r.x, y: r.y, operation: 'add' });
      graph['4'] = node('VAEEncodeForInpaint', { pixels: ['8', 0], vae: ['1', 2], mask: ['11', 0], grow_mask_by: 0 });
      graph['12'] = node('ImageCompositeMasked', { destination: ['8', 0], source: ['6', 0], mask: ['11', 0], x: 0, y: 0, resize_source: false });
      graph['7'].inputs.images = ['12', 0];
    }
  }
  const requestedLoras = imageLoras(request);
  const verifiedLoras = loras;
  if (verifiedLoras.length !== requestedLoras.length) throw new TypeError('Verified LoRAs are required.');
  let previousLora = '1';
  for (const [index, asset] of verifiedLoras.entries()) {
    const selected = validateImageLora(asset), id = index === 0 ? '20' : String(1000 + index);
    if (!selected || selected.id !== requestedLoras[index].id || selected.strength !== requestedLoras[index].strength
        || !/^[a-f0-9]{64}\.safetensors$/u.test(asset.filename ?? '')) throw new TypeError('Invalid LoRA file.');
    graph[id] = node('LoraLoader', { model: [previousLora, 0], clip: [previousLora, 1], lora_name: asset.filename,
      strength_model: selected.strength, strength_clip: selected.strength });
    previousLora = id;
  }
  if (verifiedLoras.length) {
    graph['2'].inputs.clip = graph['3'].inputs.clip = [previousLora, 1];
    graph['5'].inputs.model = [previousLora, 0];
  }
  if (control) {
    const selected = validateImageControl(control);
    if (!/^[a-f0-9]{64}\.safetensors$/u.test(control.filename ?? '')
        || !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(control.referenceName ?? '')) throw new TypeError('Invalid control assets.');
    graph['21'] = node('LoadImage', { image: control.referenceName });
    graph['22'] = node('ControlNetLoader', { control_net_name: control.filename });
    graph['23'] = node('ControlNetApplyAdvanced', { positive: ['2', 0], negative: ['3', 0], control_net: ['22', 0],
      image: ['21', 0], strength: selected.strength, start_percent: selected.start, end_percent: selected.end });
    graph['5'].inputs.positive = ['23', 0]; graph['5'].inputs.negative = ['23', 1];
  } else if (request.control) throw new TypeError('Verified control assets are required.');
  if (detailer) {
    const selected = validateImageDetailer(detailer);
    if (!/^[a-f0-9]{64}$/u.test(detailer.sha256 ?? '')) throw new TypeError('Invalid detector fingerprint.');
    graph['30'] = node('AtaraxiaFaceMask', { image: ['6', 0], model_sha256: detailer.sha256, confidence: selected.confidence });
    graph['31'] = node('VAEEncode', { pixels: ['6', 0], vae: ['1', 2] });
    graph['32'] = node('SetLatentNoiseMask', { samples: ['31', 0], mask: ['30', 0] });
    graph['33'] = node('KSampler', { ...graph['5'].inputs, latent_image: ['32', 0], denoise: selected.denoise });
    graph['34'] = node('VAEDecode', { samples: ['33', 0], vae: ['1', 2] });
    graph['35'] = node('ImageCompositeMasked', { destination: ['6', 0], source: ['34', 0], mask: ['30', 0], x: 0, y: 0, resize_source: false });
    graph['7'].inputs.images = ['35', 0];
  } else if (request.detailer) throw new TypeError('A verified face detector is required.');
  if (diffusion) {
    graph['1'] = node('UNETLoader', { unet_name: diffusion.filename, weight_dtype: 'default' });
    graph['40'] = diffusion.encoders.length === 1
      ? node('CLIPLoader', { clip_name: diffusion.encoders[0], type: diffusion.clipType, device: 'default' })
      : node('DualCLIPLoader', { clip_name1: diffusion.encoders[0], clip_name2: diffusion.encoders[1], type: diffusion.clipType, device: 'default' });
    graph['41'] = node('VAELoader', { vae_name: diffusion.vae });
    for (const item of Object.values(graph)) for (const [key, value] of Object.entries(item.inputs)) {
      if (Array.isArray(value) && value[0] === '1' && value[1] === 1) item.inputs[key] = ['40', 0];
      if (Array.isArray(value) && value[0] === '1' && value[1] === 2) item.inputs[key] = ['41', 0];
    }
    if (['sd3', 'flux'].includes(diffusion.clipType) && !edit) {
      graph['4'] = node('EmptySD3LatentImage', { width: request.width, height: request.height, batch_size: 1 });
    }
    if (diffusion.clipType === 'flux') {
      graph['42'] = node('FluxGuidance', { conditioning: graph['5'].inputs.positive, guidance: request.cfg });
      graph['5'].inputs.positive = ['42', 0];
      graph['5'].inputs.cfg = 1;
    }
  }
  return graph;
}

export function validateComfyImageOutput(value, prefix) {
  if (!value || value.type !== 'output' || value.subfolder !== '' || typeof value.filename !== 'string'
      || !value.filename.startsWith(prefix + '_') || !/^[a-zA-Z0-9_-]+\.png$/u.test(value.filename)) {
    throw new TypeError('Invalid generated image reference.');
  }
  return { filename: value.filename, subfolder: '', type: 'output' };
}
