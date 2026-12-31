import { validateGeneratedPng } from './validate-generated-png.js';

// 参照用コピーだけを整形し、元の添付は変更しない。
export function createConversationImageReference(nativeImage) {
  return bytes => {
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 10 * 1024 ** 2) throw new TypeError('Invalid reference image.');
    try {
      const png = validateGeneratedPng(bytes);
      if (png.width >= 64 && png.height >= 64 && !(png.width % 8) && !(png.height % 8)) return bytes;
    } catch { /* JPEG、WebP、別形式の PNG はデコーダーで変換する。 */ }
    let image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw new TypeError('Invalid reference image.');
    let { width, height } = image.getSize();
    if (!width || !height) throw new TypeError('Invalid reference dimensions.');
    const scale = Math.min(1, 2048 / width, 2048 / height);
    if (scale < 1) {
      image = image.resize({ width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)), quality: 'best' });
      ({ width, height } = image.getSize());
    }
    const targetWidth = Math.max(64, Math.ceil(width / 8) * 8), targetHeight = Math.max(64, Math.ceil(height / 8) * 8);
    const pixels = image.toBitmap({ scaleFactor: 1 });
    if (pixels.length !== width * height * 4) throw new TypeError('Invalid reference pixels.');
    const padded = Buffer.alloc(targetWidth * targetHeight * 4);
    const left = Math.floor((targetWidth - width) / 2), top = Math.floor((targetHeight - height) / 2);
    for (let row = 0; row < height; row++) {
      pixels.copy(padded, ((row + top) * targetWidth + left) * 4, row * width * 4, (row + 1) * width * 4);
    }
    const output = nativeImage.createFromBitmap(padded, { width: targetWidth, height: targetHeight, scaleFactor: 1 }).toPNG();
    validateGeneratedPng(output);
    return output;
  };
}
