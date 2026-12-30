import { validateLtxVideoRequest } from './comfy-video-workflow.js';
import { applyVideoLoras } from './comfy-video-loras.js';

// ComfyUI の Wan 2.2 TI2V 5B ワークフローに対応する。
export function createComfyWanVideoWorkflow(request, { checkpoint, textEncoder, vae, prefix, referenceName,
  endReferenceName, videoReferenceNames, audioName, loras } = {}) {
  const settings = validateLtxVideoRequest(request);
  if (settings.modelId !== 'wan22-ti2v-5b' || [endReferenceName, videoReferenceNames, audioName].some(value => value != null)
      || ![checkpoint, textEncoder, vae].every(name => typeof name === 'string' && /^[a-f0-9]{64}\.safetensors$/u.test(name))
      || !/^ataraxia-[a-f0-9-]{36}$/u.test(prefix ?? '')
      || (referenceName !== undefined && !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(referenceName))) {
    throw new TypeError('Invalid Wan video workflow.');
  }
  const node = (class_type, inputs) => ({ class_type, inputs });
  const graph = {
    '1': node('UNETLoader', { unet_name: checkpoint, weight_dtype: 'default' }),
    '2': node('CLIPLoader', { clip_name: textEncoder, type: 'wan', device: 'default' }),
    '3': node('CLIPTextEncode', { clip: ['2', 0], text: settings.prompt }),
    '4': node('CLIPTextEncode', { clip: ['2', 0], text: settings.negative }),
    '5': node('VAELoader', { vae_name: vae }),
    '6': node('Wan22ImageToVideoLatent', { vae: ['5', 0], width: settings.width, height: settings.height,
      length: settings.frames, batch_size: 1, ...(referenceName ? { start_image: ['12', 0] } : {}) }),
    '7': node('SaveImage', { images: ['10', 0], filename_prefix: prefix }),
    '8': node('ModelSamplingSD3', { model: ['1', 0], shift: 8 }),
    '9': node('KSampler', { model: ['8', 0], positive: ['3', 0], negative: ['4', 0], latent_image: ['6', 0],
      seed: settings.seed, steps: settings.steps, cfg: settings.cfg, sampler_name: 'uni_pc', scheduler: 'simple', denoise: 1 }),
    '10': node('VAEDecode', { samples: ['9', 0], vae: ['5', 0] }),
    ...(referenceName ? { '12': node('LoadImage', { image: referenceName }) } : {})
  };
  graph['8'].inputs.model = applyVideoLoras(graph, request, loras);
  return graph;
}
