import { createAgentProfileCatalog, validateAgentProfileCatalog } from '../domain/agent-profile.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

export function createAgentProfileStore({ filePath, fileSystem } = {}) {
  if (typeof filePath !== 'string' || !filePath.trim()
      || typeof fileSystem?.readJson !== 'function' || typeof fileSystem?.writeJsonAtomically !== 'function') {
    throw new TypeError('Agent profile store requires filePath and filesystem ports.');
  }
  return Object.freeze({
    async load() {
      try { return validateAgentProfileCatalog(await fileSystem.readJson(filePath)); }
      catch (error) { if (error?.code === 'ENOENT') return createAgentProfileCatalog(); throw error; }
    },
    async save(source) {
      const catalog = validateAgentProfileCatalog(source);
      if (utf8ByteLength(JSON.stringify(catalog)) > 1_048_576) {
        throw Object.assign(new RangeError('Agent profile catalog JSON exceeds 1 MiB.'), { code: 'AGENT_PROFILE_SIZE_LIMIT' });
      }
      await fileSystem.writeJsonAtomically(filePath, catalog);
      return catalog;
    },
  });
}
