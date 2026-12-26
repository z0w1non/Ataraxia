import { crc32, inflateSync } from 'node:zlib';

export function validateGeneratedPng(bytes) {
  const invalid = () => new Error('Generated PNG is invalid.');
  if (!Buffer.isBuffer(bytes) || bytes.length < 45 || bytes.length > 64 * 1024 ** 2
      || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw invalid();
  let offset = 8, width, height, channels, ended = false, dataEnded = false;
  const data = [];
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) throw invalid();
    const size = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
    if (offset + 12 + size > bytes.length || !/^[A-Za-z]{4}$/u.test(type)) throw invalid();
    const body = bytes.subarray(offset + 8, offset + 8 + size);
    if (crc32(bytes.subarray(offset + 4, offset + 8 + size)) !== bytes.readUInt32BE(offset + 8 + size)) throw invalid();
    if (offset === 8 && type !== 'IHDR') throw invalid();
    if (type === 'IHDR') {
      if (offset !== 8 || size !== 13) throw invalid();
      width = body.readUInt32BE(0); height = body.readUInt32BE(4);
      channels = ({ 2: 3, 6: 4 })[body[9]];
      if (!width || !height || width > 2048 || height > 2048 || body[8] !== 8 || !channels
          || body[10] || body[11] || body[12]) throw invalid();
    } else if (type === 'IDAT') {
      if (dataEnded) throw invalid();
      data.push(body);
    } else {
      if (data.length) dataEnded = true;
      if (type === 'IEND') {
        if (size || !data.length || offset + 12 !== bytes.length) throw invalid();
        ended = true;
      } else if (type[0] === type[0].toUpperCase()) throw invalid();
    }
    offset += size + 12;
  }
  if (!ended) throw invalid();
  const stride = width * channels + 1, expected = stride * height;
  let raw;
  try { raw = inflateSync(Buffer.concat(data), { maxOutputLength: expected }); } catch { throw invalid(); }
  if (raw.length !== expected) throw invalid();
  for (let row = 0; row < height; row++) if (raw[row * stride] > 4) throw invalid();
  return { format: 'png', width, height };
}
