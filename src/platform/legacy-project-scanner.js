import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { LEGACY_PROJECT_MIGRATION_MARKER } from '../domain/legacy-project-migration.js';
import { arePathsEqualForPlatform, createNodePathAdapter } from './node-path-adapter.js';

const MAX_PROJECT_COUNT = 2_000;
const MAX_TOTAL_FILE_COUNT = 200_000;
const MAX_FILE_COUNT_PER_PROJECT = 100_000;
const MAX_PROJECT_BYTES = 10 * 1024 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024 * 1024;
const MIGRATION_SCAN_TIMEOUT_MS = 120_000;

async function hashFileInto(hash, filePath, state, signal) {
  signal.throwIfAborted();
  const fileInfo = await lstat(filePath);
  if (!fileInfo.isFile() || fileInfo.isSymbolicLink()) {
    throw Object.assign(new Error('Migration scan refuses links and special files.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
  }
  state.fileCount += 1;
  state.byteLength += fileInfo.size;
  if (state.fileCount > MAX_FILE_COUNT_PER_PROJECT || state.byteLength > MAX_PROJECT_BYTES) {
    throw Object.assign(new RangeError('Legacy project exceeds migration scan limits.'), { code: 'MIGRATION_LIMIT_EXCEEDED' });
  }
  hash.update(`${state.relativePath}\0${fileInfo.size}\0`);
  let actualBytes = 0;
  for await (const chunk of createReadStream(filePath, { signal })) {
    actualBytes += chunk.length;
    if (actualBytes > fileInfo.size) throw Object.assign(new Error('Migration source changed while scanning.'), { code: 'MIGRATION_SOURCE_CHANGED' });
    hash.update(chunk);
  }
  if (actualBytes !== fileInfo.size) throw Object.assign(new Error('Migration source changed while scanning.'), { code: 'MIGRATION_SOURCE_CHANGED' });
  hash.update('\0');
}

async function scanProject(projectPath, budget, signal, migrationMarkerOwnerId, paths) {
  const hash = createHash('sha256');
  const state = { fileCount: 0, byteLength: 0, relativePath: '' };
  async function walk(directory, relativeDirectory) {
    signal.throwIfAborted();
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
    for (const entry of entries) {
      signal.throwIfAborted();
      if (!paths.isSinglePathSegment(entry.name)) {
        throw Object.assign(new Error('Migration scan encountered an invalid entry name.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
      }
      const entryPath = paths.pathApi.join(directory, entry.name);
      const info = await lstat(entryPath);
      if (relativeDirectory === '' && entry.name === LEGACY_PROJECT_MIGRATION_MARKER) {
        if (typeof migrationMarkerOwnerId === 'string' && info.isFile() && !info.isSymbolicLink()
            && await readFile(entryPath, 'utf8') === migrationMarkerOwnerId) continue;
        throw Object.assign(new Error('Migration project is currently being copied.'), { code: 'MIGRATION_IN_PROGRESS' });
      }
      if (info.isSymbolicLink()) throw Object.assign(new Error('Migration scan refuses linked entries.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
      const relativePath = paths.joinPortableRelativePath(relativeDirectory, entry.name);
      if (info.isDirectory()) await walk(entryPath, relativePath);
      else if (info.isFile()) {
        state.relativePath = relativePath;
        await hashFileInto(hash, entryPath, state, signal);
        budget.fileCount += 1;
        budget.byteLength += info.size;
      } else throw Object.assign(new Error('Migration scan refuses special files.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
      if (state.fileCount > MAX_FILE_COUNT_PER_PROJECT || state.byteLength > MAX_PROJECT_BYTES
          || budget.fileCount > MAX_TOTAL_FILE_COUNT || budget.byteLength > MAX_TOTAL_BYTES) {
        throw Object.assign(new RangeError('Legacy project exceeds migration scan limits.'), { code: 'MIGRATION_LIMIT_EXCEEDED' });
      }
    }
  }
  await walk(projectPath, '');
  return { fileCount: state.fileCount, byteLength: state.byteLength, sha256: hash.digest('hex') };
}

async function inspectRoot(root, { allowMissing = false, platform = process.platform, pathApi } = {}) {
  try {
    const info = await lstat(root);
    const canonical = await realpath(root);
    const requested = pathApi.resolve(root);
    const matchesRequested = arePathsEqualForPlatform(canonical, requested, platform);
    if (!info.isDirectory() || info.isSymbolicLink() || !matchesRequested) {
      throw Object.assign(new Error('Migration root must be a real, non-linked directory.'), { code: 'UNSAFE_MIGRATION_ROOT' });
    }
    return canonical;
  } catch (error) {
    if (allowMissing && error?.code === 'ENOENT') return null;
    throw error;
  }
}

export async function scanLegacyProjects(root, { allowMissing = false, platform = process.platform,
  timeoutMs = MIGRATION_SCAN_TIMEOUT_MS, signal: providedSignal, migrationMarkerOwnerId, onlyProjectName } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw new TypeError(`Legacy project scan requires a supported platform. (platform: ${platform})`);
  }
  const paths = createNodePathAdapter({ platform });
  const pathApi = paths.pathApi;
  if (typeof root !== 'string' || !pathApi.isAbsolute(root)) throw new TypeError('Migration root must be an absolute path.');
  if (onlyProjectName !== undefined && (typeof onlyProjectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(onlyProjectName))) {
    throw new TypeError('Migration project selection is invalid.');
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) throw new TypeError('Migration scan timeout must be finite and positive.');
  const signal = providedSignal ?? AbortSignal.timeout(timeoutMs);
  if (typeof signal?.throwIfAborted !== 'function') throw new TypeError('Migration scan requires a deadline cancellation signal.');
  signal.throwIfAborted();
  const canonicalRoot = await inspectRoot(root, { allowMissing, platform, pathApi });
  if (!canonicalRoot) return [];
  const entries = await readdir(canonicalRoot, { withFileTypes: true });
  const projects = entries.filter((entry) => (entry.isDirectory() || entry.isSymbolicLink())
    && (onlyProjectName === undefined || entry.name === onlyProjectName));
  if (projects.length > MAX_PROJECT_COUNT) throw Object.assign(new RangeError('Migration project count exceeds the configured limit.'), { code: 'MIGRATION_LIMIT_EXCEEDED' });
  const result = [];
  const budget = { fileCount: 0, byteLength: 0 };
  for (const entry of projects.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
    signal.throwIfAborted();
    if (entry.isSymbolicLink()) {
      result.push({ name: entry.name, isDirectory: true, isSymbolicLink: true });
      continue;
    }
    result.push({ name: entry.name, isDirectory: true, isSymbolicLink: false,
      ...await scanProject(pathApi.join(canonicalRoot, entry.name), budget, signal, migrationMarkerOwnerId, paths) });
  }
  return result;
}
