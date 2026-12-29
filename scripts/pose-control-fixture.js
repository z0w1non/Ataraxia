import { crc32, deflateSync } from 'node:zlib';

// 片腕を頭より上げ、反対側を下げた合成骨格。
export const posePoints = Object.freeze([
  [.5, .13], [.5, .26], [.35, .30], [.22, .27], [.25, .08], [.65, .30], [.73, .47], [.78, .65],
  [.42, .56], [.40, .73], [.37, .92], [.58, .56], [.60, .73], [.63, .92]
].map(point => Object.freeze(point)));
export const poseLinks = Object.freeze([
  [0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 7], [1, 8], [8, 9], [9, 10], [1, 11], [11, 12], [12, 13]
].map(link => Object.freeze(link)));

// 制御の有無以外を同じにして比較するための入力。
export function createPoseComparisonRequests(imageId) {
  if (typeof imageId !== 'string' || !imageId) throw new TypeError('Pose reference is required.');
  const base = { modelId: 'sdxl-base-1', prompt: 'Full body illustration of a standing person, one arm raised above the head, the other arm hanging down, neutral background',
    negative: '', width: 768, height: 768, steps: 20, cfg: 6, seed: 401 };
  return [{ ...base, control: { id: 'controlnet-openpose-sdxl', imageId, strength: 0.8, start: 0, end: 1 } }, { ...base }];
}

export function createPoseControlPng(size) {
  if (!Number.isSafeInteger(size) || size < 64 || size > 1024) throw new RangeError('Invalid pose size.');
  const colors = [[255, 80, 40], [255, 180, 30], [200, 255, 30], [60, 255, 100],
    [30, 220, 255], [50, 90, 255], [180, 60, 255]];
  const rows = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x / size, py = y / size;
    for (const [i, [a, b]] of poseLinks.entries()) {
      const [ax, ay] = posePoints[a], [bx, by] = posePoints[b], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(px - ax - t * dx, py - ay - t * dy) < .006) {
        rows.set(colors[i % colors.length], y * (size * 3 + 1) + 1 + x * 3); break;
      }
    }
  }
  const chunk = (name, data) => {
    const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length); out.write(name, 4);
    data.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length); return out;
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
