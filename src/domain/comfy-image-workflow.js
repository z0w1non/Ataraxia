const boundedText = value => typeof value === 'string' && value.length <= 16000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(value);
export function createComfyImageWorkflow(request, { checkpoint, outputPrefix } = {}) {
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
  return {
    '1': node('CheckpointLoaderSimple', { ckpt_name: checkpoint }),
    '2': node('CLIPTextEncode', { text: request.prompt, clip: ['1', 1] }),
    '3': node('CLIPTextEncode', { text: request.negative ?? '', clip: ['1', 1] }),
    '4': node('EmptyLatentImage', { width: request.width, height: request.height, batch_size: 1 }),
    '5': node('KSampler', { model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0],
      seed: request.seed, steps: request.steps, cfg: request.cfg, sampler_name: 'euler', scheduler: 'normal', denoise: 1 }),
    '6': node('VAEDecode', { samples: ['5', 0], vae: ['1', 2] }),
    '7': node('SaveImage', { images: ['6', 0], filename_prefix: outputPrefix })
  };
}

export function validateComfyImageOutput(value, prefix) {
  if (!value || value.type !== 'output' || value.subfolder !== '' || typeof value.filename !== 'string'
      || !value.filename.startsWith(prefix + '_') || !/^[a-zA-Z0-9_-]+\.png$/u.test(value.filename)) {
    throw new TypeError('Invalid generated image reference.');
  }
  return { filename: value.filename, subfolder: '', type: 'output' };
}
