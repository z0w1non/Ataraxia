// モデルの用途ごとの公開配置先。共有資産は複数の機能で同じ場所を参照する。
export const modelStorageSegments = Object.freeze(Object.fromEntries(Object.entries({
  main: ['llm', 'checkpoints'], projector: ['llm', 'projectors'], 'llm-lora': ['llm', 'loras'],
  embedding: ['embedding'], transcription: ['transcription'],
  checkpoint: ['media', 'checkpoints'], diffusion: ['media', 'diffusion-models'],
  'media-lora': ['media', 'loras'], controlnet: ['media', 'controlnet'], detector: ['media', 'detectors'],
  upscale: ['media', 'upscale'], 'background-removal': ['media', 'background-removal'],
  encoder: ['media', 'text-encoders'], vae: ['media', 'vae'],
}).map(([key, segments]) => [key, Object.freeze(segments)])));

export const mediaAssetStorageKinds = Object.freeze({
  'wan22-ti2v-5b': 'diffusion', 'wan22-umt5-fp8': 'encoder', 'wan22-vae': 'vae',
  'sdxl-base-1': 'checkpoint', 'ltxv-2b-098-fp8': 'checkpoint',
  't5xxl-fp16': 'encoder', 'ltx-23-distilled-fp8': 'checkpoint', 'gemma-3-12b-fp4': 'encoder',
  birefnet: 'background-removal', 'controlnet-openpose-sdxl': 'controlnet',
  'realesrgan-x4plus': 'upscale', 'anime-face-detector': 'detector', 'face-yolov8m': 'detector',
  'pixel-art-xl': 'media-lora', 'kobold-whisper-small-q5': 'transcription', 'nomic-embed-text-v15-q8': 'embedding',
});

export function resolveModelStoragePath(root, kind, pathApi) {
  if (typeof root !== 'string' || !pathApi?.isAbsolute(root) || !Object.hasOwn(modelStorageSegments, kind)) {
    throw new TypeError('An absolute model root and known model kind are required.');
  }
  return pathApi.join(root, ...modelStorageSegments[kind]);
}

export function resolveManagedModelPath(root, id, pathApi) {
  if (!Object.hasOwn(mediaAssetStorageKinds, id)) throw new TypeError('Unknown media model asset.');
  return pathApi.join(resolveModelStoragePath(root, mediaAssetStorageKinds[id], pathApi), '.ataraxia-managed');
}

export function resolveCatalogModelPath(root, kind, pathApi) {
  return pathApi.join(resolveModelStoragePath(root, kind, pathApi), '.ataraxia-catalog');
}

export const catalogStorageKinds = Object.freeze([
  'checkpoint', 'diffusion', 'media-lora', 'controlnet', 'detector', 'upscale', 'background-removal', 'encoder', 'vae',
]);

export function resolveCatalogStorageKind(capabilities) {
  const mapping = { image: 'checkpoint', 'image-diffusion': 'diffusion', 'video-checkpoint': 'checkpoint',
    'image-lora': 'media-lora', 'video-lora': 'media-lora',
    'image-controlnet': 'controlnet', 'image-face-detailer': 'detector', 'image-upscale': 'upscale',
    'background-removal': 'background-removal', 'wan-high': 'diffusion', 'wan-low': 'diffusion',
    'wan-encoder': 'encoder', 'wan-vae': 'vae', 'media-encoder': 'encoder', 'media-vae': 'vae' };
  const kinds = [...new Set((capabilities ?? []).filter(value => value !== 'image' || !capabilities.includes('image-diffusion'))
    .map(value => mapping[value]).filter(Boolean))];
  if (kinds.length !== 1) throw new TypeError('A single supported media model kind is required.');
  return kinds[0];
}
