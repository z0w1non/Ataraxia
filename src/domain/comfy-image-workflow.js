const boundedText = value => typeof value === 'string' && value.length <= 16000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(value);

// 保存記録と依頼の一致を再開時と品質評価時で共通に検査する。
export function matchesImageGenerationRequest(metadata, request) {
  if (!metadata || !request) return false;
  return metadata.modelId === request.modelId
    && ['prompt', 'width', 'height', 'steps', 'cfg', 'seed'].every(key => metadata[key] === request[key])
    && (metadata.negative ?? '') === (request.negative ?? '')
    && (metadata.parentId ?? null) === (request.parentId ?? null)
    && JSON.stringify(metadata.edit ?? null) === JSON.stringify(request.edit ?? null)
    && ['id', 'strength'].every(key => (metadata.lora?.[key] ?? null) === (request.lora?.[key] ?? null))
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
export function createComfyImageWorkflow(request, { checkpoint, outputPrefix, referenceName, lora, control } = {}) {
  if (!request || !boundedText(request.prompt) || !request.prompt.trim() || !boundedText(request.negative ?? '')
      || !Number.isSafeInteger(request.width) || !Number.isSafeInteger(request.height)
      || request.width < 64 || request.height < 64 || request.width > 2048 || request.height > 2048
      || request.width % 8 || request.height % 8 || !Number.isSafeInteger(request.seed) || request.seed < 0
      || !Number.isSafeInteger(request.steps) || request.steps < 1 || request.steps > 100
      || !Number.isFinite(request.cfg) || request.cfg < 0 || request.cfg > 30
      || typeof checkpoint !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,160}\.safetensors$/u.test(checkpoint)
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
  if (lora) {
    const selected = validateImageLora(lora);
    if (!/^[a-f0-9]{64}\.safetensors$/u.test(lora.filename ?? '')) throw new TypeError('Invalid LoRA file.');
    graph['20'] = node('LoraLoader', { model: ['1', 0], clip: ['1', 1], lora_name: lora.filename,
      strength_model: selected.strength, strength_clip: selected.strength });
    graph['2'].inputs.clip = graph['3'].inputs.clip = ['20', 1];
    graph['5'].inputs.model = ['20', 0];
  } else if (request.lora) throw new TypeError('A verified LoRA is required.');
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
  return graph;
}

export function validateComfyImageOutput(value, prefix) {
  if (!value || value.type !== 'output' || value.subfolder !== '' || typeof value.filename !== 'string'
      || !value.filename.startsWith(prefix + '_') || !/^[a-zA-Z0-9_-]+\.png$/u.test(value.filename)) {
    throw new TypeError('Invalid generated image reference.');
  }
  return { filename: value.filename, subfolder: '', type: 'output' };
}
