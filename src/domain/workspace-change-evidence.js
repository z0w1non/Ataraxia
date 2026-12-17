export function normalizeWorkspaceEvidencePath(value) {
  return String(value).replaceAll('\\', '/').replace(/^\.\//u, '').toLocaleLowerCase('en-US');
}

// Combine committed operations within the current Core run, including repeated edits.
export function getCurrentWorkspaceChanges(history) {
  const entries = Array.isArray(history) ? history : [];
  const operations = new Map();
  const changed = new Set();
  let start = entries.length;
  while (start > 0 && !(entries[start - 1]?.role === 'core' && entries[start - 1].status === 'complete')) start -= 1;
  for (const entry of entries.slice(start)) {
    if (entry?.role !== 'executor' || entry.status !== 'complete') continue;
    for (const path of Array.isArray(entry.files_changed) ? entry.files_changed : []) changed.add(normalizeWorkspaceEvidencePath(path));
    for (const operation of Array.isArray(entry.file_operations) ? entry.file_operations : []) {
      if (typeof operation?.path !== 'string' || !['create', 'modify', 'delete'].includes(operation.action)) continue;
      const key = normalizeWorkspaceEvidencePath(operation.path);
      const prior = operations.get(key);
      operations.set(key, { path: operation.path, existed: prior?.existed ?? operation.action !== 'create',
        exists: operation.action !== 'delete' });
    }
  }
  return { changed, operations: [...operations.values()].flatMap(({ path, existed, exists }) =>
    !existed && !exists ? [] : [{ path, action: !exists ? 'delete' : existed ? 'modify' : 'create' }]) };
}
