import path from 'node:path';
import { createHash } from 'node:crypto';

const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const sha256Pattern = /^[0-9a-f]{64}$/u;
export const LEGACY_PROJECT_MIGRATION_MARKER = '.ataraxia-migration-in-progress';

function normalizedRoot(value, name) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) throw new TypeError(`Migration ${name} must be an absolute path.`);
  return path.resolve(value);
}

function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function validateInventory(project) {
  if (!Number.isSafeInteger(project.fileCount) || project.fileCount < 0
      || !Number.isSafeInteger(project.byteLength) || project.byteLength < 0
      || typeof project.sha256 !== 'string' || !sha256Pattern.test(project.sha256)) {
    throw new TypeError('Migration project inventory is invalid.');
  }
}

export function createLegacyProjectMigrationPlan({ sourceRoot, destinationRoot, sourceProjects, destinationProjects }) {
  const source = normalizedRoot(sourceRoot, 'source root');
  const destination = normalizedRoot(destinationRoot, 'destination root');
  if (!Array.isArray(sourceProjects) || !Array.isArray(destinationProjects)) {
    throw new TypeError('Migration project inventories must be arrays.');
  }
  if (isWithin(source, destination) || isWithin(destination, source)) {
    throw new RangeError('Migration source and destination roots must be disjoint.');
  }

  const targetNames = new Set();
  for (const target of destinationProjects) {
    if (target?.isDirectory && !target.isSymbolicLink && typeof target.name === 'string'
        && projectNamePattern.test(target.name)) targetNames.add(target.name.toLocaleLowerCase('en-US'));
  }
  const seen = new Set();
  const projects = [];
  const excludedProjects = [];
  for (const project of sourceProjects) {
    if (!project?.isDirectory) continue;
    if (project.isSymbolicLink) {
      excludedProjects.push({ name: String(project.name ?? ''), reason: 'symbolic_link' });
      continue;
    }
    if (typeof project.name !== 'string' || !projectNamePattern.test(project.name)) {
      excludedProjects.push({ name: String(project.name ?? ''), reason: 'invalid_project_name' });
      continue;
    }
    const key = project.name.toLocaleLowerCase('en-US');
    if (seen.has(key)) throw new TypeError('Migration source contains case-insensitive duplicate project names.');
    seen.add(key);
    validateInventory(project);
    projects.push({ name: project.name, disposition: targetNames.has(key) ? 'destination_conflict' : 'copy_candidate',
      fileCount: project.fileCount, byteLength: project.byteLength, sha256: project.sha256 });
  }
  projects.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
  excludedProjects.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1
    : left.reason < right.reason ? -1 : left.reason > right.reason ? 1 : 0);
  const copyCandidateCount = projects.filter(({ disposition }) => disposition === 'copy_candidate').length;
  const conflictCount = projects.length - copyCandidateCount;
  const plan = { version: 1, sourceRoot: source, destinationRoot: destination, projects,
    excludedProjects, projectCount: projects.length, copyCandidateCount, conflictCount,
    excludedCount: excludedProjects.length };
  const planSha256 = createHash('sha256').update(JSON.stringify(plan)).digest('hex');
  return Object.freeze({ ...plan, planSha256 });
}
