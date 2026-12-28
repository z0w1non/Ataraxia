import { validateBackgroundRemoval } from './image-background-removal.js';
import { validateImageUpscale } from './image-upscale.js';

const placeholder = '12345678-1234-4234-8234-123456789abc';

// 生成後の工程には入力画像 ID を指定させず、直前の確定成果を接続する。
export function validateImagePostprocessing(value, { count = 1, width, height } = {}) {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value) || count !== 1
      || Object.keys(value).some(key => !['background', 'upscale'].includes(key))
      || (!value.background && !value.upscale)) throw new TypeError('Invalid image postprocessing.');
  const result = {};
  if (value.upscale) {
    const { modelId, scale } = validateImageUpscale({ ...value.upscale, imageId: placeholder });
    if (![width, height].every(n => Number.isSafeInteger(n) && n > 0 && n * scale <= 2048)) {
      throw new TypeError('Postprocessing exceeds image dimensions.');
    }
    result.upscale = { modelId, scale };
  }
  // 超解像で透明度が失われないよう、透明化は最後に行う。
  if (value.background) {
    const { method, color, tolerance } = validateBackgroundRemoval({ ...value.background, imageId: placeholder });
    result.background = method ? { method } : { color, tolerance };
  }
  return result;
}
