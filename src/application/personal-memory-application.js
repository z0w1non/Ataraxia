import {
  createPersonalMemoryCatalog, findPersonalMemories, formatPersonalMemoryForComposer,
  parsePersonalMemoryCatalog, validatePersonalMemoryCatalog,
} from '../domain/personal-memory.js';

export function createPersonalMemoryApplication({ loadCatalog, saveCatalog, hashText } = {}) {
  if (typeof loadCatalog !== 'function' || typeof saveCatalog !== 'function') throw new TypeError('Personal memory application ports are incomplete.');
  if (typeof hashText !== 'function') throw new TypeError('Personal memory application requires a hash port.');
  const fingerprint = (catalog) => {
    const value = hashText(JSON.stringify(catalog));
    if (typeof value !== 'string' || !/^[a-f0-9]{64}$/u.test(value)) throw new TypeError('Personal memory hash port returned an invalid SHA-256 digest.');
    return value;
  };
  async function currentCatalog() {
    const value = await loadCatalog();
    if (value === null || value === undefined) return createPersonalMemoryCatalog();
    return validatePersonalMemoryCatalog(value);
  }
  async function prepareManagement() {
    const catalog = await currentCatalog();
    return { catalog, fingerprint: fingerprint(catalog) };
  }
  async function saveReviewed({ fingerprint: expected, json } = {}) {
    if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/u.test(expected)) {
      throw Object.assign(new TypeError('Personal memory review fingerprint is invalid.'), { code: 'PERSONAL_MEMORY_REVIEW_INVALID' });
    }
    const current = await currentCatalog();
    if (fingerprint(current) !== expected) throw Object.assign(new Error('Personal memory catalog changed during review.'), { code: 'PERSONAL_MEMORY_STALE' });
    const reviewed = parsePersonalMemoryCatalog(json);
    const saved = await saveCatalog(reviewed);
    return { status: 'saved', catalog: validatePersonalMemoryCatalog(saved ?? reviewed) };
  }
  return Object.freeze({
    prepareManagement,
    saveReviewed,
    async manage({ edit } = {}) {
      if (typeof edit !== 'function') throw new TypeError('Personal memory review port is required.');
      const preview = await prepareManagement();
      const json = await edit(JSON.stringify(preview.catalog, null, 2));
      if (json === null || json === undefined) return { status: 'cancelled', catalog: preview.catalog };
      return saveReviewed({ fingerprint: preview.fingerprint, json });
    },
    async search(filters = {}) { return findPersonalMemories(await currentCatalog(), filters); },
    async getInsertionCandidates(filters = {}) {
      const entries = findPersonalMemories(await currentCatalog(), filters);
      return entries.length ? { status: 'ready', entries } : { status: 'empty', entries: [] };
    },
    async formatInsertion(id) {
      if (typeof id !== 'string') return null;
      const catalog = await currentCatalog();
      const entries = catalog.entries.filter((entry) => entry.id === id);
      if (entries.length !== 1) return null;
      return { id, type: entries[0].type, path: entries[0].path, text: formatPersonalMemoryForComposer(entries[0]) };
    },
  });
}
