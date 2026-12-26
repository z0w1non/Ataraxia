import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';

const widths = new Map([['BOOL', 1], ['U8', 1], ['I8', 1], ['F8_E4M3', 1], ['F8_E5M2', 1],
  ['I16', 2], ['U16', 2], ['F16', 2], ['BF16', 2], ['I32', 4], ['U32', 4], ['F32', 4],
  ['I64', 8], ['U64', 8], ['F64', 8]]);
const invalid = () => Object.assign(new Error('Invalid safetensors file.'), { code: 'INVALID_SAFETENSORS' });

// 重み本体を読み込まず、ヘッダー、形状、オフセットと実ファイル長を照合する。
export async function inspectSafetensors(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.safetensors') throw invalid();
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || path.relative(file, await realpath(file)) !== ''
      || !Number.isSafeInteger(info.size) || info.size < 10) throw invalid();
  const handle = await open(file, 'r');
  try {
    async function readExact(length, position) {
      const buffer = Buffer.alloc(length);
      let offset = 0;
      while (offset < length) {
        const { bytesRead } = await handle.read(buffer, offset, length - offset, position + offset);
        if (!bytesRead) throw invalid();
        offset += bytesRead;
      }
      return buffer;
    }
    const length = (await readExact(8, 0)).readBigUInt64LE();
    if (length < 2n || length > 16n * 1024n ** 2n || length + 8n > BigInt(info.size)) throw invalid();
    let header;
    try { header = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readExact(Number(length), 8))); }
    catch { throw invalid(); }
    if (!header || typeof header !== 'object' || Array.isArray(header)) throw invalid();
    const ranges = [];
    for (const [name, tensor] of Object.entries(header)) {
      if (name === '__metadata__') {
        if (!tensor || typeof tensor !== 'object' || Array.isArray(tensor)
            || Object.values(tensor).some(value => typeof value !== 'string')) throw invalid();
        continue;
      }
      const width = widths.get(tensor?.dtype);
      if (!name || !width || !Array.isArray(tensor.shape) || tensor.shape.length > 16
          || tensor.shape.some(n => !Number.isSafeInteger(n) || n < 0)
          || !Array.isArray(tensor.data_offsets) || tensor.data_offsets.length !== 2
          || tensor.data_offsets.some(n => !Number.isSafeInteger(n) || n < 0)) throw invalid();
      const [start, end] = tensor.data_offsets;
      const size = tensor.shape.reduce((n, dimension) => n * BigInt(dimension), BigInt(width));
      if (end < start || BigInt(end - start) !== size) throw invalid();
      ranges.push([start, end]);
    }
    ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let end = 0;
    for (const [start, next] of ranges) { if (start !== end) throw invalid(); end = next; }
    if (!ranges.length || end !== info.size - 8 - Number(length)) throw invalid();
    const after = await handle.stat();
    if (after.size !== info.size || after.mtimeMs !== info.mtimeMs) throw invalid();
    return { bytes: info.size, tensors: ranges.length };
  } finally { await handle.close(); }
}
