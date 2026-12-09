import { inflateRawSync } from 'node:zlib';

const targetName = Buffer.from('conversations.json', 'ascii');
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  return crc >>> 0;
});

function invalid(message = 'ChatGPT conversation ZIP is malformed or unreadable.') {
  return Object.assign(new TypeError(message), { code: 'CONVERSATION_IMPORT_INVALID' });
}

function limit(message) {
  return Object.assign(new RangeError(message), { code: 'CONVERSATION_IMPORT_SIZE_LIMIT' });
}

function hasTargetBasename(name) {
  return name.length >= targetName.length
    && name.subarray(name.length - targetName.length).equals(targetName)
    && (name.length === targetName.length || name[name.length - targetName.length - 1] === 0x2f);
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

export function readChatGptConversationsZip(archive, {
  maximumArchiveBytes = 268_435_456,
  maximumContentBytes = 16_777_216,
  maximumEntries = 4096,
} = {}) {
  if (!Buffer.isBuffer(archive) || !Number.isSafeInteger(maximumArchiveBytes) || maximumArchiveBytes < 1
      || !Number.isSafeInteger(maximumContentBytes) || maximumContentBytes < 1
      || !Number.isSafeInteger(maximumEntries) || maximumEntries < 1) {
    throw invalid('ChatGPT conversation ZIP input or limits are invalid.');
  }
  if (archive.length > maximumArchiveBytes) throw limit('ChatGPT conversation ZIP exceeds the archive byte limit.');
  const minimumEocd = Math.max(0, archive.length - 22 - 65_535);
  let eocdOffset = -1;
  for (let offset = archive.length - 22; offset >= minimumEocd; offset -= 1) {
    if (archive.readUInt32LE(offset) === 0x06054b50) {
      const commentLength = archive.readUInt16LE(offset + 20);
      if (offset + 22 + commentLength === archive.length) { eocdOffset = offset; break; }
    }
  }
  if (eocdOffset < 0) throw invalid();
  const disk = archive.readUInt16LE(eocdOffset + 4);
  const centralDisk = archive.readUInt16LE(eocdOffset + 6);
  const diskEntries = archive.readUInt16LE(eocdOffset + 8);
  const entryCount = archive.readUInt16LE(eocdOffset + 10);
  const centralSize = archive.readUInt32LE(eocdOffset + 12);
  const centralOffset = archive.readUInt32LE(eocdOffset + 16);
  if (disk !== 0 || centralDisk !== 0 || diskEntries !== entryCount
      || diskEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff
      || centralOffset + centralSize !== eocdOffset) throw invalid();
  if (entryCount > maximumEntries) throw limit('ChatGPT conversation ZIP contains too many entries.');
  const matches = [];
  let cursor = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > eocdOffset || archive.readUInt32LE(cursor) !== 0x02014b50) throw invalid();
    const flags = archive.readUInt16LE(cursor + 8);
    const method = archive.readUInt16LE(cursor + 10);
    const crc = archive.readUInt32LE(cursor + 16);
    const compressedSize = archive.readUInt32LE(cursor + 20);
    const uncompressedSize = archive.readUInt32LE(cursor + 24);
    const nameLength = archive.readUInt16LE(cursor + 28);
    const extraLength = archive.readUInt16LE(cursor + 30);
    const commentLength = archive.readUInt16LE(cursor + 32);
    const startDisk = archive.readUInt16LE(cursor + 34);
    const localOffset = archive.readUInt32LE(cursor + 42);
    const end = cursor + 46 + nameLength + extraLength + commentLength;
    if (end > eocdOffset || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff
        || localOffset === 0xffffffff || startDisk !== 0) throw invalid();
    const name = archive.subarray(cursor + 46, cursor + 46 + nameLength);
    if (hasTargetBasename(name)) matches.push({ flags, method, crc, compressedSize, uncompressedSize, localOffset, name });
    cursor = end;
  }
  if (cursor !== centralOffset + centralSize) throw invalid();
  if (matches.length !== 1) throw invalid('ChatGPT conversation ZIP must contain exactly one conversations.json file.');
  const entry = matches[0];
  if (entry.uncompressedSize < 1 || entry.uncompressedSize > maximumContentBytes) {
    throw limit('ChatGPT conversation ZIP content exceeds the JSON byte limit.');
  }
  const offset = entry.localOffset;
  if (offset + 30 > centralOffset || archive.readUInt32LE(offset) !== 0x04034b50) throw invalid();
  const localFlags = archive.readUInt16LE(offset + 6);
  const localMethod = archive.readUInt16LE(offset + 8);
  const localNameLength = archive.readUInt16LE(offset + 26);
  const localExtraLength = archive.readUInt16LE(offset + 28);
  const dataOffset = offset + 30 + localNameLength + localExtraLength;
  const dataEnd = dataOffset + entry.compressedSize;
  if (localFlags !== entry.flags || localMethod !== entry.method || (entry.flags & 0x2041) !== 0
      || !archive.subarray(offset + 30, offset + 30 + localNameLength).equals(entry.name)
      || dataEnd > centralOffset || ![0, 8].includes(entry.method)) throw invalid();
  const compressed = archive.subarray(dataOffset, dataEnd);
  let content;
  try {
    content = entry.method === 0 ? Buffer.from(compressed)
      : inflateRawSync(compressed, { maxOutputLength: maximumContentBytes });
  } catch (error) {
    if (error?.code === 'ERR_BUFFER_TOO_LARGE') throw limit('ChatGPT conversation ZIP content exceeds the JSON byte limit.');
    throw invalid();
  }
  if (content.length !== entry.uncompressedSize || content.length > maximumContentBytes || crc32(content) !== entry.crc) {
    throw invalid();
  }
  return content;
}
