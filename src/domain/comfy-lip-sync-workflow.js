import { validateLtxVideoRequest } from './comfy-video-workflow.js';
import { applyVideoLoras } from './comfy-video-loras.js';
import { joinSpeechWaves } from './speech-plan.js';

// 映像の長さと同じ先頭区間を PCM で取り出す。短い音声は補完しない。
export function trimLipSyncAudio(bytes, frames) {
  if (!Number.isSafeInteger(frames) || frames < 9 || frames > 97 || frames % 8 !== 1) throw new TypeError('Invalid frame count.');
  const wave = joinSpeechWaves([{ bytes, pauseMs: 0 }]), view = new DataView(wave.buffer);
  const channels = view.getUint16(22, true), rate = view.getUint32(24, true);
  const size = Math.round(rate * frames / 25) * channels * 2;
  if (size > wave.length - 44 || size > 32 * 1024 ** 2) throw new RangeError('Audio is shorter than the video.');
  const result = wave.slice(0, 44 + size), out = new DataView(result.buffer);
  out.setUint32(4, result.length - 8, true); out.setUint32(40, size, true);
  return result;
}

// LTX 2.3 の映像潜在変数を、固定した音声潜在変数と一緒にサンプリングする。
export function createComfyLipSyncWorkflow(request, { checkpoint, textEncoder, prefix, imageName, audioName, loras } = {}) {
  const settings = validateLtxVideoRequest(request);
  if (settings.transform || settings.lipSync || settings.steps !== 8 || settings.cfg !== 1
      || ![checkpoint, textEncoder].every(name => typeof name === 'string' && /^[a-f0-9]{64}\.safetensors$/u.test(name))
      || !/^ataraxia-[a-f0-9-]{36}$/u.test(prefix ?? '')
      || !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(imageName ?? '')
      || !/^ataraxia-input-[a-f0-9-]{36}\.wav$/u.test(audioName ?? '')) throw new TypeError('Invalid lip sync workflow.');
  const node = (class_type, inputs) => ({ class_type, inputs });
  const graph = {
    '1': node('CheckpointLoaderSimple', { ckpt_name: checkpoint }),
    '2': node('LTXAVTextEncoderLoader', { ckpt_name: checkpoint, text_encoder: textEncoder, device: 'default' }),
    '3': node('CLIPTextEncode', { clip: ['2', 0], text: settings.prompt }),
    '4': node('CLIPTextEncode', { clip: ['2', 0], text: settings.negative }),
    '5': node('LTXVConditioning', { positive: ['3', 0], negative: ['4', 0], frame_rate: 25 }),
    '6': node('EmptyLTXVLatentVideo', { width: settings.width, height: settings.height, length: settings.frames, batch_size: 1 }),
    '24': node('LoadImage', { image: imageName }),
    '8': node('ImageScale', { image: ['24', 0], upscale_method: 'lanczos', width: settings.width, height: settings.height, crop: 'center' }),
    '9': node('LTXVImgToVideoInplace', { image: ['8', 0], latent: ['6', 0], vae: ['1', 2], strength: 1, bypass: false }),
    '10': node('LoadAudio', { audio: audioName }),
    '11': node('LTXVAudioVAELoader', { ckpt_name: checkpoint }),
    '12': node('LTXVAudioVAEEncode', { audio: ['10', 0], audio_vae: ['11', 0] }),
    '13': node('SolidMask', { value: 0, width: settings.width, height: settings.height }),
    '14': node('SetLatentNoiseMask', { samples: ['12', 0], mask: ['13', 0] }),
    '15': node('LTXVConcatAVLatent', { video_latent: ['9', 0], audio_latent: ['14', 0] }),
    '16': node('RandomNoise', { noise_seed: settings.seed }),
    '17': node('KSamplerSelect', { sampler_name: 'euler' }),
    '18': node('ManualSigmas', { sigmas: '1.0, 0.99375, 0.9875, 0.98125, 0.975, 0.909375, 0.725, 0.421875, 0.0' }),
    '19': node('CFGGuider', { model: ['1', 0], positive: ['5', 0], negative: ['5', 1], cfg: 1 }),
    '20': node('SamplerCustomAdvanced', { noise: ['16', 0], sampler: ['17', 0], sigmas: ['18', 0], guider: ['19', 0], latent_image: ['15', 0] }),
    '21': node('LTXVSeparateAVLatent', { av_latent: ['20', 0] }),
    '22': node('VAEDecode', { samples: ['21', 0], vae: ['1', 2] }),
    '7': node('SaveImage', { images: ['22', 0], filename_prefix: prefix })
  };
  graph['19'].inputs.model = applyVideoLoras(graph, request, loras);
  return graph;
}
