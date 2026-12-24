import path from 'node:path';
import { fileURLToPath } from 'node:url';

function referenceKey(file, title) { return JSON.stringify([file, title]); }

export function mergeCrosswalkExecutionRecords(lines) {
  if (!Array.isArray(lines) || !lines.length) throw new Error('Crosswalk execution records are missing.');
  const records = new Map();
  for (const line of lines) {
    const entries = JSON.parse(line);
    if (!Array.isArray(entries)) throw new TypeError('Invalid crosswalk execution records.');
    for (const [key, status] of entries) {
      if (typeof key !== 'string' || !['passed', 'failed', 'skipped', 'ambiguous'].includes(status)) {
        throw new TypeError('Invalid crosswalk execution record.');
      }
      records.set(key, records.has(key) ? 'ambiguous' : status);
    }
  }
  return records;
}

export function recordTestExecution(records, event, repositoryRoot) {
  if (!(records instanceof Map) || !['test:pass', 'test:fail'].includes(event?.type)) return;
  const data = event.data;
  if (!data || typeof data.file !== 'string' || typeof data.name !== 'string' || data.details?.type === 'suite') return;
  const file = data.file.startsWith('file:') ? fileURLToPath(data.file) : data.file;
  const relative = path.relative(path.resolve(repositoryRoot), path.resolve(repositoryRoot, file)).split(path.sep).join('/');
  if (!relative.startsWith('tests-node/') || relative.includes('../')) return;
  const key = referenceKey(relative, data.name);
  const status = data.skip || data.todo ? 'skipped' : event.type === 'test:pass' ? 'passed' : 'failed';
  records.set(key, records.has(key) ? 'ambiguous' : status);
}

export function assessCrosswalkExecution(cases, records) {
  const counts = { passed: 0, skipped: 0, failed: 0, unobserved: 0 };
  const unresolved = [];
  for (const entry of cases) {
    for (const reference of entry.test_refs ?? []) {
      const status = records.get(referenceKey(reference.path, reference.title)) ?? 'unobserved';
      if (!(status in counts)) counts[status] = 0;
      counts[status] += 1;
      if (status !== 'passed') unresolved.push({ id: entry.id, ...reference, status });
    }
  }
  return { counts, unresolved };
}

export function findUnexpectedCrosswalkSkips(audit, deferredReferences = []) {
  const deferred = new Set(deferredReferences.map(({ path, title }) => referenceKey(path, title)));
  return audit.unresolved.filter(({ path, title, status }) =>
    status === 'skipped' && !deferred.has(referenceKey(path, title)));
}
