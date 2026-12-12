import { createPersonalMemoryCatalog, validatePersonalMemoryCatalog } from '../domain/personal-memory.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

export function createPersonalMemoryStore({ filePath, fileSystem } = {}) {
  if (typeof filePath !== 'string' || !filePath.trim()
      || typeof fileSystem?.readJson !== 'function' || typeof fileSystem?.writeJsonAtomically !== 'function') {
    throw new TypeError('Personal memory store requires filePath and filesystem ports.');
  }
  return Object.freeze({
    async load() {
      try { return validatePersonalMemoryCatalog(await fileSystem.readJson(filePath)); }
      catch (error) {
        if (error?.code === 'ENOENT') return createPersonalMemoryCatalog();
        throw error;
      }
    },
    async save(catalog) {
      const validated = validatePersonalMemoryCatalog(catalog);
      if (utf8ByteLength(JSON.stringify(validated)) > 2_097_152) {
        throw Object.assign(new RangeError('Personal memory catalog exceeds 2 MiB.'), { code: 'PERSONAL_MEMORY_SIZE_LIMIT' });
      }
      await fileSystem.writeJsonAtomically(filePath, validated);
      return validated;
    },
  });
}
