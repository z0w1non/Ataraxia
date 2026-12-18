export function findMissingPackagedRuntimeDependencies(dependencies, archiveEntries) {
  if (!dependencies || typeof dependencies !== 'object' || !Array.isArray(archiveEntries)) {
    throw new TypeError('Runtime dependencies and archive entries are required.');
  }
  const entries = new Set(archiveEntries);
  return Object.keys(dependencies).filter((name) => {
    const prefix = `node_modules/${name}/`;
    return !entries.has(`${prefix}package.json`) || !archiveEntries.some((entry) => entry.startsWith(prefix)
      && !entry.slice(prefix.length).startsWith('node_modules/') && /\.(?:js|mjs|cjs)$/u.test(entry));
  }).sort();
}
import path from 'node:path';


export function findMissingPackagedEntryPoints(manifests, archiveEntries) {
  const entries = new Set(archiveEntries);
  const missing = new Set();
  for (const [name, manifest] of Object.entries(manifests)) {
    const targets = [];
    if (typeof manifest.main === 'string') targets.push(manifest.main);
    else if (manifest.exports === undefined) targets.push('index.js');
    const rootExport = manifest.exports && typeof manifest.exports === 'object' && !Array.isArray(manifest.exports)
      && Object.keys(manifest.exports).some((key) => key.startsWith('.')) ? manifest.exports['.'] : manifest.exports;
    function visit(value) {
      if (typeof value === 'string') targets.push(value);
      else if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') {
        for (const [condition, target] of Object.entries(value)) {
          if (['node', 'import', 'require', 'default', 'node-addons'].includes(condition)) visit(target);
        }
      }
    }
    visit(rootExport);
    for (const target of targets) {
      const normalized = path.posix.normalize(target);
      if (target.includes('\\') || path.posix.isAbsolute(normalized) || normalized === '..' || normalized.startsWith('../')
          || !entries.has(`node_modules/${name}/${normalized}`)) missing.add(`${name}:${target.startsWith('./') ? target.slice(2) : target}`);
    }
  }
  return [...missing].sort();
}
