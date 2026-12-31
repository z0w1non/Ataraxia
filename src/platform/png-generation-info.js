import { crc32, inflateSync } from 'node:zlib';
import { parsePngParameters } from '../domain/png-parameters.js';

const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const maxPng = 64 * 1024 ** 2;
const maxText = 256 * 1024;
const textTypes = new Set(['tEXt', 'zTXt', 'iTXt']);

function chunks(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 20 || bytes.length > maxPng || !bytes.subarray(0, 8).equals(signature)) throw new TypeError('Invalid PNG.');
  const result = [];
  for (let offset = 8; offset < bytes.length;) {
    if (result.length >= 10000 || offset + 12 > bytes.length) throw new TypeError('Invalid PNG chunks.');
    const size = bytes.readUInt32BE(offset), end = offset + size + 12;
    if (end > bytes.length) throw new TypeError('Invalid PNG chunk length.');
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    if (!/^[A-Za-z]{4}$/u.test(type) || crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) throw new TypeError('Invalid PNG chunk CRC.');
    result.push({ type, body: bytes.subarray(offset + 8, end - 4), bytes: bytes.subarray(offset, end) });
    offset = end;
    if (type === 'IEND' && (size !== 0 || offset !== bytes.length)) throw new TypeError('Invalid PNG end.');
  }
  if (result[0]?.type !== 'IHDR' || result.at(-1)?.type !== 'IEND') throw new TypeError('Invalid PNG structure.');
  return result;
}

function makeText(keyword, value) {
  const body = Buffer.concat([Buffer.from(keyword + '\0', 'ascii'), Buffer.alloc(4), Buffer.from(value, 'utf8')]);
  if (body.length > maxText) throw new RangeError('PNG information exceeds limit.');
  const chunk = Buffer.alloc(body.length + 12);
  chunk.writeUInt32BE(body.length); chunk.write('iTXt', 4, 'ascii'); body.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return chunk;
}

export function writePngGenerationInfo(bytes, info) {
  const parts = chunks(bytes);
  const samplerName = { euler: 'Euler', euler_ancestral: 'Euler a', dpmpp_2m: 'DPM++ 2M', dpmpp_sde: 'DPM++ SDE' }[info.sampling.sampler];
  const scheduleName = { normal: 'Normal', karras: 'Karras', simple: 'Simple' }[info.sampling.scheduler];
  const parameters = `${info.prompt}\nNegative prompt: ${info.negative ?? ''}\nSteps: ${info.steps}, Sampler: ${samplerName}, Schedule type: ${scheduleName}, CFG scale: ${info.cfg}, Seed: ${info.seed}, Size: ${info.width}x${info.height}, Model: ${info.modelId}, Model hash: ${info.modelSha256}`;
  const json = JSON.stringify(info);
  const result = Buffer.concat([signature, ...parts.filter(p => p.type !== 'IEND' && !textTypes.has(p.type)).map(p => p.bytes),
    makeText('parameters', parameters), makeText('Ataraxia', json), parts.at(-1).bytes]);
  if (result.length > maxPng) throw new RangeError('PNG exceeds limit.');
  return result;
}

function readText(type, body) {
  const zero = body.indexOf(0);
  if (zero < 1 || zero > 79 || body.length > maxText) return null;
  const key = body.toString('latin1', 0, zero);
  let value = body.subarray(zero + 1), encoding = 'latin1';
  if (type === 'zTXt') {
    if (value[0] !== 0) return null;
    value = inflateSync(value.subarray(1), { maxOutputLength: maxText });
  } else if (type === 'iTXt') {
    if (value.length < 4 || value[0] > 1 || value[1] !== 0) return null;
    const compressed = value[0], languageEnd = value.indexOf(0, 2);
    const translatedEnd = languageEnd < 0 ? -1 : value.indexOf(0, languageEnd + 1);
    if (translatedEnd < 0) return null;
    value = value.subarray(translatedEnd + 1);
    if (compressed) value = inflateSync(value, { maxOutputLength: maxText });
    encoding = 'utf8';
  }
  return { key, value: value.toString(encoding) };
}

// メタデータの破損は画像そのものの利用を妨げない。
export function readPngGenerationInfo(bytes) {
  const values = new Map();
  try {
    for (const part of chunks(bytes)) {
      if (!textTypes.has(part.type)) continue;
      let entry;
      try { entry = readText(part.type, part.body); } catch { continue; }
      if (entry && ['Ataraxia', 'parameters'].includes(entry.key)) {
        if (values.has(entry.key)) values.set(entry.key, null);
        else values.set(entry.key, entry.value);
      }
    }
  } catch { return null; }
  let structured = null;
  try {
    const candidate = JSON.parse(values.get('Ataraxia'));
    if (candidate?.version === 1 && typeof candidate.prompt === 'string' && candidate.prompt.length <= 16000
        && typeof candidate.negative === 'string' && candidate.negative.length <= 16000
        && /^[a-z][a-z0-9-]{0,63}$/u.test(candidate.modelId ?? '') && /^[a-f0-9]{64}$/u.test(candidate.modelSha256 ?? '')
        && Number.isSafeInteger(candidate.seed) && candidate.seed >= 0
        && Number.isSafeInteger(candidate.steps) && candidate.steps >= 1 && candidate.steps <= 100
        && Number.isFinite(candidate.cfg) && candidate.cfg >= 0 && candidate.cfg <= 30
        && [candidate.width, candidate.height].every(n => Number.isSafeInteger(n) && n >= 64 && n <= 2048 && n % 8 === 0)) structured = candidate;
  } catch { /* 外部のテキストは JSON として信頼しない。 */ }
  const parameters = values.get('parameters');
  return structured || parameters ? { structured, parameters: parameters || null,
    ...(!structured && parameters ? { basic: parsePngParameters(parameters) } : {}) } : null;
}
