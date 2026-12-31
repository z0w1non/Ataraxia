import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { classifyModelStructure } from '../domain/model-structure-classification.js';
import { inspectSafetensors } from './safetensors-inspection.js';

const limit = 32 * 1024 ** 2;
const wanted = new Set(['general.architecture', 'general.type', 'adapter.type', 'general.alignment']);
const widths = new Map([[0, 1], [1, 1], [2, 2], [3, 2], [4, 4], [5, 4], [6, 4], [7, 1], [10, 8], [11, 8], [12, 8]]);
const invalid = () => new Error('Unsupported or incomplete model header.');
function ggufHeader(buffer) {
  let offset = 0;
  function take(n) { if (!Number.isSafeInteger(n) || n < 0 || offset + n > buffer.length) throw invalid();
    const start = offset; offset += n; return start; }
  const u32 = () => buffer.readUInt32LE(take(4));
  const u64 = () => { const value = buffer.readBigUInt64LE(take(8)); if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw invalid(); return Number(value); };
  function string(keep = true) { const size = u64(); const start = take(size); return keep ? buffer.toString('utf8', start, start + size) : ''; }
  function value(type, keep = false, depth = 0) {
    if (depth > 2) throw invalid();
    if (type === 8) return string(keep);
    if (type === 9) {
      const element = u32(), count = u64();
      if (count > 2_000_000) throw invalid();
      if (widths.has(element)) take(count * widths.get(element));
      else for (let i = 0; i < count; i++) value(element, false, depth + 1);
      return undefined;
    }
    const width = widths.get(type); if (!width) throw invalid();
    const start = take(width);
    return keep && width <= 4 ? buffer.readUIntLE(start, width) : undefined;
  }
  if (buffer.toString('ascii', take(4), 4) !== 'GGUF' || ![2, 3].includes(u32())) throw invalid();
  const tensors = u64(), pairs = u64();
  if (tensors > 100000 || pairs > 100000) throw invalid();
  const metadata = {};
  for (let i = 0; i < pairs; i++) {
    const key = string(), type = u32();
    const keep = wanted.has(key) || key.endsWith('.pooling_type') || key.endsWith('.block_count') || key.endsWith('.context_length');
    const result = value(type, keep);
    if (keep && result !== undefined) metadata[key] = result;
  }
  const tensorNames = [], tensorOffsets = [];
  for (let i = 0; i < tensors; i++) {
    tensorNames.push(string());
    const dimensions = u32(); if (dimensions > 16) throw invalid();
    take(dimensions * 8); u32(); tensorOffsets.push(u64());
  }
  return { format: 'gguf', metadata, tensorNames, tensorOffsets, headerBytes: offset };
}

// 層外の重みは全てGPUへ載る可能性があるものとして見積もる。
function describeOffload(structure, fileBytes, blockCount) {
  const alignment = structure.metadata['general.alignment'] ?? 32;
  if (!Number.isSafeInteger(blockCount) || blockCount < 1 || blockCount > 4096
      || !Number.isSafeInteger(alignment) || alignment < 1 || alignment > 4096) return null;
  const dataStart = Math.ceil(structure.headerBytes / alignment) * alignment;
  const tensors = structure.tensorNames.map((name, i) => ({ name, offset: structure.tensorOffsets[i] }))
    .sort((a, b) => a.offset - b.offset);
  const layers = Array(blockCount).fill(0);
  let other = 0;
  for (let i = 0; i < tensors.length; i++) {
    const size = (tensors[i + 1]?.offset ?? fileBytes - dataStart) - tensors[i].offset;
    if (!Number.isSafeInteger(size) || size <= 0 || tensors[i].offset < 0) return null;
    const match = /^blk\.(\d+)\./u.exec(tensors[i].name);
    const layer = match ? Number(match[1]) : -1;
    if (layer >= blockCount) return null;
    if (layer < 0) other += size; else layers[layer] += size;
  }
  return layers.every(bytes => bytes > 0) ? { layerBytes: layers, otherBytes: other } : null;
}

export async function inspectModelStructure(file, { resourceShape = false, offloadShape = false } = {}) {
  const extension = path.extname(file).toLowerCase();
  const format = extension === '.gguf' ? 'gguf' : extension === '.safetensors' ? 'safetensors'
    : extension === '.bin' ? 'ggml' : 'unknown';
  const unknown = () => ({ format, candidates: [] });
  if (format === 'unknown' || !path.isAbsolute(file)) return unknown();
  let handle;
  try {
    const before = await lstat(file);
    if (!before.isFile() || before.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') return unknown();
    handle = await open(file, 'r');
    const opened = await handle.stat();
    if ((before.dev !== 0 && opened.dev !== before.dev) || opened.ino !== before.ino || opened.size !== before.size) return unknown();
    async function read(length, position) {
      const buffer = Buffer.alloc(length); let offset = 0;
      while (offset < length) {
        const { bytesRead } = await handle.read(buffer, offset, length - offset, position + offset);
        if (!bytesRead) throw invalid();
        offset += bytesRead;
      }
      return buffer;
    }
    let structure;
    if (format === 'gguf') {
      if (before.size < 8 || (await read(4, 0)).toString('ascii') !== 'GGUF') return unknown();
      const maximum = Math.min(before.size, limit);
      let length = Math.min(maximum, 512 * 1024);
      while (true) {
        try { structure = ggufHeader(await read(length, 0)); break; }
        catch (error) { if (length >= maximum) throw error; length = Math.min(maximum, length * 2); }
      }
    }
    else if (format === 'safetensors') {
      await inspectSafetensors(file);
      const length = (await read(8, 0)).readBigUInt64LE();
      if (length > 16n * 1024n ** 2n) return unknown();
      const header = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await read(Number(length), 8)));
      structure = { format, tensorNames: Object.keys(header).filter(key => key !== '__metadata__') };
    } else {
      // Whisper の GGML ヘッダーは語彙数と音声エンコーダーの寸法を持つ。
      const header = await read(16, 0);
      const magic = header.readUInt32LE(0), vocab = header.readUInt32LE(4), audioContext = header.readUInt32LE(8), audioState = header.readUInt32LE(12);
      structure = { format, metadata: { whisper: magic === 0x67676d6c && vocab >= 50000
        && audioContext >= 1000 && audioContext <= 3000 && [384, 512, 768, 1024, 1280].includes(audioState) } };
    }
    const after = await handle.stat();
    if (after.size !== before.size || after.mtimeMs !== before.mtimeMs) return unknown();
    const classification = classifyModelStructure(structure);
    if (!resourceShape || format !== 'gguf') return classification;
    const architecture = structure.metadata?.['general.architecture'];
    const positive = value => Number.isSafeInteger(value) && value > 0 ? value : null;
    const blockCount = positive(structure.metadata?.[`${architecture}.block_count`]);
    return { ...classification, resource_shape: { modelBytes: before.size,
      blockCount, ...(offloadShape ? { offload: describeOffload(structure, before.size, blockCount) } : {}),
      maxContext: positive(structure.metadata?.[`${architecture}.context_length`]) } };
  } catch { return unknown(); }
  finally { await handle?.close(); }
}

// 一覧取得時の同時 I/O を抑え、変更されていないヘッダーの再読込を避ける。
const cache = new Map();
export async function annotateModelInventory(files) {
  const result = new Array(files.length);
  let next = 0;
  async function worker() {
    while (next < files.length) {
      const index = next++, entry = files[index];
      let analysis;
      try {
        const stat = await lstat(entry.path);
        if (!stat.isFile() || stat.isSymbolicLink()) throw invalid();
        const key = [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':');
        const cached = cache.get(entry.path);
        analysis = cached?.key === key ? cached.analysis : await inspectModelStructure(entry.path);
        if (cache.size >= 4096 && !cache.has(entry.path)) cache.delete(cache.keys().next().value);
        cache.set(entry.path, { key, analysis });
      } catch { /* 判定不能でも探索結果は保持する。 */ }
      result[index] = analysis ? { ...entry, analysis } : entry;
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));
  return result;
}
