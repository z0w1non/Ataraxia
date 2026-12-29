import { crc32, deflateSync } from 'node:zlib';

// 外部画像を使用せず、正面の顔を合成する。
export function syntheticFace(size) {
  if (!Number.isSafeInteger(size) || size < 64 || size > 768 || size % 8) throw new RangeError('Invalid face size.');
  const rows = Buffer.alloc((size * 3 + 1) * size);
  const ellipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let color = [190, 207, 215];
    if (ellipse(u, v, .5, .99, .38, .27)) color = [65, 90, 120];
    if (ellipse(u, v, .5, .54, .11, .24)) color = [193, 140, 105];
    if (ellipse(u, v, .5, .37, .26, .32)) color = [54, 42, 36];
    if (ellipse(u, v, .5, .41, .22, .27)) color = [221, 169, 130];
    if (ellipse(u, v, .41, .38, .052, .026) || ellipse(u, v, .59, .38, .052, .026)) color = [240, 233, 218];
    if (ellipse(u, v, .41, .38, .019, .023) || ellipse(u, v, .59, .38, .019, .023)) color = [48, 42, 35];
    if (ellipse(u, v, .5, .46, .026, .046)) color = [193, 140, 105];
    if (ellipse(u, v, .5, .54, .078, .018)) color = [140, 65, 62];
    rows.set(color, y * (size * 3 + 1) + 1 + x * 3);
  }
  const chunk = (name, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length); out.write(name, 4); data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length); return out;
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
