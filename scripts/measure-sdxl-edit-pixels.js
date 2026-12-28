import { inflateSync } from 'node:zlib';
import { validateGeneratedPng } from '../src/platform/validate-generated-png.js';

// 検証済み RGB/RGBA PNG を展開し、編集対象外の画素保持を測る。
export function decodeEvaluationPng(bytes) {
  const { width, height } = validateGeneratedPng(bytes);
  const channels = bytes[25] === 6 ? 4 : 3, data = [];
  for (let offset = 8; offset < bytes.length;) {
    const size = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') data.push(bytes.subarray(offset + 8, offset + 8 + size));
    offset += size + 12;
  }
  const stride = width * channels, raw = inflateSync(Buffer.concat(data), { maxOutputLength: (stride + 1) * height });
  const pixels = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x, a = x >= channels ? pixels[i - channels] : 0;
      const b = y ? pixels[i - stride] : 0, c = y && x >= channels ? pixels[i - stride - channels] : 0;
      const prediction = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b
        : filter === 3 ? Math.floor((a + b) / 2) : paeth(a, b, c);
      pixels[i] = (raw[y * (stride + 1) + x + 1] + prediction) & 255;
    }
  }
  return { width, height, channels, pixels };
}

export function measureSdxlEditPixels(sourceBytes, outputBytes, edit) {
  const source = decodeEvaluationPng(sourceBytes), output = decodeEvaluationPng(outputBytes);
  const mode = edit?.mode;
  if (!['reference', 'region', 'outpaint'].includes(mode)) throw new TypeError('Invalid evaluation edit.');
  const padding = mode === 'outpaint' ? edit.padding : { left: 0, top: 0, right: 0, bottom: 0 };
  if (!padding || !['left', 'top', 'right', 'bottom'].every(key => Number.isSafeInteger(padding[key]) && padding[key] >= 0)
      || source.width + padding.left + padding.right !== output.width
      || source.height + padding.top + padding.bottom !== output.height) throw new TypeError('Invalid evaluation dimensions.');
  const region = edit.region;
  if (mode === 'region' && (!region || !['x', 'y', 'width', 'height'].every(key => Number.isSafeInteger(region[key]) && region[key] >= 0)
      || !region.width || !region.height || region.x + region.width > output.width || region.y + region.height > output.height)) {
    throw new TypeError('Invalid evaluation region.');
  }
  const groups = { inside: { pixels: 0, difference: 0 }, outside: { pixels: 0, difference: 0 } };
  for (let y = 0; y < source.height; y++) for (let x = 0; x < source.width; x++) {
    const ox = x + padding.left, oy = y + padding.top;
    const inside = mode === 'reference' || (mode === 'region' && ox >= region.x && oy >= region.y
      && ox < region.x + region.width && oy < region.y + region.height);
    const group = inside ? groups.inside : groups.outside;
    const a = (y * source.width + x) * source.channels, b = (oy * output.width + ox) * output.channels;
    group.pixels++;
    for (let channel = 0; channel < 3; channel++) group.difference += Math.abs(source.pixels[a + channel] - output.pixels[b + channel]);
  }
  return { mode, added_pixels: output.width * output.height - source.width * source.height,
    ...Object.fromEntries(Object.entries(groups).map(([name, group]) => [name, { pixels: group.pixels,
      mean_rgb_difference: group.pixels ? group.difference / (group.pixels * 3) : null }])) };
}
