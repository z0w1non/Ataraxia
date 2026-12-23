import { validateStructuredStateCatalog } from '../domain/structured-state.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

export function createStructuredStateStore({ filePath, fileSystem } = {}) {
  if (typeof filePath !== 'string' || !filePath || typeof fileSystem?.readJson !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function') throw new TypeError('Structured state store requires filesystem ports.');
  return Object.freeze({
    async load() {
      try { return validateStructuredStateCatalog(await fileSystem.readJson(filePath)); }
      catch (error) { if (error?.code === 'ENOENT') return { schema_version: 1, definitions: [] }; throw error; }
    },
    async save(source) {
      const catalog = validateStructuredStateCatalog(source);
      if (utf8ByteLength(JSON.stringify(catalog)) > 1_048_576) throw new RangeError('Structured state catalog exceeds 1 MiB.');
      await fileSystem.writeJsonAtomically(filePath, catalog);
      return catalog;
    },
  });
}
