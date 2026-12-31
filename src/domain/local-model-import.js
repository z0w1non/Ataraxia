import { resolveModelStoragePath } from './model-storage-layout.js';

// 登録先と対応形式は用途ごとに明示する。
export const localModelKinds = Object.freeze({
  main: ['.gguf'], projector: ['.gguf'], 'llm-lora': ['.gguf'],
  embedding: ['.gguf'], transcription: ['.gguf', '.bin'],
  checkpoint: ['.safetensors'], diffusion: ['.safetensors'],
  'media-lora': ['.safetensors'], controlnet: ['.safetensors'], detector: ['.safetensors'],
  upscale: ['.safetensors'], 'background-removal': ['.safetensors'],
  encoder: ['.safetensors'], vae: ['.safetensors'],
});

export const localModelExtensions = Object.freeze([...new Set(Object.values(localModelKinds).flat())]);

export const localModelPurposes = Object.freeze({
  checkpoint: ['image', 'video-checkpoint'],
  diffusion: ['image-diffusion', 'wan-high', 'wan-low'],
  'media-lora': ['image-lora', 'video-lora'],
  encoder: ['media-encoder', 'wan-encoder'], vae: ['media-vae', 'wan-vae'],
});
export const localCatalogCapabilities = Object.freeze({
  controlnet: 'image-controlnet', detector: 'image-face-detailer', upscale: 'image-upscale',
  'background-removal': 'background-removal', encoder: 'media-encoder', vae: 'media-vae',
});
export function localModelCapabilities(kind, purpose) {
  if (Object.hasOwn(localModelPurposes, kind)) {
    if (!localModelPurposes[kind].includes(purpose)) throw new TypeError('Invalid model purpose.');
    if (purpose === 'image-diffusion') return ['image', 'image-diffusion'];
    if (purpose === 'wan-encoder') return ['media-encoder', 'wan-encoder'];
    if (purpose === 'wan-vae') return ['media-vae', 'wan-vae'];
    return [purpose];
  }
  return localCatalogCapabilities[kind] ? [localCatalogCapabilities[kind]] : [];
}

export function resolveLocalModelDestination(root, kind, name, pathApi) {
  if (!Object.hasOwn(localModelKinds, kind) || typeof name !== 'string'
      || pathApi.basename(name) !== name || !name || /[<>:"/\\|?*\x00-\x1f]/u.test(name)
      || /[. ]$/u.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(name)
      || /-\d{5}-of-\d{5}\.gguf$/iu.test(name)
      || !localModelKinds[kind].includes(pathApi.extname(name).toLowerCase())) {
    throw new TypeError('Unsupported model filename or split model.');
  }
  return pathApi.join(resolveModelStoragePath(root, kind, pathApi), name);
}
