import { deflateSync } from 'node:zlib';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const sizes = [16, 24, 32, 48, 64, 128, 256];
const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function chunk(type, data) {
  const name = Buffer.from(type);
  const payload = Buffer.concat([name, data]);
  let crc = 0xffffffff;
  for (const byte of payload) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length, 0);
  payload.copy(result, 4);
  result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, result.length - 4);
  return result;
}

function inRoundedTile(x, y, inset, radius) {
  const nearestX = Math.max(inset + radius, Math.min(256 - inset - radius, x));
  const nearestY = Math.max(inset + radius, Math.min(256 - inset - radius, y));
  return (x - nearestX) ** 2 + (y - nearestY) ** 2 <= radius ** 2;
}

function inPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// セリフを残し、小さいサイズでも横棒が読める字形にする。
const letter = [[125, 42], [132, 42], [196, 190], [203, 201], [214, 205], [214, 210],
  [150, 210], [150, 205], [162, 201], [165, 195], [151, 160], [94, 160],
  [80, 193], [79, 199], [86, 203], [99, 205], [99, 210], [42, 210], [42, 205],
  [54, 201], [64, 189]];
const counter = [[122, 88], [98, 148], [146, 148]];

function renderPng(size) {
  const samples = 4;
  const rows = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let red = 0, green = 0, blue = 0, count = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = (x + (sx + 0.5) / samples) * 256 / size;
          const py = (y + (sy + 0.5) / samples) * 256 / size;
          if (!inRoundedTile(px, py, 8, 48)) continue;
          const color = !inRoundedTile(px, py, 12, 44) ? [72, 66, 56]
            : inPolygon(px, py, letter) && !inPolygon(px, py, counter) ? [35, 32, 27] : [246, 236, 215];
          red += color[0]; green += color[1]; blue += color[2]; count++;
        }
      }
      const offset = y * (1 + size * 4) + 1 + x * 4;
      if (count) {
        rows[offset] = Math.round(red / count);
        rows[offset + 1] = Math.round(green / count);
        rows[offset + 2] = Math.round(blue / count);
        rows[offset + 3] = Math.round(255 * count / (samples * samples));
      }
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

export function createApplicationIconAssets() {
  const images = sizes.map(renderPng);
  const directory = Buffer.alloc(6 + sizes.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  let offset = directory.length;
  images.forEach((image, index) => {
    const entry = 6 + index * 16;
    directory[entry] = directory[entry + 1] = sizes[index] === 256 ? 0 : sizes[index];
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(image.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  return { png: images.at(-1), ico: Buffer.concat([directory, ...images]), sizes: [...sizes] };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const directory = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'branding');
  const { png, ico } = createApplicationIconAssets();
  await writeFile(join(directory, 'ataraxia-app-icon.png'), png);
  await writeFile(join(directory, 'ataraxia-app-icon.ico'), ico);
}
