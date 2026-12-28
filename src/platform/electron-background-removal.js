import { findBackgroundPixels, validateBackgroundRemoval } from '../domain/image-background-removal.js';
import { validateGeneratedPng } from './validate-generated-png.js';

// ComfyUI の前景マスクを元画像の乗算済み BGRA に適用する。
export function createElectronForegroundMaskApplication(nativeImage) {
  if (typeof nativeImage?.createFromBuffer !== 'function' || typeof nativeImage?.createFromBitmap !== 'function') {
    throw new TypeError('Image codec required.');
  }
  return (source, mask, { signal } = {}) => {
    signal?.throwIfAborted();
    const { width, height } = validateGeneratedPng(source), dimensions = validateGeneratedPng(mask);
    if (dimensions.width !== width || dimensions.height !== height) throw new Error('Mask dimensions changed.');
    function decode(bytes) {
      const image = nativeImage.createFromBuffer(bytes), size = image.getSize();
      if (image.isEmpty() || size.width !== width || size.height !== height) throw new Error('Image decoding failed.');
      const bitmap = image.toBitmap({ scaleFactor: 1 });
      if (bitmap.length !== width * height * 4) throw new Error('Invalid image bitmap.');
      return bitmap;
    }
    const output = Buffer.from(decode(source)), foreground = decode(mask);
    for (let p = 0; p < output.length; p += 4) {
      const coverage = foreground[p];
      for (let channel = 0; channel < 4; channel++) output[p + channel] = Math.round(output[p + channel] * coverage / 255);
    }
    signal?.throwIfAborted();
    const result = nativeImage.createFromBitmap(output, { width, height, scaleFactor: 1 }).toPNG();
    const validated = validateGeneratedPng(result);
    if (validated.width !== width || validated.height !== height) throw new Error('Image dimensions changed.');
    return result;
  };
}

export function createElectronBackgroundRemoval(nativeImage) {
  if (typeof nativeImage?.createFromBuffer !== 'function' || typeof nativeImage?.createFromBitmap !== 'function') {
    throw new TypeError('Image codec required.');
  }
  return (bytes, input, { signal } = {}) => {
    const request = validateBackgroundRemoval(input);
    signal?.throwIfAborted();
    const { width, height } = validateGeneratedPng(bytes);
    const image = nativeImage.createFromBuffer(bytes);
    const size = image.getSize();
    if (image.isEmpty() || size.width !== width || size.height !== height) throw new Error('Image decoding failed.');
    const bitmap = image.toBitmap({ scaleFactor: 1 });
    if (bitmap.length !== width * height * 4) throw new Error('Invalid image bitmap.');
    const rgba = new Uint8Array(bitmap.length);
    // Electron のビットマップは乗算済み BGRA を使用する。
    for (let p = 0; p < bitmap.length; p += 4) {
      const alpha = bitmap[p + 3];
      for (let channel = 0; channel < 3; channel++) rgba[p + channel] = alpha ? Math.min(255, Math.round(bitmap[p + 2 - channel] * 255 / alpha)) : 0;
      rgba[p + 3] = alpha;
    }
    const mask = findBackgroundPixels({ rgba, width, height, color: request.color, tolerance: request.tolerance });
    const output = Buffer.from(bitmap);
    for (let index = 0; index < mask.length; index++) if (mask[index] === 2) output.fill(0, index * 4, index * 4 + 4);
    signal?.throwIfAborted();
    const result = nativeImage.createFromBitmap(output, { width, height, scaleFactor: 1 }).toPNG();
    const validated = validateGeneratedPng(result);
    if (validated.width !== width || validated.height !== height) throw new Error('Image dimensions changed.');
    return result;
  };
}
