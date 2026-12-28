const imageId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
export const birefnetSha256 = '9ab37426bf4de0567af6b5d21b16151357149139362e6e8992021b8ce356a154';

export function createComfyBackgroundWorkflow({ filename, referenceName, outputPrefix }) {
  if (!/^[a-f0-9]{64}\.safetensors$/u.test(filename ?? '')
      || !/^ataraxia-input-[a-f0-9-]{36}\.png$/u.test(referenceName ?? '')
      || !/^ataraxia-[a-f0-9-]{16,64}$/u.test(outputPrefix ?? '')) throw new TypeError('Invalid background assets.');
  return {
    '1': { class_type: 'LoadImage', inputs: { image: referenceName } },
    '2': { class_type: 'LoadBackgroundRemovalModel', inputs: { bg_removal_name: filename } },
    '3': { class_type: 'RemoveBackground', inputs: { bg_removal_model: ['2', 0], image: ['1', 0] } },
    '4': { class_type: 'MaskToImage', inputs: { mask: ['3', 0] } },
    '7': { class_type: 'SaveImage', inputs: { images: ['4', 0], filename_prefix: outputPrefix } }
  };
}

export function validateBackgroundRemoval(input) {
  if (input?.method === 'birefnet' && imageId.test(input.imageId ?? '')
      && Object.keys(input).every(key => ['operation', 'imageId', 'method'].includes(key))
      && (input.operation === undefined || input.operation === 'remove-background')) {
    return { operation: 'remove-background', imageId: input.imageId, method: 'birefnet' };
  }
  if (input?.method !== undefined) throw new TypeError('Invalid background removal method.');
  if (!input || !imageId.test(input.imageId ?? '') || typeof input.color !== 'string'
      || !/^#[a-fA-F0-9]{6}$/u.test(input.color) || !Number.isSafeInteger(input.tolerance)
      || input.tolerance < 0 || input.tolerance > 100) throw new TypeError('Invalid background removal request.');
  return { operation: 'remove-background', imageId: input.imageId, color: input.color.toLowerCase(), tolerance: input.tolerance };
}

// 指定色に近く、画像の外周につながる画素だけを透明化の対象にする。
export function findBackgroundPixels({ rgba, width, height, color, tolerance }) {
  if (!(rgba instanceof Uint8Array) || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
      || width < 1 || height < 1 || width > 2048 || height > 2048 || rgba.length !== width * height * 4
      || typeof color !== 'string' || !/^#[a-fA-F0-9]{6}$/u.test(color)
      || !Number.isSafeInteger(tolerance) || tolerance < 0 || tolerance > 100) throw new TypeError('Invalid image pixels.');
  const rgb = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16));
  const size = width * height, visited = new Uint8Array(size), queue = new Int32Array(size);
  let head = 0, tail = 0;
  function visit(index) {
    if (visited[index]) return;
    visited[index] = 1;
    const p = index * 4;
    if (rgba[p + 3] !== 0 && rgb.some((value, channel) => Math.abs(rgba[p + channel] - value) > tolerance)) return;
    visited[index] = 2; queue[tail++] = index;
  }
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  while (head < tail) {
    const index = queue[head++], x = index % width;
    if (x > 0) visit(index - 1);
    if (x + 1 < width) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index + width < size) visit(index + width);
  }
  return visited;
}
