import { deflateSync } from 'node:zlib';
import { openPoseJoints, validateOpenPosePeople } from '../domain/openpose-pose.js';

const limbs = [[1, 2], [1, 5], [2, 3], [3, 4], [5, 6], [6, 7], [1, 8], [8, 9], [9, 10],
  [1, 11], [11, 12], [12, 13], [1, 0], [0, 14], [14, 16], [0, 15], [15, 17]];
const colors = [[255,0,0],[255,85,0],[255,170,0],[255,255,0],[170,255,0],[85,255,0],
  [0,255,0],[0,255,85],[0,255,170],[0,255,255],[0,170,255],[0,85,255],
  [0,0,255],[85,0,255],[170,0,255],[255,0,255],[255,0,170],[255,0,85]];

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  const size = Buffer.alloc(4), checksum = Buffer.alloc(4);
  size.writeUInt32BE(data.length); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([size, body, checksum]);
}

// OpenPose の COCO 18 点配色を黒地の制御画像に描画する。
export function renderOpenPoseMap(people, width, height) {
  const checked = validateOpenPosePeople(people);
  if (![width, height].every(n => Number.isSafeInteger(n) && n >= 64 && n <= 2048 && n % 8 === 0)) {
    throw new TypeError('Invalid OpenPose dimensions.');
  }
  const stride = width * 3 + 1, pixels = Buffer.alloc(stride * height);
  const radius = Math.max(2, Math.round(Math.min(width, height) / 128));
  function dot(x, y, color, r = radius) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const px = Math.round(x + dx), py = Math.round(y + dy);
      if (dx * dx + dy * dy > r * r || px < 0 || py < 0 || px >= width || py >= height) continue;
      const offset = py * stride + 1 + px * 3;
      pixels[offset] = color[0]; pixels[offset + 1] = color[1]; pixels[offset + 2] = color[2];
    }
  }
  for (const person of checked) {
    const points = openPoseJoints.map(key => person[key] && [person[key][0] * (width - 1), person[key][1] * (height - 1)]);
    for (const [index, [a, b]] of limbs.entries()) {
      if (!points[a] || !points[b]) continue;
      const [x, y] = points[a], [endX, endY] = points[b];
      const steps = Math.max(1, Math.ceil(Math.hypot(endX - x, endY - y)));
      const color = colors[index].map(channel => Math.round(channel * 0.6));
      for (let i = 0; i <= steps; i++) dot(x + (endX - x) * i / steps, y + (endY - y) * i / steps, color, radius);
    }
    points.forEach((point, i) => { if (point) dot(...point, colors[i], radius + 1); });
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
