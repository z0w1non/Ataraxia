import { validateMediaCheckpoint } from './media-checkpoint.js';
import { videoLoras, applyVideoLoras } from './comfy-video-loras.js';
import { validateWanA14BAssets } from './wan-a14b-assets.js';
import { validatePromptPolicy } from './common-media-prompts.js';

// Wan 5B は実生成で確認した条件を初期値に使う。利用者の指定値は変更しない。
export function videoGenerationPreset(modelId) {
  return modelId === 'wan22-ti2v-5b'
    ? { width: 768, height: 512, frames: 33, steps: 20, cfg: 5 }
    : { width: 512, height: 320, frames: 17, steps: 8, cfg: 3 };
}

export function videoGenerationNegative(modelId) {
  return modelId === 'wan22-ti2v-5b'
    ? 'overexposed, oversaturated, blurry, low quality, compression artifacts, banding, flicker, distorted motion, text, watermark'
    : '';
}

// LTX Video 0.9.8 の固定構造だけを生成する。
export function createComfyLtxWorkflow(request, { checkpoint, textEncoder, prefix, referenceName, endReferenceName, videoReferenceNames, guideStrength, loras } = {}) {
  const filename = value => typeof value === 'string' && /^[a-f0-9]{64}\.safetensors$/u.test(value);
  const text = value => typeof value === 'string' && value.length <= 4000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value);
  if (!filename(checkpoint) || !filename(textEncoder) || !/^ataraxia-[a-f0-9-]{36}$/u.test(prefix ?? '')
      || !text(request?.prompt) || !request.prompt.trim() || !text(request.negative ?? '')
      || ![request.width, request.height].every(n => Number.isSafeInteger(n) && n >= 256 && n <= 768 && n % 32 === 0)
      || !Number.isSafeInteger(request.frames) || request.frames < 9 || request.frames > 97 || request.frames % 8 !== 1
      || !Number.isSafeInteger(request.steps) || request.steps < 4 || request.steps > 40
      || !Number.isSafeInteger(request.seed) || request.seed < 0 || request.seed > 0xffffffff
      || !Number.isFinite(request.cfg) || request.cfg < 1 || request.cfg > 10
      || [referenceName, endReferenceName].some(name => name !== undefined && !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(name))
      || (videoReferenceNames !== undefined && (!Array.isArray(videoReferenceNames) || videoReferenceNames.length !== request.frames
        || new Set(videoReferenceNames).size !== request.frames || videoReferenceNames.some(name => !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(name))
        || referenceName || endReferenceName || !Number.isFinite(guideStrength) || guideStrength < 0.1 || guideStrength > 0.95))
      || (guideStrength !== undefined && videoReferenceNames === undefined)) {
    throw new TypeError('Invalid LTX video request.');
  }
  const graph = {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: checkpoint } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: textEncoder, type: 'ltxv', device: 'default' } },
    '3': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: request.prompt } },
    '4': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: request.negative ?? '' } },
    '5': { class_type: 'EmptyLTXVLatentVideo', inputs: { width: request.width, height: request.height, length: request.frames, batch_size: 1 } },
    '6': { class_type: 'LTXVConditioning', inputs: { positive: ['3', 0], negative: ['4', 0], frame_rate: 25 } },
    '7': { class_type: 'SaveImage', inputs: { images: ['11', 0], filename_prefix: prefix } },
    '8': { class_type: 'KSamplerSelect', inputs: { sampler_name: 'res_multistep' } },
    '9': { class_type: 'LTXVScheduler', inputs: { steps: request.steps, max_shift: 2.05, base_shift: 0.95, stretch: true, terminal: 0.1, latent: ['5', 0] } },
    '10': { class_type: 'SamplerCustom', inputs: { model: ['1', 0], positive: ['6', 0], negative: ['6', 1],
      sampler: ['8', 0], sigmas: ['9', 0], latent_image: ['5', 0], add_noise: true, noise_seed: request.seed, cfg: request.cfg } },
    '11': { class_type: 'VAEDecode', inputs: { samples: ['10', 0], vae: ['1', 2] } }
  };
  if (videoReferenceNames) {
    // 全フレームを同じ順序の画像バッチとして LTX の動画ガイドへ渡す。
    let batches = [];
    for (const [index, name] of videoReferenceNames.entries()) {
      const load = String(20 + index);
      graph[load] = { class_type: 'LoadImage', inputs: { image: name } };
      batches.push([load, 0]);
    }
    let next = 120;
    while (batches.length > 1) {
      const combined = [];
      for (let index = 0; index < batches.length; index += 2) {
        if (!batches[index + 1]) { combined.push(batches[index]); continue; }
        const join = String(next++);
        graph[join] = { class_type: 'ImageBatch', inputs: { image1: batches[index], image2: batches[index + 1] } };
        combined.push([join, 0]);
      }
      batches = combined;
    }
    graph['14'] = { class_type: 'LTXVAddGuide', inputs: { positive: ['6', 0], negative: ['6', 1], vae: ['1', 2],
      latent: ['5', 0], image: batches[0], frame_idx: 0, strength: guideStrength } };
    graph['10'].inputs.positive = ['14', 0]; graph['10'].inputs.negative = ['14', 1];
    graph['10'].inputs.latent_image = ['14', 2]; graph['9'].inputs.latent = ['14', 2];
    graph['18'] = { class_type: 'LTXVCropGuides', inputs: { positive: ['14', 0], negative: ['14', 1], latent: ['10', 0] } };
    graph['11'].inputs.samples = ['18', 2];
  } else if (endReferenceName) {
    let positive = ['3', 0], negative = ['4', 0], latent = ['5', 0];
    const guide = (name, load, preprocess, node, frame) => {
      graph[load] = { class_type: 'LoadImage', inputs: { image: name } };
      graph[preprocess] = { class_type: 'LTXVPreprocess', inputs: { image: [load, 0], img_compression: 35 } };
      graph[node] = { class_type: 'LTXVAddGuide', inputs: { positive, negative, vae: ['1', 2], latent,
        image: [preprocess, 0], frame_idx: frame, strength: 1 } };
      positive = [node, 0]; negative = [node, 1]; latent = [node, 2];
    };
    if (referenceName) guide(referenceName, '12', '13', '14', 0);
    guide(endReferenceName, '15', '16', '17', -1);
    graph['6'].inputs = { positive, negative, frame_rate: 25 };
    graph['9'].inputs.latent = latent;
    Object.assign(graph['10'].inputs, { positive: ['6', 0], negative: ['6', 1], latent_image: latent });
    graph['18'] = { class_type: 'LTXVCropGuides', inputs: { positive: ['6', 0], negative: ['6', 1], latent: ['10', 0] } };
    graph['11'].inputs.samples = ['18', 2];
  } else if (referenceName) {
    graph['12'] = { class_type: 'LoadImage', inputs: { image: referenceName } };
    graph['13'] = { class_type: 'LTXVImgToVideo', inputs: { positive: ['6', 0], negative: ['6', 1], vae: ['1', 2],
      image: ['12', 0], width: request.width, height: request.height, length: request.frames, batch_size: 1, strength: 1 } };
    Object.assign(graph['10'].inputs, { positive: ['13', 0], negative: ['13', 1], latent_image: ['13', 2] });
    graph['9'].inputs.latent = ['13', 2];
  }
  graph['10'].inputs.model = applyVideoLoras(graph, request, loras);
  return graph;
}

export function validateLtxVideoRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)
      || Object.keys(request).some(key => !['modelId', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'image', 'endImage', 'continueVideo', 'transform', 'lipSync', 'originSession', 'loras', 'wanA14b', 'promptPolicy'].includes(key))
      || (request.modelId != null && !['wan22-ti2v-5b', 'wan22-a14b'].includes(request.modelId))
      || (['wan22-ti2v-5b', 'wan22-a14b'].includes(request.modelId) && [request.endImage, request.transform, request.lipSync].some(value => value != null))
      || (request.modelId === 'wan22-a14b' ? request.wanA14b == null || request.loras?.length || request.continueVideo != null
        : request.wanA14b != null)
      || (request.image != null && request.continueVideo != null)
      || (request.transform != null && [request.image, request.endImage, request.continueVideo, request.lipSync].some(value => value != null))
      || (request.lipSync != null && [request.endImage, request.continueVideo].some(value => value != null))) {
    throw new TypeError('Invalid LTX video request.');
  }
  const loras = videoLoras(request);
  const promptPolicy = validatePromptPolicy(request.promptPolicy);
  const wanA14b = request.modelId === 'wan22-a14b' ? validateWanA14BAssets(request.wanA14b, request.steps) : null;
  createComfyLtxWorkflow({ ...request, loras: [] }, { checkpoint: 'a'.repeat(64) + '.safetensors',
    textEncoder: 'b'.repeat(64) + '.safetensors', prefix: 'ataraxia-12345678-1234-4234-8234-123456789abc' });
  let transform;
  if (request.transform != null) {
    const value = request.transform, source = validateMediaCheckpoint('video', value.source);
    if (source.kind !== 'video' || Object.keys(value).some(key => !['source', 'start', 'strength'].includes(key))
        || !Number.isFinite(value.start) || value.start < 0 || value.start > 86400
        || !Number.isFinite(value.strength) || value.strength < 0.1 || value.strength > 0.95) throw new TypeError('Invalid video transform.');
    transform = { source, start: value.start, strength: value.strength };
  }
  let lipSync;
  if (request.lipSync != null) {
    const value = request.lipSync;
    if (!value || typeof value !== 'object' || Object.keys(value).some(key => key !== 'audio')
        || request.steps !== 8 || request.cfg !== 1) throw new TypeError('Invalid lip sync settings.');
    const audio = validateMediaCheckpoint('audio', value.audio);
    if (audio.kind !== 'audio') throw new TypeError('An audio reference is required.');
    lipSync = { audio };
  }
  return { ...(request.modelId ? { modelId: request.modelId } : {}), prompt: request.prompt, negative: request.negative ?? '', width: request.width, height: request.height,
    frames: request.frames, steps: request.steps, seed: request.seed, cfg: request.cfg, ...(promptPolicy ? { promptPolicy } : {}), ...(transform ? { transform } : {}),
    ...(lipSync ? { lipSync } : {}), ...(loras.length ? { loras } : {}), ...(wanA14b ? { wanA14b } : {}) };
}
