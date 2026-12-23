import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const markerName = '.ataraxia-workflow-e2e-owner';
const validId = /^[a-f0-9]{32}$/u;
const failure = (code, message) => Object.assign(new Error(message), { code });

export function isReparsePoint(info) {
  return info.isSymbolicLink() || (typeof info.attributes === 'number' && (info.attributes & 0x400) !== 0);
}

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    const info = await lstat(child);
    if (isReparsePoint(info)) throw failure('WORKSPACE_REPARSE_POINT', 'Owned workspace contains a reparse point.');
    if (info.isDirectory()) await assertNoReparseEntries(child);
  }
}

function expectedPath(temporaryRoot, ownerId) {
  if (!validId.test(ownerId) || !path.isAbsolute(temporaryRoot)) {
    throw failure('WORKSPACE_PATH_UNSAFE', 'Invalid owned workspace identity.');
  }
  return path.join(temporaryRoot, `ataraxia-koboldcpp-workflow-${ownerId}`);
}

export async function createOwnedWorkspace(temporaryRoot, ownerId, { makeDirectory = mkdir, writeMarker = writeFile } = {}) {
  const root = expectedPath(temporaryRoot, ownerId);
  await makeDirectory(root, { recursive: false });
  const ownerPath = path.join(root, markerName);
  try {
    await writeMarker(ownerPath, `${ownerId}\n`, { encoding: 'utf8', flag: 'wx' });
  } catch (cause) {
    throw Object.assign(new Error(`所有マーカーを作成できませんでした。未確認の領域を保持します: ${root}`, { cause }),
      { code: 'WORKSPACE_OWNER_CREATION_FAILED' });
  }
  const actualPath = await realpath(root);
  if (path.relative(root, actualPath) !== '') throw failure('WORKSPACE_PATH_UNSAFE', 'Owned workspace path changed.');
  return { path: actualPath, ownerPath, ownerId, temporaryRoot };
}

export async function removeOwnedWorkspace(workspace, processStopped, {
  remove = rm, delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  if (!workspace || processStopped !== true) return false;
  const expected = expectedPath(workspace.temporaryRoot, workspace.ownerId);
  if (path.relative(expected, workspace.path) !== '' || path.relative(path.join(expected, markerName), workspace.ownerPath) !== '') {
    throw failure('WORKSPACE_PATH_UNSAFE', 'Owned workspace path does not match its identity.');
  }
  const rootInfo = await lstat(expected);
  if (!rootInfo.isDirectory() || isReparsePoint(rootInfo) || path.relative(expected, await realpath(expected)) !== '') {
    throw failure('WORKSPACE_PATH_UNSAFE', 'Owned workspace is not a regular directory at its expected path.');
  }
  const markerInfo = await lstat(workspace.ownerPath);
  if (!markerInfo.isFile() || isReparsePoint(markerInfo) || markerInfo.nlink !== 1
      || await readFile(workspace.ownerPath, 'utf8') !== `${workspace.ownerId}\n`) {
    throw failure('WORKSPACE_OWNER_MISMATCH', 'Owned workspace marker mismatch.');
  }
  await assertNoReparseEntries(expected);
  for (let attempt = 0; ; attempt += 1) {
    try { await remove(expected, { recursive: true, force: false }); break; }
    catch (error) {
      if (error?.code !== 'EBUSY' || attempt >= 5) throw error;
      await delay(200 * (attempt + 1));
      const info = await lstat(workspace.ownerPath);
      if (!info.isFile() || isReparsePoint(info) || info.nlink !== 1
          || await readFile(workspace.ownerPath, 'utf8') !== `${workspace.ownerId}\n`
          || path.relative(expected, await realpath(expected)) !== '') {
        throw failure('WORKSPACE_OWNER_MISMATCH', 'Owned workspace changed during cleanup.');
      }
      await assertNoReparseEntries(expected);
    }
  }
  try { await lstat(expected); }
  catch (error) { if (error?.code === 'ENOENT') return true; throw error; }
  throw failure('WORKSPACE_CLEANUP_FAILED', 'Owned workspace still exists after cleanup.');
}
