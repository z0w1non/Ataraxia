import { resolveModelStoragePath } from './model-storage-layout.js';

// 登録先と対応形式は用途ごとに明示する。
export const localModelKinds = Object.freeze({
  main: ['.gguf'], projector: ['.gguf'], 'llm-lora': ['.gguf'],
  embedding: ['.gguf'], transcription: ['.gguf', '.bin'],
  'image-checkpoint': ['.safetensors'], 'image-diffusion': ['.safetensors'],
  'image-lora': ['.safetensors'], controlnet: ['.safetensors'], detector: ['.safetensors'],
  upscale: ['.safetensors'], 'background-removal': ['.safetensors'],
  'video-checkpoint': ['.safetensors'], 'video-diffusion': ['.safetensors'],
  'video-lora': ['.safetensors'], encoder: ['.safetensors'], vae: ['.safetensors'],
});

export const localModelExtensions = Object.freeze([...new Set(Object.values(localModelKinds).flat())]);

export const localCatalogCapabilities = Object.freeze({
  'image-checkpoint': 'image', 'image-lora': 'image-lora', 'video-lora': 'video-lora',
  controlnet: 'image-controlnet', detector: 'image-face-detailer', upscale: 'image-upscale',
});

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
