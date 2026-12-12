import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, open, readFile, readdir, realpath, rm, rmdir, unlink, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { LEGACY_PROJECT_MIGRATION_MARKER } from '../domain/legacy-project-migration.js';
import { scanLegacyProjects } from './legacy-project-scanner.js';
import { arePathsEqualForPlatform, createNodePathAdapter } from './node-path-adapter.js';

const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;

function samePath(left, right, platform) { return arePathsEqualForPlatform(left, right, platform); }

async function ensureRealDirectory(directoryPath, platform, pathApi) {
  const requested = pathApi.resolve(directoryPath);
  let ancestor = requested;
  while (true) {
    try {
      const info = await lstat(ancestor);
      const canonical = await realpath(ancestor);
      if (!info.isDirectory() || info.isSymbolicLink() || !samePath(canonical, ancestor, platform)) {
        throw Object.assign(new Error('Migration destination path must not pass through a linked directory.'), { code: 'UNSAFE_MIGRATION_ROOT' });
      }
      break;
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
      const parent = pathApi.dirname(ancestor);
      if (parent === ancestor) throw error;
      ancestor = parent;
    }
  }
  await mkdir(requested, { recursive: true });
  const info = await lstat(requested);
  const canonical = await realpath(requested);
  if (!info.isDirectory() || info.isSymbolicLink() || !samePath(canonical, requested, platform)) {
    throw Object.assign(new Error('Migration destination root is not a real directory.'), { code: 'UNSAFE_MIGRATION_ROOT' });
  }
}

async function assertTreeContainsNoLinks(directoryPath, pathApi, signal = AbortSignal.timeout(30_000)) {
  signal.throwIfAborted();
  const entries = await readdir(directoryPath, { withFileTypes: true });
  for (const entry of entries) {
    signal.throwIfAborted();
    const entryPath = pathApi.join(directoryPath, entry.name);
    const info = await lstat(entryPath);
    if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) {
      throw Object.assign(new Error('Migration cleanup refuses links and special files.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
    }
    if (info.isDirectory()) await assertTreeContainsNoLinks(entryPath, pathApi, signal);
  }
}

async function removeTreeContents(directoryPath, pathApi, { signal, preserveMarker = false, root = true } = {}) {
  signal.throwIfAborted();
  const entries = await readdir(directoryPath, { withFileTypes: true });
  for (const entry of entries) {
    signal.throwIfAborted();
    if (root && preserveMarker && entry.name === LEGACY_PROJECT_MIGRATION_MARKER) continue;
    const entryPath = pathApi.join(directoryPath, entry.name);
    const info = await lstat(entryPath);
    if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) {
      throw Object.assign(new Error('Migration cleanup refuses links and special files.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
    }
    if (info.isDirectory()) {
      await removeTreeContents(entryPath, pathApi, { signal, root: false });
      await rmdir(entryPath);
    } else await unlink(entryPath);
  }
}

async function removeOwnedPartialProject(projectPath, ownerId, platform, pathApi) {
  let info;
  try { info = await lstat(projectPath); }
  catch (error) { if (error?.code === 'ENOENT') return; throw error; }
  if (!info.isDirectory() || info.isSymbolicLink()) throw Object.assign(new Error('Migration cleanup cannot prove project ownership.'), { code: 'MIGRATION_CLEANUP_UNSAFE' });
  const markerPath = pathApi.join(projectPath, LEGACY_PROJECT_MIGRATION_MARKER);
  const markerInfo = await lstat(markerPath);
  if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || await readFile(markerPath, 'utf8') !== ownerId) {
    throw Object.assign(new Error('Migration cleanup owner marker did not match.'), { code: 'MIGRATION_CLEANUP_UNSAFE' });
  }
  const cleanupSignal = AbortSignal.timeout(30_000);
  await assertTreeContainsNoLinks(projectPath, pathApi, cleanupSignal);
  const canonical = await realpath(projectPath);
  if (!samePath(canonical, pathApi.resolve(projectPath), platform)) throw Object.assign(new Error('Migration cleanup refuses a redirected project path.'), { code: 'MIGRATION_CLEANUP_UNSAFE' });
  await removeTreeContents(projectPath, pathApi, { signal: cleanupSignal, preserveMarker: true });
  if (await readFile(markerPath, 'utf8') !== ownerId) throw Object.assign(new Error('Migration cleanup owner marker changed.'), { code: 'MIGRATION_CLEANUP_UNSAFE' });
  await unlink(markerPath);
  await rmdir(projectPath);
}

async function copyTree(sourcePath, destinationPath, state, { isProjectRoot = false, signal, platform, paths } = {}) {
  const entries = await readdir(sourcePath, { withFileTypes: true });
  entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
  for (const entry of entries) {
    signal.throwIfAborted();
    if (!paths.isSinglePathSegment(entry.name)) {
      throw Object.assign(new Error('Migration copy encountered an invalid entry name.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
    }
    if (isProjectRoot && entry.name === LEGACY_PROJECT_MIGRATION_MARKER) {
      throw Object.assign(new Error('Legacy project uses a reserved migration marker filename.'), { code: 'MIGRATION_RESERVED_ENTRY' });
    }
    const sourceEntry = paths.pathApi.join(sourcePath, entry.name);
    const destinationEntry = paths.pathApi.join(destinationPath, entry.name);
    const info = await lstat(sourceEntry);
    if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) {
      throw Object.assign(new Error('Migration copy refuses links and special files.'), { code: 'UNSAFE_MIGRATION_ENTRY' });
    }
    if (info.isDirectory()) {
      await mkdir(destinationEntry, { recursive: false });
      await copyTree(sourceEntry, destinationEntry, state, { signal, platform, paths });
      continue;
    }
    if (state.fileCount >= state.expectedFileCount) {
      throw Object.assign(new Error('Migration source grew beyond its reviewed file count.'), { code: 'MIGRATION_SOURCE_CHANGED' });
    }
    if (state.byteLength + info.size > state.expectedByteLength) {
      throw Object.assign(new Error('Migration source grew beyond its reviewed byte count.'), { code: 'MIGRATION_SOURCE_CHANGED' });
    }
    let copiedBytes = 0;
    const byteLimit = state.expectedByteLength - state.byteLength;
    const sourceHandle = await open(sourceEntry, 'r');
    try {
      const openedInfo = await sourceHandle.stat();
      const currentPathInfo = await lstat(sourceEntry);
      const canonicalBefore = await realpath(sourceEntry);
      if (!openedInfo.isFile() || !currentPathInfo.isFile() || currentPathInfo.isSymbolicLink()
          || !samePath(canonicalBefore, paths.pathApi.resolve(sourceEntry), platform)
          || openedInfo.size !== info.size || currentPathInfo.size !== info.size) {
        throw Object.assign(new Error('Migration source changed while opening a file.'), { code: 'MIGRATION_SOURCE_CHANGED' });
      }
      const limiter = new Transform({ transform(chunk, encoding, callback) {
        copiedBytes += chunk.length;
        callback(copiedBytes > byteLimit ? Object.assign(new Error('Migration source grew during copy.'), { code: 'MIGRATION_SOURCE_CHANGED' }) : null, chunk);
      } });
      await pipeline(sourceHandle.createReadStream({ autoClose: false, signal }), limiter,
        createWriteStream(destinationEntry, { flags: 'wx' }), { signal });
      const after = await lstat(sourceEntry);
      const canonicalAfter = await realpath(sourceEntry);
      const finalHandleInfo = await sourceHandle.stat();
      if (!after.isFile() || after.isSymbolicLink() || !samePath(canonicalAfter, paths.pathApi.resolve(sourceEntry), platform)
          || after.size !== info.size || finalHandleInfo.size !== info.size || copiedBytes !== info.size) {
        throw Object.assign(new Error('Migration source changed while copying.'), { code: 'MIGRATION_SOURCE_CHANGED' });
      }
    } finally {
      await sourceHandle.close();
    }
    state.byteLength += copiedBytes;
    state.fileCount += 1;
  }
}

export async function copyLegacyProject({ sourceRoot, destinationRoot, project, createOwnerId = randomUUID,
  scanProjects = scanLegacyProjects, signal = AbortSignal.timeout(120_000), platform = process.platform }) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw new TypeError(`Legacy project copy requires a supported platform. (platform: ${platform})`);
  }
  const paths = createNodePathAdapter({ platform });
  const pathApi = paths.pathApi;
  if (!pathApi.isAbsolute(sourceRoot) || !pathApi.isAbsolute(destinationRoot) || !projectNamePattern.test(project?.name ?? '')
      || !Number.isSafeInteger(project.fileCount) || project.fileCount < 0
      || !Number.isSafeInteger(project.byteLength) || project.byteLength < 0
      || !/^[0-9a-f]{64}$/u.test(project.sha256 ?? '') || typeof createOwnerId !== 'function'
      || typeof signal?.throwIfAborted !== 'function') {
    throw new TypeError('Legacy project copy request is invalid.');
  }
  signal.throwIfAborted();
  await ensureRealDirectory(destinationRoot, platform, pathApi);
  const sourcePath = pathApi.join(pathApi.resolve(sourceRoot), project.name);
  const targetPath = pathApi.join(pathApi.resolve(destinationRoot), project.name);
  const sourceInfo = await lstat(sourcePath);
  const sourceCanonical = await realpath(sourcePath);
  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink() || !samePath(sourceCanonical, sourcePath, platform)) {
    throw Object.assign(new Error('Migration source project is not a real directory.'), { code: 'UNSAFE_MIGRATION_ROOT' });
  }
  signal.throwIfAborted();
  await mkdir(targetPath, { recursive: false });
  const ownerId = createOwnerId();
  if (typeof ownerId !== 'string' || !/^[0-9a-f-]{16,64}$/iu.test(ownerId)) {
    await rm(targetPath, { recursive: false, force: false });
    throw new TypeError('Migration copy owner ID is invalid.');
  }
  const ownerToken = `${process.pid}:${ownerId}`;
  const markerPath = pathApi.join(targetPath, LEGACY_PROJECT_MIGRATION_MARKER);
  try {
    await writeFile(markerPath, ownerToken, { encoding: 'utf8', flag: 'wx' });
    const state = { fileCount: 0, byteLength: 0, expectedFileCount: project.fileCount,
      expectedByteLength: project.byteLength };
    await copyTree(sourcePath, targetPath, state, { isProjectRoot: true, signal, platform, paths });
    if (state.fileCount !== project.fileCount || state.byteLength !== project.byteLength) {
      throw Object.assign(new Error('Migration source file inventory changed after review.'), { code: 'MIGRATION_SOURCE_CHANGED' });
    }
    const verifiedProjects = await scanProjects(destinationRoot, { migrationMarkerOwnerId: ownerToken,
      onlyProjectName: project.name, signal, platform });
    const verified = verifiedProjects.find(({ name }) => name === project.name);
    if (!verified || verified.name !== project.name || verified.fileCount !== project.fileCount
        || verified.byteLength !== project.byteLength || verified.sha256 !== project.sha256) {
      throw Object.assign(new Error('Copied project hash did not match its reviewed plan.'), { code: 'MIGRATION_COPY_VERIFICATION_FAILED' });
    }
    await unlink(markerPath);
    return { name: project.name, fileCount: verified.fileCount, byteLength: verified.byteLength, sha256: verified.sha256 };
  } catch (error) {
    try { await removeOwnedPartialProject(targetPath, ownerToken, platform, pathApi); }
    catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Migration copy failed and its partial project could not be safely removed.');
    }
    throw error;
  }
}

function defaultIsProcessAlive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) {
    if (error?.code === 'ESRCH') return false;
    if (error?.code === 'EPERM') return true;
    throw error;
  }
}

export async function recoverIncompleteLegacyProject({ destinationRoot, projectName, expectedOwnerToken,
  isProcessAlive = defaultIsProcessAlive, platform = process.platform }) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw new TypeError(`Incomplete migration recovery requires a supported platform. (platform: ${platform})`);
  }
  const pathApi = createNodePathAdapter({ platform }).pathApi;
  const ownerMatch = typeof expectedOwnerToken === 'string'
    ? /^(\d{1,10}):([0-9a-f-]{16,64})$/iu.exec(expectedOwnerToken) : null;
  if (typeof destinationRoot !== 'string' || !pathApi.isAbsolute(destinationRoot)
      || !projectNamePattern.test(projectName ?? '') || !ownerMatch || typeof isProcessAlive !== 'function') {
    throw new TypeError('Incomplete migration recovery requires an absolute root, project name, and owner token.');
  }
  const rootPath = pathApi.resolve(destinationRoot);
  const rootInfo = await lstat(rootPath);
  const canonicalRoot = await realpath(rootPath);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || !samePath(rootPath, canonicalRoot, platform)) {
    throw Object.assign(new Error('Migration recovery root is not a real directory.'), { code: 'UNSAFE_MIGRATION_ROOT' });
  }
  const projectPath = pathApi.join(rootPath, projectName);
  const projectInfo = await lstat(projectPath);
  const canonicalProject = await realpath(projectPath);
  if (!projectInfo.isDirectory() || projectInfo.isSymbolicLink() || !samePath(projectPath, canonicalProject, platform)) {
    throw Object.assign(new Error('Migration recovery target is not a real project directory.'), { code: 'MIGRATION_RECOVERY_UNSAFE' });
  }
  const markerPath = pathApi.join(projectPath, LEGACY_PROJECT_MIGRATION_MARKER);
  const markerInfo = await lstat(markerPath);
  if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || await readFile(markerPath, 'utf8') !== expectedOwnerToken) {
    throw Object.assign(new Error('Migration recovery owner token did not match.'), { code: 'MIGRATION_OWNER_MISMATCH' });
  }
  const ownerPid = Number(ownerMatch[1]);
  if (!Number.isSafeInteger(ownerPid) || ownerPid < 1) throw new TypeError('Migration owner process ID is invalid.');
  if (await isProcessAlive(ownerPid)) {
    throw Object.assign(new Error('Migration owner process is still running.'), { code: 'MIGRATION_OWNER_ACTIVE' });
  }
  const recoverySignal = AbortSignal.timeout(30_000);
  await assertTreeContainsNoLinks(projectPath, pathApi, recoverySignal);
  if (await readFile(markerPath, 'utf8') !== expectedOwnerToken || await isProcessAlive(ownerPid)) {
    throw Object.assign(new Error('Migration recovery ownership changed during inspection.'), { code: 'MIGRATION_OWNER_ACTIVE' });
  }
  await removeTreeContents(projectPath, pathApi, { signal: recoverySignal, preserveMarker: true });
  if (await readFile(markerPath, 'utf8') !== expectedOwnerToken || await isProcessAlive(ownerPid)) {
    throw Object.assign(new Error('Migration recovery ownership changed during cleanup.'), { code: 'MIGRATION_OWNER_ACTIVE' });
  }
  await unlink(markerPath);
  await rmdir(projectPath);
  return { recovered: true, projectName, ownerProcessId: ownerPid };
}
