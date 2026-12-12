import { utf8ByteLength } from './utf8-byte-length.js';

const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const controlCharacters = /[\u0000-\u001f\u007f]/u;
const invalid = (message) => Object.assign(new TypeError(message), { code: 'PERSONAL_MEMORY_INVALID' });
const sizeLimit = (message) => Object.assign(new RangeError(message), { code: 'PERSONAL_MEMORY_SIZE_LIMIT' });

function validateEntry(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw invalid('Personal memory must be an object.');
  for (const key of ['id', 'type', 'path', 'text']) if (!Object.hasOwn(source, key)) throw invalid(`Personal memory is missing '${key}'.`);
  const { id, type, path, text } = source;
  if (typeof id !== 'string' || !idPattern.test(id)) throw invalid('Personal memory ID must be a safe ASCII identifier.');
  if (type !== 'user' && type !== 'context') throw invalid('Personal memory type is unsupported.');
  if (typeof path !== 'string' || path.length > 256 || controlCharacters.test(path)
      || (path && (path.startsWith('/') || path.endsWith('/') || path.split('/').some((part) => !part || part === '.' || part === '..' || part.length > 64)))) {
    throw invalid('Personal memory path is invalid.');
  }
  if (typeof text !== 'string' || !text.trim() || (typeof text.isWellFormed === 'function' && !text.isWellFormed())
      || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) throw invalid('Personal memory text must contain visible Unicode text.');
  if (utf8ByteLength(text) > 8192) throw sizeLimit('Personal memory text exceeds 8 KiB.');
  return { id, type, path: path.trim(), text: text.trim() };
}

export function validatePersonalMemoryCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)
      || catalog.schema_version !== 1 || !Array.isArray(catalog.entries)) throw invalid('Personal memory catalog structure is invalid.');
  if (catalog.entries.length > 256) throw sizeLimit('Personal memory catalog exceeds 256 entries.');
  const ids = new Set();
  const entries = catalog.entries.map(validateEntry);
  for (const entry of entries) {
    const normalized = entry.id.toLowerCase();
    if (ids.has(normalized)) throw invalid(`Personal memory ID is duplicated: ${entry.id}`);
    ids.add(normalized);
  }
  return { schema_version: 1, entries };
}

export function createPersonalMemoryCatalog(entries = []) {
  return validatePersonalMemoryCatalog({ schema_version: 1, entries });
}

export function parsePersonalMemoryCatalog(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) throw invalid('Personal memory catalog JSON is empty.');
  if (utf8ByteLength(jsonText) > 2_097_152) throw sizeLimit('Personal memory catalog JSON exceeds 2 MiB.');
  let parsed;
  try { parsed = JSON.parse(jsonText.replace(/^\uFEFF/u, '')); }
  catch (cause) { throw Object.assign(invalid('Personal memory catalog JSON is malformed.'), { cause }); }
  return validatePersonalMemoryCatalog(parsed);
}

export function findPersonalMemories(catalog, { query = '', path = '', type = '' } = {}) {
  const valid = validatePersonalMemoryCatalog(catalog);
  if (typeof query !== 'string' || typeof path !== 'string' || query.length > 256 || path.length > 256) throw invalid('Personal memory query or path exceeds 256 characters.');
  if (type !== '' && type !== 'user' && type !== 'context') throw invalid('Personal memory search type is invalid.');
  const terms = query.trim().split(/\s+/u).filter(Boolean).map((term) => term.toLocaleLowerCase('en-US'));
  return valid.entries.filter((entry) => {
    if (type && entry.type !== type) return false;
    const normalizedPath = entry.path.toLocaleLowerCase('en-US');
    const normalizedFilter = path.trim().replace(/\/$/u, '').toLocaleLowerCase('en-US');
    if (normalizedFilter && normalizedPath !== normalizedFilter && !normalizedPath.startsWith(`${normalizedFilter}/`)) return false;
    const haystack = `${entry.path}\n${entry.text}`.toLocaleLowerCase('en-US');
    return terms.every((term) => haystack.includes(term));
  }).sort((left, right) => left.path.localeCompare(right.path, 'en', { sensitivity: 'base' })
    || left.id.localeCompare(right.id, 'en', { sensitivity: 'base' }) || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
}

export function setPersonalMemory(catalog, source) {
  const valid = validatePersonalMemoryCatalog(catalog);
  const entry = validateEntry(source);
  const index = valid.entries.findIndex(({ id }) => id === entry.id);
  if (index < 0 && valid.entries.length >= 256) throw sizeLimit('Personal memory catalog exceeds 256 entries.');
  const entries = [...valid.entries];
  if (index < 0) entries.push(entry); else entries[index] = entry;
  return createPersonalMemoryCatalog(entries);
}

export function removePersonalMemory(catalog, id) {
  const valid = validatePersonalMemoryCatalog(catalog);
  if (typeof id !== 'string' || !idPattern.test(id)) throw invalid('Personal memory ID is invalid.');
  return createPersonalMemoryCatalog(valid.entries.filter((entry) => entry.id !== id));
}

export function formatPersonalMemoryForComposer(source) {
  const entry = validateEntry(source);
  const label = entry.path ? `${entry.type} / ${entry.path}` : entry.type;
  return `[Personal memory: ${label}]\n${entry.text}`;
}
