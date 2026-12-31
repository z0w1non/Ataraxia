import { validateLtxVideoRequest } from './comfy-video-workflow.js';

const staged = name => typeof name === 'string' && /^[a-f0-9]{64}\.safetensors$/u.test(name);

// A14B の高・低ノイズを別々のモデルと LoRA に接続する。
export function createComfyWanA14BWorkflow(request, { highModel, lowModel, textEncoder, vae, prefix,
  referenceName, pairs = [], splitStep, mode = 'i2v' } = {}) {
  const { wanA14b, ...base } = request;
  const settings = validateLtxVideoRequest({ ...base, modelId: 'wan22-ti2v-5b' });
  if (request.modelId !== 'wan22-a14b' || !['i2v', 't2v'].includes(mode)
      || ![highModel, lowModel, textEncoder, vae].every(staged) || highModel === lowModel
      || !/^ataraxia-[a-f0-9-]{36}$/u.test(prefix ?? '')
      || !Number.isSafeInteger(splitStep) || splitStep < 1 || splitStep >= settings.steps
      || (mode === 'i2v' ? !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(referenceName ?? '') : referenceName != null)
      || !Array.isArray(pairs) || pairs.length > 16
      || pairs.some(pair => !pair || !staged(pair.high) || !staged(pair.low) || pair.high === pair.low
        || !Number.isFinite(pair.highStrength) || Math.abs(pair.highStrength) > 2
        || !Number.isFinite(pair.lowStrength) || Math.abs(pair.lowStrength) > 2)) {
    throw new TypeError('Invalid Wan A14B workflow.');
  }
  const node = (class_type, inputs) => ({ class_type, inputs });
  const graph = {
    '1': node('UNETLoader', { unet_name: highModel, weight_dtype: 'default' }),
    '2': node('UNETLoader', { unet_name: lowModel, weight_dtype: 'default' }),
    '3': node('CLIPLoader', { clip_name: textEncoder, type: 'wan', device: 'default' }),
    '4': node('VAELoader', { vae_name: vae }),
    '5': node('CLIPTextEncode', { clip: ['3', 0], text: settings.prompt }),
    '6': node('CLIPTextEncode', { clip: ['3', 0], text: settings.negative }),
  };
  let high = ['1', 0], low = ['2', 0];
  for (const [index, pair] of pairs.entries()) {
    const hi = String(100 + index * 2), lo = String(101 + index * 2);
    graph[hi] = node('LoraLoaderModelOnly', { model: high, lora_name: pair.high, strength_model: pair.highStrength });
    graph[lo] = node('LoraLoaderModelOnly', { model: low, lora_name: pair.low, strength_model: pair.lowStrength });
    high = [hi, 0]; low = [lo, 0];
  }
  graph['15'] = node('ModelSamplingSD3', { model: high, shift: 8 });
  graph['16'] = node('ModelSamplingSD3', { model: low, shift: 8 });
  graph['9'] = mode === 'i2v'
    ? node('WanImageToVideo', { positive: ['5', 0], negative: ['6', 0], vae: ['4', 0],
      start_image: ['10', 0], width: settings.width, height: settings.height, length: settings.frames, batch_size: 1 })
    : node('EmptyHunyuanLatentVideo', { width: settings.width, height: settings.height, length: settings.frames, batch_size: 1 });
  if (mode === 'i2v') graph['10'] = node('LoadImage', { image: referenceName });
  const positive = mode === 'i2v' ? ['9', 0] : ['5', 0];
  const negative = mode === 'i2v' ? ['9', 1] : ['6', 0];
  const latent = mode === 'i2v' ? ['9', 2] : ['9', 0];
  const common = { noise_seed: settings.seed, steps: settings.steps, cfg: settings.cfg,
    sampler_name: 'uni_pc', scheduler: 'simple', positive, negative };
  graph['11'] = node('KSamplerAdvanced', { ...common, model: ['15', 0], add_noise: 'enable', latent_image: latent,
    start_at_step: 0, end_at_step: splitStep, return_with_leftover_noise: 'enable' });
  graph['12'] = node('KSamplerAdvanced', { ...common, model: ['16', 0], add_noise: 'disable', latent_image: ['11', 0],
    start_at_step: splitStep, end_at_step: settings.steps, return_with_leftover_noise: 'disable' });
  graph['13'] = node('VAEDecode', { samples: ['12', 0], vae: ['4', 0] });
  graph['7'] = node('SaveImage', { images: ['13', 0], filename_prefix: prefix });
  return graph;
}
