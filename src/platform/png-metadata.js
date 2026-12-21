const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const maxMetadataBytes = 1024 * 1024;

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunksOf(input) {
  const bytes = Buffer.from(input);
  if (bytes.length < 20 || bytes.length > 64 * 1024 * 1024 || !bytes.subarray(0, 8).equals(signature)) {
    throw new TypeError('Invalid PNG image.');
  }
  const chunks = [];
  let offset = 8;
  while (offset + 12 <= bytes.length && chunks.length < 10000) {
    const size = bytes.readUInt32BE(offset);
    if (size > bytes.length - offset - 12) throw new TypeError('Invalid PNG chunk length.');
    const end = offset + size + 12;
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, end - 4);
    if (crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) throw new TypeError('Invalid PNG checksum.');
    const separator = type === 'tEXt' ? data.indexOf(0) : -1;
    const keyword = separator > 0 ? data.toString('latin1', 0, separator) : '';
    chunks.push({ type, keyword, data, raw: bytes.subarray(offset, end) });
    offset = end;
    if (type === 'IEND') {
      if (offset !== bytes.length || chunks[0]?.type !== 'IHDR') throw new TypeError('Invalid PNG structure.');
      return chunks;
    }
  }
  throw new TypeError('Incomplete PNG image.');
}

function textChunk(keyword, value) {
  const json = Buffer.from(JSON.stringify(value), 'utf8');
  if (json.length > maxMetadataBytes) throw new RangeError('PNG metadata is too large.');
  const data = Buffer.from(`${keyword}\0${json.toString('base64')}`, 'ascii');
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write('tEXt', 4, 'ascii');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return chunk;
}

export function readPngMetadata(bytes) {
  const matches = chunksOf(bytes).filter((chunk) => chunk.keyword === 'ataraxia');
  if (!matches.length) return null;
  if (matches.length !== 1) throw new TypeError('Duplicate PNG metadata.');
  const data = matches[0].data.subarray('ataraxia'.length + 1);
  const encoded = data.toString('ascii');
  if (data.length > Math.ceil(maxMetadataBytes / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(encoded)) {
    throw new TypeError('Invalid PNG metadata.');
  }
  return JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
}

export function writePngMetadata(bytes, metadata, { characterCard } = {}) {
  const chunks = chunksOf(bytes).filter((chunk) => chunk.keyword !== 'ataraxia' && (!characterCard || chunk.keyword !== 'chara'));
  const end = chunks.pop();
  return Buffer.concat([signature, ...chunks.map((chunk) => chunk.raw), textChunk('ataraxia', metadata),
    ...(characterCard ? [textChunk('chara', characterCard)] : []), end.raw]);
}
