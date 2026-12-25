import { LIBRARY_SNAPSHOT_CATEGORIES as catalogs, PROJECT_LIBRARY_CATEGORIES, MAX_LIBRARY_SNAPSHOT_BYTES } from '../domain/library-snapshot.js';
const projectCatalogs = new Set(PROJECT_LIBRARY_CATEGORIES);

// 保存先は利用者のファイル選択で決める。
export function createLibraryJsonExport({ selectDestination, write } = {}) {
  if (![selectDestination, write].every(port => typeof port === 'function')) throw new TypeError('Export ports are required.');
  let selecting = false;
  return async function exportLibrary({ category, project, entries } = {}) {
    if (typeof category !== 'string' || !Object.hasOwn(catalogs, category) || !Array.isArray(entries) || entries.length > 4096
        || (projectCatalogs.has(category) && (typeof project !== 'string' || !project.trim() || project.length > 256))
        || (!projectCatalogs.has(category) && project != null)) throw new TypeError('Invalid library export.');
    const json = JSON.stringify({ format: 'ataraxia-library', version: 1, category,
      scope: projectCatalogs.has(category) ? { kind: 'project', name: project } : { kind: category === 'memory' ? 'personal' : 'global' }, entries }, null, 2);
    if (new TextEncoder().encode(json).byteLength > MAX_LIBRARY_SNAPSHOT_BYTES) throw new TypeError('Library export is too large.');
    if (selecting) throw new Error('A library export is already in progress.');
    selecting = true;
    try {
      const destination = await selectDestination({ format: 'json', fileName: catalogs[category] + '.json', title: 'ライブラリを書き出す' });
      if (!destination) return { status: 'cancelled' };
      await write(destination.path, json);
      return { status: 'saved', fileName: destination.fileName };
    } finally { selecting = false; }
  };
}
