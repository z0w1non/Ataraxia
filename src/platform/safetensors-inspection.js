import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';

const widths = new Map([['BOOL', 1], ['U8', 1], ['I8', 1], ['F8_E4M3', 1], ['F8_E5M2', 1],
  ['I16', 2], ['U16', 2], ['F16', 2], ['BF16', 2], ['I32', 4], ['U32', 4], ['F32', 4],
  ['I64', 8], ['U64', 8], ['F64', 8]]);
const invalid = () => Object.assign(new Error('Invalid safetensors file.'), { code: 'INVALID_SAFETENSORS' });

// 重み本体を読み込まず、ヘッダー、形状、オフセットと実ファイル長を照合する。
export async function inspectSafetensors(file, { kind } = {}) {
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
    if (kind !== undefined && !['lora', 'controlnet', 'upscale'].includes(kind)) throw invalid();
    if (kind === 'upscale') {
      const tensors = Object.entries(header).filter(([name, tensor]) => name !== '__metadata__'
        && name.endsWith('weight') && Array.isArray(tensor?.shape) && tensor.shape.length === 4);
      // 画像拡大ネットワークの畳み込み重みを要求する。対応方式は実行時にも照合する。
      if (tensors.length < 3 || !tensors.some(([, tensor]) => tensor.shape[1] === 3)) throw invalid();
    }
    if (kind === 'lora') {
      const names = Object.keys(header), keys = new Set(names);
      const paired = names.some(name => name.endsWith('.lora_down.weight') && keys.has(name.replace(/\.lora_down\.weight$/u, '.lora_up.weight'))
        || name.endsWith('.lora_A.weight') && keys.has(name.replace(/\.lora_A\.weight$/u, '.lora_B.weight')));
      if (!paired) throw invalid();
    }
    if (kind === 'controlnet') {
      const names = Object.keys(header);
      const native = names.some(name => name.includes('input_hint_block.')) && names.some(name => name.includes('zero_convs.'));
      const diffusers = names.some(name => name.includes('controlnet_cond_embedding.')) && names.some(name => name.includes('controlnet_down_blocks.'));
      if (!native && !diffusers) throw invalid();
    }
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
