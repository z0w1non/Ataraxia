import { convertSillyTavernCharacterCardJson, convertSillyTavernCharacterCardPngBytes } from './agent-profile-import.js';
import { validateKnowledgeNoteCatalog } from './knowledge-notes.js';
import { utf8ByteLength } from './utf8-byte-length.js';

function fail(code, message) { throw Object.assign(new TypeError(message), { code }); }
function requireHashPort(hashText, code = 'KNOWLEDGE_IMPORT_INVALID') {
  if (typeof hashText !== 'function') fail(code, 'Knowledge import requires a SHA-256 port.');
}

function createNote(title, content, fileName, hashText) {
  const digest = hashText(`${title}\n${content}`);
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)) fail('KNOWLEDGE_IMPORT_INVALID', 'Knowledge import SHA-256 port returned an invalid digest.');
  return { id: `owui-${digest.slice(0, 16)}`, title, content, source: `Open WebUI export: ${fileName}`, keywords: [title],
    secondary_keywords: [], regex_keywords: [], secondary_regex_keywords: [], selective_logic: 'and_any',
    case_sensitive: false, match_whole_words: false, exclude_recursion: false, prevent_recursion: false, enabled: true };
}

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function zipInvalid(code, message, cause) {
  throw Object.assign(new TypeError(message), { code, ...(cause ? { cause } : {}) });
}

function decodeZipName(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch (cause) { zipInvalid('KNOWLEDGE_ZIP_NAME_INVALID', 'Open WebUI archive contains an invalid UTF-8 entry name.', cause); }
}

function equalBytes(left, right) {
  if (left.byteLength !== right.byteLength) return false;
  for (let index = 0; index < left.byteLength; index += 1) if (left[index] !== right[index]) return false;
  return true;
}

function readZipEntryContent(bytes, view, entry, centralDirectoryOffset, inflateRaw) {
  if (entry.compressedSize > bytes.length || entry.uncompressedSize < 1 || entry.uncompressedSize > 16_384) {
    zipInvalid('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI knowledge entry exceeds 16 KiB or is empty.');
  }
  const localOffset = entry.localOffset;
  if (localOffset + 30 > centralDirectoryOffset || view.getUint32(localOffset, true) !== 0x04034b50) {
    zipInvalid('KNOWLEDGE_ZIP_INVALID', 'Open WebUI archive has an invalid local file record.');
  }
  const localFlags = view.getUint16(localOffset + 6, true);
  const localMethod = view.getUint16(localOffset + 8, true);
  const localCrc = view.getUint32(localOffset + 14, true);
  const localCompressedSize = view.getUint32(localOffset + 18, true);
  const localUncompressedSize = view.getUint32(localOffset + 22, true);
  const localNameLength = view.getUint16(localOffset + 26, true);
  const localExtraLength = view.getUint16(localOffset + 28, true);
  const nameStart = localOffset + 30;
  const dataStart = nameStart + localNameLength + localExtraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (localMethod !== entry.method || ((localFlags ^ entry.flags) & 0x0809) !== 0
      || !equalBytes(bytes.subarray(nameStart, nameStart + localNameLength), entry.nameBytes)
      || ((entry.flags & 0x0008) === 0 && (localCrc !== entry.crc || localCompressedSize !== entry.compressedSize
        || localUncompressedSize !== entry.uncompressedSize))
      || dataEnd > centralDirectoryOffset || dataEnd > bytes.length) {
    zipInvalid('KNOWLEDGE_ZIP_INVALID', 'Open WebUI archive local and central records do not match.');
  }
  if (entry.method !== 0 && entry.method !== 8) {
    zipInvalid('KNOWLEDGE_ZIP_COMPRESSION_UNSUPPORTED', 'Open WebUI archive uses an unsupported compression method.');
  }
  try {
    const compressed = bytes.subarray(dataStart, dataEnd);
    const content = entry.method === 0 ? new Uint8Array(compressed)
      : inflateRaw(compressed, { maxOutputLength: 16_385 });
    if (!(content instanceof Uint8Array)) zipInvalid('KNOWLEDGE_ZIP_INTEGRITY_FAILED', 'Open WebUI archive decompressor returned invalid bytes.');
    if (content.length !== entry.uncompressedSize || content.length > 16_384 || crc32(content) !== entry.crc) {
      zipInvalid('KNOWLEDGE_ZIP_INTEGRITY_FAILED', 'Open WebUI archive entry failed its length or CRC check.');
    }
    return content;
  } catch (cause) {
    if (cause?.code?.startsWith('KNOWLEDGE_')) throw cause;
    zipInvalid('KNOWLEDGE_ZIP_INTEGRITY_FAILED', 'Open WebUI archive entry could not be decompressed.', cause);
  }
}

export function convertOpenWebUiKnowledgeZipBytes(input, hashText, inflateRaw) {
  requireHashPort(hashText);
  if (typeof inflateRaw !== 'function') fail('KNOWLEDGE_IMPORT_INVALID', 'Knowledge ZIP import requires a bounded raw-deflate port.');
  if (!(input instanceof Uint8Array) || input.byteLength < 1 || input.byteLength > 16_777_216) {
    fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI Knowledge ZIP must contain between 1 byte and 16 MiB.');
  }
  const bytes = input;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minimumEocd = Math.max(0, bytes.length - 65_557);
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= minimumEocd; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50 && offset + 22 + view.getUint16(offset + 20, true) === bytes.length) {
      eocd = offset; break;
    }
  }
  if (eocd < 0) zipInvalid('KNOWLEDGE_ZIP_INVALID', 'Open WebUI Knowledge export is not a valid ZIP archive.');
  const diskNumber = view.getUint16(eocd + 4, true);
  const directoryDisk = view.getUint16(eocd + 6, true);
  const diskEntries = view.getUint16(eocd + 8, true);
  const totalEntries = view.getUint16(eocd + 10, true);
  const directorySize = view.getUint32(eocd + 12, true);
  const directoryOffset = view.getUint32(eocd + 16, true);
  if (diskNumber !== 0 || directoryDisk !== 0 || diskEntries !== totalEntries
      || totalEntries === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff
      || totalEntries > 128 || directoryOffset + directorySize !== eocd) {
    zipInvalid('KNOWLEDGE_ZIP_INVALID', 'Open WebUI archive layout or entry count is unsupported.');
  }
  const entries = [];
  let cursor = directoryOffset;
  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > eocd || view.getUint32(cursor, true) !== 0x02014b50) {
      zipInvalid('KNOWLEDGE_ZIP_INVALID', 'Open WebUI archive central directory is invalid.');
    }
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const crc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const startDisk = view.getUint16(cursor + 34, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const end = cursor + 46 + nameLength + extraLength + commentLength;
    if (end > eocd || startDisk !== 0 || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff
        || localOffset === 0xffffffff || (flags & 0x0041) !== 0 || (flags & ~(0x080e)) !== 0) {
      zipInvalid('KNOWLEDGE_ZIP_INVALID', 'Open WebUI archive contains unsupported or encrypted entry metadata.');
    }
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    const name = decodeZipName(nameBytes);
    if (!name || name.length > 4096 || name.startsWith('/') || name.includes('\\')
        || /[\u0000-\u001f\u007f]/u.test(name)
        || name.split('/').some((segment) => segment === '.' || segment === '..')) {
      zipInvalid('KNOWLEDGE_IMPORT_NAME_INVALID', 'Open WebUI archive entry name is unsafe.');
    }
    entries.push({ name, nameBytes, flags, method, crc, compressedSize, uncompressedSize, localOffset });
    cursor = end;
  }
  if (cursor !== eocd) zipInvalid('KNOWLEDGE_ZIP_INVALID', 'Open WebUI archive central directory size is inconsistent.');

  const notes = []; const ignoredEntries = []; let totalTextBytes = 0;
  for (const entry of entries) {
    if (entry.name.endsWith('/')) continue;
    const fileName = entry.name.slice(entry.name.lastIndexOf('/') + 1);
    if (!fileName || fileName.length > 128) zipInvalid('KNOWLEDGE_IMPORT_NAME_INVALID', 'Open WebUI archive file name is invalid.');
    if (!/\.txt$/iu.test(fileName)) {
      if (ignoredEntries.length >= 64) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI archive cannot list more than 64 unsupported files.');
      ignoredEntries.push(fileName);
      continue;
    }
    if (notes.length >= 64) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI archive cannot produce more than 64 notes.');
    totalTextBytes += entry.uncompressedSize;
    if (entry.uncompressedSize < 1 || totalTextBytes > 262_144) {
      fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI archive text must be non-empty and at most 256 KiB total.');
    }
    const contentBytes = readZipEntryContent(bytes, view, entry, directoryOffset, inflateRaw);
    let content;
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(contentBytes).replace(/^\uFEFF/u, ''); }
    catch (cause) { throw Object.assign(new TypeError('Open WebUI archive text is not valid UTF-8.'), { code: 'KNOWLEDGE_IMPORT_UTF8_INVALID', cause }); }
    if (!content.trim()) fail('KNOWLEDGE_IMPORT_EMPTY', 'Open WebUI archive text must not be empty.');
    const title = fileName.slice(0, -4);
    const note = createNote(title, content, fileName, hashText);
    notes.push(validateKnowledgeNoteCatalog({ schema_version: 1, notes: [note] }).notes[0]);
  }
  if (!notes.length) fail('KNOWLEDGE_IMPORT_EMPTY', 'Open WebUI Knowledge ZIP contains no supported .txt files.');
  return { source_format: 'Open WebUI Knowledge Base ZIP', notes, ignored_entries: ignoredEntries };
}

export function convertOpenWebUiKnowledgeTextFiles(files, hashText) {
  requireHashPort(hashText);
  if (!Array.isArray(files) || files.length < 1 || files.length > 64) {
    fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI text import requires between 1 and 64 files.');
  }
  let totalBytes = 0;
  const notes = files.map(({ name, bytes } = {}) => {
    if (typeof name !== 'string' || name.length < 1 || name.length > 128 || name === '.' || name === '..'
        || /[\\/\u0000-\u001f\u007f]/u.test(name)) {
      fail('KNOWLEDGE_IMPORT_NAME_INVALID', 'Open WebUI text file name is invalid.');
    }
    const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
    if (!['.md', '.txt'].includes(extension)) fail('KNOWLEDGE_IMPORT_FORMAT_UNSUPPORTED', 'Only Markdown and plain text files are supported by this importer.');
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > 16_384) {
      fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI text file must contain between 1 byte and 16 KiB.');
    }
    totalBytes += bytes.byteLength;
    if (totalBytes > 262_144) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI text files exceed 256 KiB combined.');
    let content;
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/u, ''); }
    catch (cause) { throw Object.assign(new TypeError('Open WebUI text file is not valid UTF-8.'), { code: 'KNOWLEDGE_IMPORT_UTF8_INVALID', cause }); }
    if (!content.trim()) fail('KNOWLEDGE_IMPORT_EMPTY', 'Open WebUI text export must contain non-empty text.');
    const title = name.slice(0, -extension.length);
    const note = createNote(title, content, name, hashText);
    return validateKnowledgeNoteCatalog({ schema_version: 1, notes: [note] }).notes[0];
  });
  return { source_format: 'Open WebUI text exports', notes };
}

export function convertOpenWebUiKnowledgePdfBytes(input, name, extracted, hashText) {
  requireHashPort(hashText);
  if (!(input instanceof Uint8Array) || input.byteLength < 8 || input.byteLength > 4_194_304
      || input[0] !== 0x25 || input[1] !== 0x50 || input[2] !== 0x44 || input[3] !== 0x46 || input[4] !== 0x2d
      || typeof name !== 'string' || !/^[^/\\\u0000-\u001f\u007f]{1,128}\.pdf$/iu.test(name)) {
    fail('KNOWLEDGE_PDF_INVALID', 'Open WebUI PDF source is invalid or exceeds 4 MiB.');
  }
  if (!extracted || typeof extracted !== 'object' || typeof extracted.content !== 'string'
      || !Array.isArray(extracted.source_pages) || extracted.source_pages.length < 1 || extracted.source_pages.length > 512) {
    fail('KNOWLEDGE_PDF_INVALID', 'Open WebUI PDF extraction result is invalid.');
  }
  let priorPage = 0;
  for (const page of extracted.source_pages) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 512 || page <= priorPage) {
      fail('KNOWLEDGE_PDF_INVALID', 'Open WebUI PDF page provenance is invalid or unordered.');
    }
    priorPage = page;
  }
  if (!extracted.content.trim()) fail('KNOWLEDGE_IMPORT_EMPTY', 'Open WebUI PDF contains no extractable text.');
  if (utf8ByteLength(extracted.content) > 16_384) fail('KNOWLEDGE_IMPORT_SIZE_LIMIT', 'Open WebUI PDF extracted text exceeds 16 KiB.');
  const title = name.slice(0, -4);
  const note = createNote(title, extracted.content, name, hashText);
  return { source_format: 'Open WebUI PDF note', notes: [validateKnowledgeNoteCatalog({ schema_version: 1, notes: [note] }).notes[0]],
    ignored_entries: [], source_pages: [...extracted.source_pages] };
}

function worldInfoBoolean(entry, primary, alternate = undefined, defaultValue = false, { allowNull = true } = {}) {
  const field = Object.hasOwn(entry, primary) ? primary : alternate;
  if (!field || entry[field] === undefined) return defaultValue;
  if (entry[field] === null && allowNull) return defaultValue;
  if (typeof entry[field] !== 'boolean') fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info ${primary} must be boolean.`);
  return entry[field];
}

function worldInfoInteger(entry, primary, alternate = undefined) {
  const field = Object.hasOwn(entry, primary) ? primary : alternate;
  if (!field || entry[field] === undefined || entry[field] === null) return null;
  if (!Number.isSafeInteger(entry[field])) fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info ${primary} must be an integer.`);
  return entry[field];
}

function normalizeWorldInfoLogic(value, index) {
  const normalized = new Map([[0, 'and_any'], [1, 'not_all'], [2, 'not_any'], [3, 'and_all'],
    ['0', 'and_any'], ['1', 'not_all'], ['2', 'not_any'], ['3', 'and_all'],
    ['andAny', 'and_any'], ['andAll', 'and_all'], ['notAny', 'not_any'], ['notAll', 'not_all']]);
  const logic = normalized.get(value);
  if (!logic) fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info entry ${index} selectiveLogic is unsupported.`);
  return logic;
}

function worldInfoRegex(source) {
  return /^\/(?<pattern>(?:\\.|[^/])*)\/(?<flags>[a-zA-Z]*)$/u.exec(source);
}

function isSupportedWorldInfoRegex(match) {
  if (!match?.groups.pattern || match.groups.pattern.length > 256
      || ![...match.groups.flags].every((flag, index, all) => 'ims'.includes(flag) && all.indexOf(flag) === index)) return false;
  try { new RegExp(match.groups.pattern, match.groups.flags); return true; }
  catch { return false; }
}

function worldInfoRecursionFlag(entry, name, camel) {
  const extension = entry.extensions && typeof entry.extensions === 'object' && !Array.isArray(entry.extensions) ? entry.extensions : {};
  if (Object.hasOwn(extension, camel) || Object.hasOwn(extension, name)) return worldInfoBoolean(extension, camel, name);
  return worldInfoBoolean(entry, camel, name);
}

export function convertSillyTavernWorldInfoJson(jsonText, sourceName, hashText) {
  requireHashPort(hashText, 'SILLYTAVERN_WORLD_INFO_INVALID');
  if (typeof jsonText !== 'string' || !jsonText.trim() || utf8ByteLength(jsonText) > 4_194_304
      || typeof sourceName !== 'string' || !sourceName.trim()) {
    fail('SILLYTAVERN_WORLD_INFO_INVALID', 'World Info JSON or source name is empty or exceeds its limit.');
  }
  let world;
  try { world = JSON.parse(jsonText.replace(/^\uFEFF/u, '')); }
  catch (cause) { throw Object.assign(new TypeError('World Info JSON is malformed.'), { code: 'SILLYTAVERN_WORLD_INFO_INVALID', cause }); }
  if (!world || typeof world !== 'object' || Array.isArray(world) || !world.entries
      || typeof world.entries !== 'object' || Array.isArray(world.entries)) {
    fail('SILLYTAVERN_WORLD_INFO_INVALID', 'World Info entries must be an object keyed by UID.');
  }
  const sourceEntries = Object.entries(world.entries);
  if (sourceEntries.length > 128) fail('SILLYTAVERN_WORLD_INFO_LIMIT', 'World Info cannot contain more than 128 entries.');
  const sourceDigest = hashText(sourceName);
  if (typeof sourceDigest !== 'string' || !/^[a-f0-9]{64}$/u.test(sourceDigest)) fail('SILLYTAVERN_WORLD_INFO_INVALID', 'World Info SHA-256 port returned an invalid digest.');
  const sourceId = `st-world-${sourceDigest.slice(0, 12)}`;
  const notes = []; const ignoredEntries = [];
  for (const [position, [, entry]] of sourceEntries.entries()) {
    const index = position + 1;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info entry ${index} must be an object.`);
    for (const field of ['key', 'keysecondary']) {
      if (!Array.isArray(entry[field]) || entry[field].some((value) => typeof value !== 'string')) {
        fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info entry ${index} ${field} must be a string array.`);
      }
    }
    if (typeof entry.content !== 'string') fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info entry ${index} content must be a string.`);
    const disabled = worldInfoBoolean(entry, 'disable', undefined, false, { allowNull: false });
    const constant = worldInfoBoolean(entry, 'constant', undefined, false, { allowNull: false });
    const selective = worldInfoBoolean(entry, 'selective', undefined, false, { allowNull: false });
    if (constant) { ignoredEntries.push(`entry ${index} (constant/unconditional)`); continue; }
    if (selective && entry.keysecondary.length === 0) fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info entry ${index} selective requires keysecondary.`);
    const logic = selective ? normalizeWorldInfoLogic(entry.selectiveLogic === undefined ? 'andAny' : entry.selectiveLogic, index) : 'and_any';
    const primaryRegexMatches = entry.key.map((keyword) => worldInfoRegex(keyword));
    const secondaryRegexMatches = entry.keysecondary.map((keyword) => worldInfoRegex(keyword));
    const primary = entry.key.filter((_, index) => !primaryRegexMatches[index]);
    const primaryRegex = entry.key.filter((_, index) => primaryRegexMatches[index]);
    const secondary = entry.keysecondary.filter((_, index) => !secondaryRegexMatches[index]);
    const secondaryRegex = entry.keysecondary.filter((_, index) => secondaryRegexMatches[index]);
    if ([...primaryRegexMatches, ...secondaryRegexMatches].some((match) => match && !isSupportedWorldInfoRegex(match))) {
      ignoredEntries.push(`entry ${index} (unsupported regex syntax or flags)`); continue;
    }
    if (primary.length + primaryRegex.length === 0) { ignoredEntries.push(`entry ${index} (no activation keywords)`); continue; }
    let title = `Entry ${index}`;
    if (entry.comment !== undefined && entry.comment !== null) {
      if (typeof entry.comment !== 'string') fail('SILLYTAVERN_WORLD_INFO_INVALID', `World Info entry ${index} comment must be a string.`);
      if (entry.comment.trim()) title = entry.comment;
    }
    const entryDigest = hashText(`${sourceId}|${index}`);
    if (typeof entryDigest !== 'string' || !/^[a-f0-9]{64}$/u.test(entryDigest)) fail('SILLYTAVERN_WORLD_INFO_INVALID', 'World Info SHA-256 port returned an invalid digest.');
    const suffix = entryDigest.slice(0, 8);
    const scanDepth = worldInfoInteger(entry, 'scanDepth', 'scan_depth');
    const extensions = entry.extensions && typeof entry.extensions === 'object' && !Array.isArray(entry.extensions) ? entry.extensions : {};
    const scanExtension = worldInfoInteger(extensions, 'scanDepth', 'scan_depth');
    const resolvedScanDepth = scanExtension ?? scanDepth;
    if (resolvedScanDepth !== null && (resolvedScanDepth < 0 || resolvedScanDepth > 8)) {
      ignoredEntries.push(`entry ${index} (scan depth outside supported range 0-8)`); continue;
    }
    const note = {
      id: `stl-${suffix}-${String(index).padStart(3, '0')}`, title, content: entry.content,
      source: `SillyTavern World Info: ${sourceName}`, keywords: primary, secondary_keywords: secondary,
      regex_keywords: primaryRegex, secondary_regex_keywords: secondaryRegex,
      selective_logic: logic, case_sensitive: worldInfoBoolean(entry, 'caseSensitive', 'case_sensitive'),
      match_whole_words: worldInfoBoolean(entry, 'matchWholeWords', 'match_whole_words'), scan_depth: resolvedScanDepth,
      exclude_recursion: worldInfoRecursionFlag(entry, 'exclude_recursion', 'excludeRecursion'),
      prevent_recursion: worldInfoRecursionFlag(entry, 'prevent_recursion', 'preventRecursion'), enabled: !disabled,
    };
    notes.push(validateKnowledgeNoteCatalog({ schema_version: 1, notes: [note] }).notes[0]);
  }
  if (notes.length > 64) fail('SILLYTAVERN_WORLD_INFO_LIMIT', 'World Info cannot produce more than 64 knowledge notes.');
  return { source_format: 'sillytavern-world-info-json', notes, ignored_entries: ignoredEntries };
}


function cardBookBoolean(entry, field, fallback = false) {
  if (entry[field] === undefined || entry[field] === null) return fallback;
  if (typeof entry[field] !== 'boolean') fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book ${field} must be boolean.`);
  return entry[field];
}

function cardBookInteger(entry, primary, alternate) {
  const field = Object.hasOwn(entry, primary) ? primary : alternate;
  if (!field || entry[field] === undefined || entry[field] === null) return null;
  if (!Number.isSafeInteger(entry[field])) fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book ${primary} must be an integer.`);
  return entry[field];
}

function cardBookFlag(entry, name, camel) {
  const extensions = entry.extensions && typeof entry.extensions === 'object' && !Array.isArray(entry.extensions) ? entry.extensions : {};
  if (Object.hasOwn(extensions, camel) || Object.hasOwn(extensions, name)) return cardBookBoolean(extensions, camel, cardBookBoolean(extensions, name));
  return cardBookBoolean(entry, camel, cardBookBoolean(entry, name));
}

function isSillyTavernRegexKey(value) { return typeof value === 'string' && /^\/(?:\\.|[^/])*\/[a-zA-Z]*$/u.test(value); }

export function convertSillyTavernCharacterBook({ profileId, sourceFormat, characterBook, hashText } = {}) {
  requireHashPort(hashText, 'SILLYTAVERN_CHARACTER_BOOK_INVALID');
  if (typeof profileId !== 'string' || !/^st-[A-Za-z0-9][A-Za-z0-9._-]{0,56}$/u.test(profileId)
      || !['v1-png', 'v2-png', 'v3-png', 'v1-json', 'v2-json', 'v3-json'].includes(sourceFormat) || !characterBook
      || typeof characterBook !== 'object' || Array.isArray(characterBook) || !Array.isArray(characterBook.entries)) {
    fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', 'SillyTavern Character Book or profile identity is invalid.');
  }
  if (characterBook.entries.length > 128) fail('SILLYTAVERN_CHARACTER_BOOK_LIMIT', 'Character Book cannot contain more than 128 entries.');
  const notes = []; const ignoredEntries = [];
  for (const [position, entry] of characterBook.entries.entries()) {
    const index = position + 1;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} must be an object.`);
    if (typeof entry.content !== 'string' || !Array.isArray(entry.keys) || entry.keys.some((value) => typeof value !== 'string')) {
      fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} has invalid keys or content.`);
    }
    if (entry.constant !== undefined && typeof entry.constant !== 'boolean') fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} constant must be boolean.`);
    if (entry.constant === true) { ignoredEntries.push(`entry ${index} (constant/unconditional)`); continue; }
    if (entry.selective !== undefined && typeof entry.selective !== 'boolean') fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} selective must be boolean.`);
    const selective = entry.selective ?? false;
    let secondary = []; let logic = 'and_any';
    if (selective) {
      if (!Array.isArray(entry.secondary_keys) || entry.secondary_keys.length === 0 || entry.secondary_keys.some((value) => typeof value !== 'string')) {
        fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} selective requires secondary_keys.`);
      }
      secondary = entry.secondary_keys;
      const choices = new Map([['andAny','and_any'],['andAll','and_all'],['notAny','not_any'],['notAll','not_all']]);
      const rawLogic = entry.selectiveLogic ?? 'andAny';
      if (!choices.has(rawLogic)) fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} selectiveLogic is unsupported.`);
      logic = choices.get(rawLogic);
    }
    const split = (values) => { const plain=[]; const regex=[]; let unsupported=false; for (const value of values) {
      if (isSillyTavernRegexKey(value)) { const match=worldInfoRegex(value); if (!isSupportedWorldInfoRegex(match)) unsupported=true; else regex.push(value); } else plain.push(value);
    } return {plain,regex,unsupported}; };
    const primary = split(entry.keys); const secondarySplit = split(secondary);
    if (primary.unsupported || secondarySplit.unsupported) { ignoredEntries.push(`entry ${index} (unsupported regex syntax or flags)`); continue; }
    if (primary.plain.length + primary.regex.length === 0) { ignoredEntries.push(`entry ${index} (no activation keywords)`); continue; }
    if (entry.enabled !== undefined && typeof entry.enabled !== 'boolean') fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} enabled must be boolean.`);
    if (entry.comment !== undefined && entry.comment !== null && typeof entry.comment !== 'string') fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', `Character Book entry ${index} comment must be a string.`);
    const extensions = entry.extensions && typeof entry.extensions === 'object' && !Array.isArray(entry.extensions) ? entry.extensions : {};
    const resolveValue = (primaryField, alternateField) => {
      if (Object.hasOwn(extensions, primaryField) || Object.hasOwn(extensions, alternateField)) return cardBookInteger(extensions, primaryField, alternateField);
      return cardBookInteger(entry, primaryField, alternateField);
    };
    const scanDepth = resolveValue('scan_depth', 'scanDepth');
    if (scanDepth !== null && (scanDepth < 0 || scanDepth > 8)) { ignoredEntries.push(`entry ${index} (scan depth outside supported range 0-8)`); continue; }
    const digest = hashText(`${profileId}|${index}`);
    if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)) fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', 'Character Book SHA-256 port returned an invalid digest.');
    const suffix = digest.slice(0,8);
    const note = { id: `stl-${suffix}-${String(index).padStart(3,'0')}`,
      title: entry.comment?.trim() ? entry.comment : `Entry ${index}`, content: entry.content, source: `SillyTavern Lorebook: ${profileId}`,
      keywords: primary.plain, secondary_keywords: secondarySplit.plain, regex_keywords: primary.regex, secondary_regex_keywords: secondarySplit.regex,
      selective_logic: logic, case_sensitive: cardBookBoolean(extensions, 'case_sensitive', cardBookBoolean(extensions,'caseSensitive',cardBookBoolean(entry,'case_sensitive',cardBookBoolean(entry,'caseSensitive')))),
      match_whole_words: cardBookBoolean(extensions, 'match_whole_words', cardBookBoolean(extensions,'matchWholeWords',cardBookBoolean(entry,'matchWholeWords',cardBookBoolean(entry,'match_whole_words')))),
      scan_depth: scanDepth, exclude_recursion: cardBookFlag(entry,'exclude_recursion','excludeRecursion'),
      prevent_recursion: cardBookFlag(entry,'prevent_recursion','preventRecursion'), enabled: entry.enabled ?? true };
    notes.push(validateKnowledgeNoteCatalog({schema_version:1,notes:[note]}).notes[0]);
  }
  if (notes.length > 64) fail('SILLYTAVERN_CHARACTER_BOOK_LIMIT', 'Character Book cannot produce more than 64 knowledge notes.');
  return {source_format:'sillytavern-character-book',notes,ignored_entries:ignoredEntries};
}

export function convertSillyTavernCharacterCardPngToKnowledgeNotes(bytes, hashText) {
  requireHashPort(hashText, 'SILLYTAVERN_CHARACTER_BOOK_INVALID');
  let converted;
  try { converted = convertSillyTavernCharacterCardPngBytes(bytes, hashText); }
  catch (cause) { throw Object.assign(new TypeError(cause.message), { code: cause.code ?? 'SILLYTAVERN_CHARACTER_BOOK_INVALID', cause }); }
  return convertSillyTavernCharacterBook({ profileId: converted.profile.id, sourceFormat: converted.source_format, characterBook: converted.character_book, hashText });
}


export function convertSillyTavernJsonToKnowledgeNotes(jsonText, sourceName, hashText) {
  requireHashPort(hashText, 'SILLYTAVERN_WORLD_INFO_INVALID');
  if (typeof jsonText !== 'string' || utf8ByteLength(jsonText) > 4_194_304) {
    fail('SILLYTAVERN_WORLD_INFO_LIMIT', 'SillyTavern JSON exceeds the 4 MiB limit.');
  }
  let document;
  try { document = JSON.parse(jsonText.replace(/^\uFEFF/u, '')); }
  catch { return convertSillyTavernWorldInfoJson(jsonText, sourceName, hashText); }
  const cardData = document && typeof document === 'object' && !Array.isArray(document)
    ? (document.data && typeof document.data === 'object' && !Array.isArray(document.data) ? document.data : document) : null;
  if (cardData && Object.hasOwn(cardData, 'character_book')) {
    const card = convertSillyTavernCharacterCardJson(jsonText, hashText);
    if (!card.character_book || typeof card.character_book !== 'object' || Array.isArray(card.character_book)) {
      fail('SILLYTAVERN_CHARACTER_BOOK_INVALID', 'Character Card does not contain a valid character_book.');
    }
    return convertSillyTavernCharacterBook({ profileId: card.profile.id, sourceFormat: card.source_format, characterBook: card.character_book, hashText });
  }
  return convertSillyTavernWorldInfoJson(jsonText, sourceName, hashText);
}
