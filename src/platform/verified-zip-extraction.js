import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createInflateRaw } from 'node:zlib';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';

const invalid = () => Object.assign(new Error('Invalid or unverified ZIP asset.'), { code: 'ASSET_INTEGRITY_FAILED' });
export function safeAssetRelativePath(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 240
    && value.split('/').every(part => part && part !== '.' && part !== '..'
      && !/[\\\\<>:"|?*\x00-\x1f]|[. ]$/u.test(part)
      && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu.test(part));
}

// 保存先は呼出元が新規作成した所有ディレクトリに限る。
export async function extractVerifiedZip(archive, destination, files, { signal } = {}) {
  if (!Array.isArray(files) || !files.length || files.length > 10000) throw invalid();
  const expected = new Map();
  for (const file of files) {
    if (!safeAssetRelativePath(file.path) || !/^[a-f0-9]{64}$/u.test(file.sha256)
        || !Number.isSafeInteger(file.bytes) || file.bytes < 0 || expected.has(file.path.toLowerCase())) throw invalid();
    expected.set(file.path.toLowerCase(), file);
  }
  const handle = await open(archive, 'r');
  const read = async (position, size) => {
    const buffer = Buffer.alloc(size);
    const { bytesRead } = await handle.read(buffer, 0, size, position);
    if (bytesRead !== size) throw invalid();
    return buffer;
  };
  const entries = [];
  try {
    const { size } = await handle.stat();
    const tailSize = Math.min(size, 65557);
    const tail = await read(size - tailSize, tailSize);
    let end = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50 && i + 22 + tail.readUInt16LE(i + 20) === tail.length) { end = i; break; }
    }
    if (end < 0 || tail.readUInt16LE(end + 4) || tail.readUInt16LE(end + 6)) throw invalid();
    const count = tail.readUInt16LE(end + 10), centralSize = tail.readUInt32LE(end + 12);
    const centralOffset = tail.readUInt32LE(end + 16);
    if (count !== tail.readUInt16LE(end + 8) || count < files.length || count > 20000 || centralSize > 32 * 1024 ** 2
        || centralOffset + centralSize !== size - tailSize + end) throw invalid();
    const central = await read(centralOffset, centralSize);
    let offset = 0;
    const seen = new Set(), ranges = [];
    for (let index = 0; index < count; index++) {
      signal?.throwIfAborted();
      if (offset + 46 > central.length || central.readUInt32LE(offset) !== 0x02014b50) throw invalid();
      const flags = central.readUInt16LE(offset + 8), method = central.readUInt16LE(offset + 10);
      const compressed = central.readUInt32LE(offset + 20), length = central.readUInt32LE(offset + 24);
      const nameSize = central.readUInt16LE(offset + 28), extra = central.readUInt16LE(offset + 30);
      const comment = central.readUInt16LE(offset + 32), attributes = central.readUInt32LE(offset + 38);
      const localOffset = central.readUInt32LE(offset + 42);
      const type = (attributes >>> 16) & 0xf000;
      if (offset + 46 + nameSize + extra + comment > central.length || flags & ~0x080e || ![0, 8].includes(method)
          || ![0, 0x4000, 0x8000].includes(type)) throw invalid();
      const nameBytes = central.subarray(offset + 46, offset + 46 + nameSize);
      let name;
      try { name = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes); } catch { throw invalid(); }
      const directory = name.endsWith('/');
      const file = expected.get(name.toLowerCase());
      if (directory ? (!safeAssetRelativePath(name.slice(0, -1)) || length !== 0 || compressed !== 0
          || type === 0x8000 || !files.some(item => item.path.startsWith(name)))
        : (!safeAssetRelativePath(name) || !file || file.path !== name || file.bytes !== length || type === 0x4000)) throw invalid();
      if (seen.has(name.toLowerCase())) throw invalid();
      seen.add(name.toLowerCase());
      const local = await read(localOffset, 30);
      if (local.readUInt32LE(0) !== 0x04034b50 || local.readUInt16LE(6) !== flags
          || local.readUInt16LE(8) !== method || local.readUInt16LE(26) !== nameSize
          || !(await read(localOffset + 30, nameSize)).equals(nameBytes)) throw invalid();
      const start = localOffset + 30 + nameSize + local.readUInt16LE(28), finish = start + compressed;
      if (finish > centralOffset || ranges.some(([a, b]) => localOffset < b && finish > a)) throw invalid();
      ranges.push([localOffset, finish]);
      if (!directory) entries.push({ file, start, compressed, method });
      offset += 46 + nameSize + extra + comment;
    }
    if (offset !== central.length || entries.length !== files.length) throw invalid();
  } finally { await handle.close(); }
  for (const { file, start, compressed, method } of entries) {
    signal?.throwIfAborted();
    const target = path.join(destination, ...file.path.split('/'));
    await mkdir(path.dirname(target), { recursive: true });
    const hash = createHash('sha256');
    let length = 0;
    const verify = new Transform({ transform(chunk, _encoding, callback) {
      length += chunk.length;
      if (length > file.bytes) { callback(invalid()); return; }
      hash.update(chunk); callback(null, chunk);
    } });
    const input = compressed ? createReadStream(archive, { start, end: start + compressed - 1 }) : (await import('node:stream')).Readable.from([]);
    const streams = method === 8 ? [input, createInflateRaw(), verify] : [input, verify];
    await pipeline(...streams, createWriteStream(target, { flags: 'wx', mode: 0o600 }), { signal });
    if (length !== file.bytes || hash.digest('hex') !== file.sha256) throw invalid();
  }
}
