import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

const eocdSignature = 0x06054b50;
const centralSignature = 0x02014b50;
const localSignature = 0x04034b50;
const blockTags = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'li', 'td', 'th', 'blockquote']);
const entityPattern = /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/giu;
const epubError = (code, message) => Object.assign(new TypeError(message), { code });

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function decodeMemberName(bytes, utf8) {
  if (!utf8 && bytes.some((byte) => byte > 0x7f)) {
    throw epubError('EPUB_PATH_ENCODING_UNSUPPORTED', 'EPUB archive member names must use UTF-8.');
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw epubError('EPUB_PATH_ENCODING_UNSUPPORTED', 'EPUB archive member name is invalid UTF-8.'); }
}

function validateMemberPath(name) {
  if (!name || name.startsWith('/') || name.includes('\\') || name.includes('\0') || /^[A-Za-z]:/u.test(name)) return false;
  const directory = name.endsWith('/');
  const segments = directory ? name.slice(0, -1).split('/') : name.split('/');
  return segments.length > 0 && segments.every((segment) => segment && segment !== '.' && segment !== '..');
}

function findEndRecord(bytes) {
  const lower = Math.max(0, bytes.length - 65_557);
  for (let offset = bytes.length - 22; offset >= lower; offset -= 1) {
    if (bytes.readUInt32LE(offset) !== eocdSignature) continue;
    const commentLength = bytes.readUInt16LE(offset + 20);
    if (offset + 22 + commentLength === bytes.length) return offset;
  }
  throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB ZIP end record is missing or malformed.');
}

function readArchive(bytes, maximumExpandedBytes) {
  const eocd = findEndRecord(bytes);
  const diskNumber = bytes.readUInt16LE(eocd + 4);
  const centralDisk = bytes.readUInt16LE(eocd + 6);
  const diskEntries = bytes.readUInt16LE(eocd + 8);
  const totalEntries = bytes.readUInt16LE(eocd + 10);
  const centralSize = bytes.readUInt32LE(eocd + 12);
  const centralOffset = bytes.readUInt32LE(eocd + 16);
  if (diskNumber !== 0 || centralDisk !== 0 || diskEntries !== totalEntries
      || totalEntries < 2 || totalEntries > 1024 || totalEntries === 0xffff
      || centralSize === 0xffffffff || centralOffset === 0xffffffff
      || centralOffset + centralSize !== eocd) {
    throw epubError('EPUB_ARCHIVE_LIMIT', 'EPUB archive entry count or central directory is unsupported.');
  }
  const entries = new Map();
  const regions = [];
  let cursor = centralOffset;
  let totalExpanded = 0;
  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > eocd || bytes.readUInt32LE(cursor) !== centralSignature) {
      throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB archive central directory is malformed.');
    }
    const flags = bytes.readUInt16LE(cursor + 8);
    const compression = bytes.readUInt16LE(cursor + 10);
    const expectedCrc = bytes.readUInt32LE(cursor + 16);
    const compressedSize = bytes.readUInt32LE(cursor + 20);
    const expandedSize = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const startDisk = bytes.readUInt16LE(cursor + 34);
    const localOffset = bytes.readUInt32LE(cursor + 42);
    const centralEnd = cursor + 46 + nameLength + extraLength + commentLength;
    if (centralEnd > eocd || startDisk !== 0 || (flags & 0x0001) !== 0 || (flags & 0x0040) !== 0
        || ![0, 8].includes(compression) || compressedSize === 0xffffffff || expandedSize === 0xffffffff
        || localOffset === 0xffffffff) {
      throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB archive member uses unsupported ZIP features.');
    }
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    const name = decodeMemberName(nameBytes, (flags & 0x0800) !== 0);
    if (!validateMemberPath(name)) throw epubError('EPUB_PATH_INVALID', 'EPUB archive contains an unsafe member path.');
    const key = name.toLowerCase();
    if (entries.has(key)) throw epubError('EPUB_DUPLICATE_MEMBER', 'EPUB archive contains duplicate member paths.');
    if (expandedSize > maximumExpandedBytes - totalExpanded) {
      throw epubError('EPUB_EXPANSION_LIMIT', 'EPUB exceeds the expanded EPUB content limit.');
    }
    totalExpanded += expandedSize;
    if (localOffset + 30 > centralOffset || bytes.readUInt32LE(localOffset) !== localSignature) {
      throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB archive local member header is malformed.');
    }
    const localFlags = bytes.readUInt16LE(localOffset + 6);
    const localCompression = bytes.readUInt16LE(localOffset + 8);
    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    const hasDataDescriptor = (flags & 0x0008) !== 0;
    let regionEnd = dataEnd;
    if (!hasDataDescriptor) {
      if (localOffset + 30 > centralOffset || bytes.readUInt32LE(localOffset + 14) !== expectedCrc
          || bytes.readUInt32LE(localOffset + 18) !== compressedSize || bytes.readUInt32LE(localOffset + 22) !== expandedSize) {
        throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB local member sizes or CRC disagree with the central directory.');
      }
    } else {
      let descriptorOffset = dataEnd;
      if (descriptorOffset + 4 <= centralOffset && bytes.readUInt32LE(descriptorOffset) === 0x08074b50) descriptorOffset += 4;
      if (descriptorOffset + 12 > centralOffset || bytes.readUInt32LE(descriptorOffset) !== expectedCrc
          || bytes.readUInt32LE(descriptorOffset + 4) !== compressedSize || bytes.readUInt32LE(descriptorOffset + 8) !== expandedSize) {
        throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB data descriptor disagrees with the central directory.');
      }
      regionEnd = descriptorOffset + 12;
    }
    if (localFlags !== flags || localCompression !== compression || regionEnd > centralOffset
        || !bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength).equals(nameBytes)) {
      throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB archive local and central member headers disagree.');
    }
    regions.push([localOffset, regionEnd]);
    let content;
    try {
      const compressed = bytes.subarray(dataStart, dataEnd);
      content = compression === 0 ? Buffer.from(compressed)
        : inflateRawSync(compressed, { maxOutputLength: maximumExpandedBytes - (totalExpanded - expandedSize) });
    } catch {
      throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB archive member could not be decompressed safely.');
    }
    if (content.byteLength !== expandedSize || crc32(content) !== expectedCrc) {
      throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB archive member failed its size or CRC check.');
    }
    entries.set(key, { name, content, isDirectory: name.endsWith('/') });
    cursor = centralEnd;
  }
  if (cursor !== centralOffset + centralSize) throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB central directory length is inconsistent.');
  regions.sort((left, right) => left[0] - right[0]);
  for (let index = 1; index < regions.length; index += 1) {
    if (regions[index][0] < regions[index - 1][1]) throw epubError('EPUB_ARCHIVE_INVALID', 'EPUB archive members overlap.');
  }
  return entries;
}

function decodeXml(bytes) {
  try {
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le', { fatal: true }).decode(bytes.subarray(2));
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      const swapped = Buffer.from(bytes.subarray(2));
      if (swapped.length % 2) throw new Error('invalid UTF-16 byte length');
      for (let index = 0; index < swapped.length; index += 2) [swapped[index], swapped[index + 1]] = [swapped[index + 1], swapped[index]];
      return new TextDecoder('utf-16le', { fatal: true }).decode(swapped);
    }
    let source = bytes;
    if (source.length >= 3 && source[0] === 0xef && source[1] === 0xbb && source[2] === 0xbf) source = source.subarray(3);
    return new TextDecoder('utf-8', { fatal: true }).decode(source);
  } catch { throw epubError('EPUB_XML_ENCODING_INVALID', 'EPUB XML is not valid UTF-8 or UTF-16 text.'); }
}

function decodeXmlEntities(value) {
  if (/&(?!#x[\da-f]+;|#\d+;|amp;|lt;|gt;|quot;|apos;)/iu.test(value)) {
    throw epubError('EPUB_ENTITY_INVALID', 'EPUB XML contains an unsupported entity reference.');
  }
  const decoded = value.replace(entityPattern, (entity, key) => {
    const lower = key.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    const codePoint = lower.startsWith('#x') ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    if (!Number.isInteger(codePoint) || codePoint < 1 || codePoint > 0x10ffff
        || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      throw epubError('EPUB_ENTITY_INVALID', 'EPUB XML contains an invalid character entity.');
    }
    return String.fromCodePoint(codePoint);
  });
  return decoded;
}

function parseXml(xml, parserTypes, maximumExpandedBytes) {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(xml)) throw epubError('EPUB_DTD_PROHIBITED', 'EPUB XML DTD and entity declarations are prohibited.');
  const validation = parserTypes.XMLValidator.validate(xml, { allowBooleanAttributes: false });
  if (validation !== true) throw epubError('EPUB_XML_INVALID', 'EPUB contains malformed XML.');
  try {
    const parser = new parserTypes.XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '',
      removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, trimValues: false,
      cdataPropName: '#cdata', processEntities: false });
    return parser.parse(xml);
  } catch { throw epubError('EPUB_XML_INVALID', 'EPUB contains unsupported or malformed XML.'); }
}

function nodeChildren(node) {
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).filter(([key, value]) => key !== ':@' && !key.startsWith('#') && Array.isArray(value));
}

function findElements(nodes, name, result = []) {
  if (!Array.isArray(nodes)) return result;
  for (const node of nodes) {
    for (const [tag, children] of nodeChildren(node)) {
      if (tag === name) result.push({ attributes: node[':@'] ?? {}, children });
      findElements(children, name, result);
    }
  }
  return result;
}

function collectText(nodes) {
  if (typeof nodes === 'string') return decodeXmlEntities(nodes);
  if (!Array.isArray(nodes)) return '';
  let text = '';
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    for (const [key, value] of Object.entries(node)) {
      if (key === ':@' || key === '#comment') continue;
      if (key === '#text' || key === '#cdata') text += `${decodeXmlEntities(String(value))} `;
      else if (!['script', 'style'].includes(key.toLowerCase())) text += `${collectText(value)} `;
    }
  }
  return text;
}

function hasNestedBlock(nodes) {
  if (!Array.isArray(nodes)) return false;
  for (const node of nodes) {
    for (const [tag, children] of nodeChildren(node)) {
      if (blockTags.has(tag.toLowerCase()) || hasNestedBlock(children)) return true;
    }
  }
  return false;
}

function extractBlocks(nodes) {
  const blocks = [];
  function visit(items) {
    if (!Array.isArray(items)) return;
    for (const node of items) {
      for (const [tag, children] of nodeChildren(node)) {
        const normalizedTag = tag.toLowerCase();
        if (['script', 'style'].includes(normalizedTag)) continue;
        if (blockTags.has(normalizedTag)) {
          if (!hasNestedBlock(children)) {
            const text = collectText(children).replace(/\s+/gu, ' ').trim();
            if (text) blocks.push(text);
          } else visit(children);
        } else visit(children);
      }
    }
  }
  visit(nodes);
  return blocks.length ? blocks : [collectText(nodes).replace(/\s+/gu, ' ').trim()].filter(Boolean);
}

function safeMemberPath(packagePath, href) {
  if (typeof href !== 'string' || !href.trim() || href.startsWith('/') || href.includes('\\') || href.includes('\0') || /^[A-Za-z][A-Za-z\d+.-]*:/u.test(href)) {
    throw epubError('EPUB_PATH_INVALID', 'EPUB manifest contains an unsafe section path.');
  }
  let decoded;
  try { decoded = decodeURIComponent(href.split(/[?#]/u, 1)[0]); }
  catch { throw epubError('EPUB_PATH_INVALID', 'EPUB manifest contains invalid URI escaping.'); }
  const directory = packagePath.includes('/') ? packagePath.slice(0, packagePath.lastIndexOf('/')) : '';
  const segments = directory ? directory.split('/') : [];
  for (const segment of decoded.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (!segments.length) throw epubError('EPUB_PATH_INVALID', 'EPUB manifest member escapes the archive.');
      segments.pop();
    } else segments.push(segment);
  }
  if (!segments.length || segments.some((segment) => segment.includes('\\') || segment.includes('\0'))) {
    throw epubError('EPUB_PATH_INVALID', 'EPUB manifest resolves to an invalid section path.');
  }
  return segments.join('/');
}

function getAttribute(element, name) {
  const value = element?.attributes?.[name];
  return typeof value === 'string' ? decodeXmlEntities(value) : '';
}

export function createEpubTextExtractor({ parserTypes } = {}) {
  return async function extractEpubText(bytes, { maximumExpandedBytes } = {}) {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 4 || bytes.byteLength > 4_194_304
        || !Number.isSafeInteger(maximumExpandedBytes) || maximumExpandedBytes < 1024 || maximumExpandedBytes > 16_777_216) {
      throw epubError('EPUB_SOURCE_LIMIT', 'EPUB source or expanded content limit is invalid.');
    }
    try {
      const xmlTypes = parserTypes ?? await import('fast-xml-parser');
      const entries = readArchive(Buffer.from(bytes), maximumExpandedBytes);
      const readXml = (name) => {
        const entry = entries.get(name.toLowerCase());
        if (!entry || entry.isDirectory || entry.content.length < 1) throw epubError('EPUB_MEMBER_MISSING', `EPUB XML member is missing: ${name}`);
        const xml = decodeXml(entry.content);
        return { xml, tree: parseXml(xml, xmlTypes, maximumExpandedBytes) };
      };
      const container = entries.get('meta-inf/container.xml');
      if (!container || container.isDirectory) throw epubError('EPUB_CONTAINER_MISSING', 'EPUB container metadata is missing.');
      const rootfile = findElements(readXml('META-INF/container.xml').tree, 'rootfile')
        .find((item) => getAttribute(item, 'full-path'));
      if (!rootfile) throw epubError('EPUB_PACKAGE_MISSING', 'EPUB package document path is missing.');
      const packagePath = getAttribute(rootfile, 'full-path');
      if (!validateMemberPath(packagePath) || packagePath.endsWith('/')) throw epubError('EPUB_PATH_INVALID', 'EPUB package document path is unsafe.');
      const packageEntry = entries.get(packagePath.toLowerCase());
      if (!packageEntry || packageEntry.isDirectory) throw epubError('EPUB_PACKAGE_MISSING', 'EPUB package document is missing.');
      const packageTree = readXml(packagePath).tree;
      const manifest = new Map();
      for (const item of findElements(packageTree, 'item')) {
        const id = getAttribute(item, 'id');
        const href = getAttribute(item, 'href');
        if (!id || !href || manifest.has(id)) throw epubError('EPUB_MANIFEST_INVALID', 'EPUB manifest contains an invalid or duplicate item.');
        manifest.set(id, { member: safeMemberPath(packagePath, href), mediaType: getAttribute(item, 'media-type') });
      }
      const spine = findElements(packageTree, 'spine').at(0);
      const itemRefs = spine ? findElements(spine.children, 'itemref') : [];
      if (itemRefs.length < 1 || itemRefs.length > 512) throw epubError('EPUB_SPINE_LIMIT', 'EPUB reading order is empty or exceeds 512 sections.');
      const sections = [];
      const sourceMembers = [];
      let expandedContentBytes = 0;
      for (const reference of itemRefs) {
        const id = getAttribute(reference, 'idref');
        const resource = manifest.get(id);
        if (!resource || resource.mediaType !== 'application/xhtml+xml') {
          throw epubError('EPUB_SPINE_INVALID', 'EPUB reading order references an unknown or unsupported section.');
        }
        const archiveEntry = entries.get(resource.member.toLowerCase());
        if (!archiveEntry || archiveEntry.isDirectory) throw epubError('EPUB_SECTION_MISSING', 'EPUB reading order references a missing section.');
        const blocks = extractBlocks(readXml(resource.member).tree);
        if (!blocks.length) continue;
        const section = `## ${resource.member}\n${blocks.join('\n')}`;
        expandedContentBytes += new TextEncoder().encode(section).byteLength + (sections.length ? 2 : 0);
        if (expandedContentBytes > maximumExpandedBytes) throw epubError('EPUB_EXPANSION_LIMIT', 'EPUB extracted text exceeds its configured byte limit.');
        sections.push(section);
        sourceMembers.push(resource.member);
      }
      if (!sections.length) throw epubError('EPUB_TEXT_EMPTY', 'EPUB contains no readable text in its reading order.');
      const content = sections.join('\n\n');
      return { content, content_sha256: createHash('sha256').update(content, 'utf8').digest('hex'), source_members: sourceMembers };
    } catch (error) {
      if (typeof error?.code === 'string' && error.code.startsWith('EPUB_')) throw error;
      throw epubError('EPUB_PARSE_FAILED', 'EPUB is malformed or unsupported.');
    }
  };
}
