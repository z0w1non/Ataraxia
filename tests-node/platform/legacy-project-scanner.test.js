import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createLegacyProjectMigrationPlanUseCase } from '../../src/application/legacy-project-migration.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { scanLegacyProjects } from '../../src/platform/legacy-project-scanner.js';
import { copyLegacyProject, recoverIncompleteLegacyProject } from '../../src/platform/legacy-project-copy.js';

async function createOwnedRoot() {
  const id = randomUUID().replaceAll('-', '');
  const root = await mkdtemp(path.join(os.tmpdir(), `ataraxia-migration-${id}-`));
  await writeFile(path.join(root, '.ataraxia-test-owner'), id, { flag: 'wx', encoding: 'utf8' });
  return { id, root };
}

async function removeOwnedRoot({ id, root }) {
  const realRoot = await realpath(root);
  assert.equal(path.dirname(realRoot).toLocaleLowerCase('en-US'), path.resolve(os.tmpdir()).toLocaleLowerCase('en-US'));
  assert.equal(await readFile(path.join(realRoot, '.ataraxia-test-owner'), 'utf8'), id);
  async function assertNoLinks(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      const info = await lstat(entryPath);
      assert.equal(info.isSymbolicLink(), false);
      if (info.isDirectory()) await assertNoLinks(entryPath);
    }
  }
  await assertNoLinks(realRoot);
  await rm(realRoot, { recursive: true, force: false });
}

test('scans legacy project trees without changing them and produces deterministic aggregate hashes', async () => {
  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'source');
    await mkdir(path.join(source, 'Alpha', 'sessions', 'session-one'), { recursive: true });
    await writeFile(path.join(source, 'Alpha', 'project.json'), '{"artifact_type":"project"}\n');
    await writeFile(path.join(source, 'Alpha', 'sessions', 'session-one', 'conversation.json'), '{"entries":[]}\n');
    await mkdir(path.join(source, 'Linked'), { recursive: true });
    await writeFile(path.join(source, 'Linked', 'should-not-appear.txt'), 'synthetic');

    const first = await scanLegacyProjects(source);
    const second = await scanLegacyProjects(source);
    assert.deepEqual(first, second);
    assert.equal(first[0].name, 'Alpha');
    assert.equal(first[0].fileCount, 2);
    assert.equal(first[0].byteLength, Buffer.byteLength('{"artifact_type":"project"}\n{"entries":[]}\n'));
    assert.match(first[0].sha256, /^[0-9a-f]{64}$/u);
    assert.deepEqual(await readFile(path.join(source, 'Alpha', 'project.json'), 'utf8'), '{"artifact_type":"project"}\n');
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('preserves POSIX filenames containing backslashes during scan and copy', async () => {
  const posixPaths = createNodePathAdapter({ platform: 'linux' });
  const windowsPaths = createNodePathAdapter({ platform: 'win32' });
  assert.equal(posixPaths.isSinglePathSegment('notes\\..'), true);
  assert.equal(windowsPaths.isSinglePathSegment('notes\\..'), false);
  if (process.platform === 'win32') return;

  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'source');
    const destination = path.join(owned.root, 'destination');
    const fileName = 'notes\\..';
    await mkdir(path.join(source, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(source, 'ProjectOne', fileName), 'synthetic POSIX entry');
    const [inventory] = await scanLegacyProjects(source, { platform: process.platform });
    await copyLegacyProject({ sourceRoot: source, destinationRoot: destination, project: inventory,
      platform: process.platform });
    const [copied] = await scanLegacyProjects(destination, { platform: process.platform });
    assert.deepEqual(copied, inventory);
    assert.equal(await readFile(path.join(destination, 'ProjectOne', fileName), 'utf8'), 'synthetic POSIX entry');
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('allows an absent destination root to be inspected without creating it', async () => {
  const owned = await createOwnedRoot();
  try {
    const absent = path.join(owned.root, 'not-created');
    assert.deepEqual(await scanLegacyProjects(absent, { allowMissing: true }), []);
    await assert.rejects(lstat(absent), { code: 'ENOENT' });
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('honors an expired migration scan deadline before reading a root', async () => {
  const controller = new AbortController();
  controller.abort(new Error('synthetic deadline'));
  await assert.rejects(scanLegacyProjects(path.resolve('not-read'), { signal: controller.signal }), /synthetic deadline/u);
});

test('rejects in-progress projects by default and ignores only the matching owner marker during verification', async () => {
  const owned = await createOwnedRoot();
  try {
    const destination = path.join(owned.root, 'destination');
    const owner = `${process.pid}:${randomUUID()}`;
    await mkdir(path.join(destination, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(destination, 'ProjectOne', '.ataraxia-migration-in-progress'), owner, { flag: 'wx' });
    await writeFile(path.join(destination, 'ProjectOne', 'data.json'), 'synthetic');
    await assert.rejects(scanLegacyProjects(destination), { code: 'MIGRATION_IN_PROGRESS' });
    const [verified] = await scanLegacyProjects(destination, { migrationMarkerOwnerId: owner });
    assert.equal(verified.fileCount, 1);
    assert.equal(verified.byteLength, Buffer.byteLength('synthetic'));
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('recovers only an explicitly owner-matched incomplete project after its process is confirmed stopped', async () => {
  const owned = await createOwnedRoot();
  try {
    const destination = path.join(owned.root, 'destination');
    const projectName = 'PartialProject';
    const ownerToken = `9999999999:${randomUUID()}`;
    await mkdir(path.join(destination, projectName), { recursive: true });
    await writeFile(path.join(destination, projectName, '.ataraxia-migration-in-progress'), ownerToken, { flag: 'wx' });
    await writeFile(path.join(destination, projectName, 'partial.json'), 'synthetic partial copy');
    await assert.rejects(recoverIncompleteLegacyProject({ destinationRoot: destination, projectName,
      expectedOwnerToken: `${9999999999}:${randomUUID()}`, isProcessAlive: async () => false }), { code: 'MIGRATION_OWNER_MISMATCH' });
    await assert.rejects(recoverIncompleteLegacyProject({ destinationRoot: destination, projectName, expectedOwnerToken: ownerToken,
      isProcessAlive: async () => true }), { code: 'MIGRATION_OWNER_ACTIVE' });
    assert.equal(await readFile(path.join(destination, projectName, 'partial.json'), 'utf8'), 'synthetic partial copy');
    const result = await recoverIncompleteLegacyProject({ destinationRoot: destination, projectName, expectedOwnerToken: ownerToken,
      isProcessAlive: async () => false });
    assert.deepEqual(result, { recovered: true, projectName, ownerProcessId: 9999999999 });
    await assert.rejects(lstat(path.join(destination, projectName)), { code: 'ENOENT' });
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('composes a complete read-only plan from synthetic source projects and an absent destination', async () => {
  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'legacy-projects');
    const destination = path.join(owned.root, 'new-user-data', 'projects');
    await mkdir(path.join(source, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(source, 'ProjectOne', 'project.json'), '{"artifact_type":"project"}\n');
    const plan = await createLegacyProjectMigrationPlanUseCase({ scanProjects: scanLegacyProjects, pathApi: path, hashText: hashUtf8Sha256 })({
      sourceRoot: source, destinationRoot: destination,
    });
    assert.equal(plan.copyCandidateCount, 1);
    assert.equal(plan.projects[0].name, 'ProjectOne');
    assert.equal(plan.projects[0].disposition, 'copy_candidate');
    await assert.rejects(lstat(destination), { code: 'ENOENT' });
    assert.equal(await readFile(path.join(source, 'ProjectOne', 'project.json'), 'utf8'), '{"artifact_type":"project"}\n');
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('copies a reviewed project, verifies its content hash while hidden, then publishes it without changing source', async () => {
  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'source');
    const destination = path.join(owned.root, 'destination');
    await mkdir(path.join(source, 'ProjectOne', 'sessions', 'session-one'), { recursive: true });
    await writeFile(path.join(source, 'ProjectOne', 'project.json'), '{"artifact_type":"project"}\n');
    await writeFile(path.join(source, 'ProjectOne', 'sessions', 'session-one', 'conversation.json'), '{"entries":[]}\n');
    const [inventory] = await scanLegacyProjects(source);
    const copied = await copyLegacyProject({ sourceRoot: source, destinationRoot: destination, project: inventory });
    assert.deepEqual(copied, { name: 'ProjectOne', fileCount: inventory.fileCount,
      byteLength: inventory.byteLength, sha256: inventory.sha256 });
    assert.deepEqual(await scanLegacyProjects(destination), [inventory]);
    assert.equal(await readFile(path.join(source, 'ProjectOne', 'project.json'), 'utf8'), '{"artifact_type":"project"}\n');
    await assert.rejects(lstat(path.join(destination, 'ProjectOne', '.ataraxia-migration-in-progress')), { code: 'ENOENT' });
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('removes only its marker-owned partial destination after verification failure', async () => {
  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'source');
    const destination = path.join(owned.root, 'destination');
    await mkdir(path.join(source, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(source, 'ProjectOne', 'project.json'), 'synthetic');
    const [inventory] = await scanLegacyProjects(source);
    await assert.rejects(copyLegacyProject({ sourceRoot: source, destinationRoot: destination, project: inventory,
      scanProjects: async () => { throw new Error('verification fixture failure'); } }), /verification fixture failure/u);
    await assert.rejects(lstat(path.join(destination, 'ProjectOne')), { code: 'ENOENT' });
    assert.equal(await readFile(path.join(source, 'ProjectOne', 'project.json'), 'utf8'), 'synthetic');
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('refuses a destination name race without changing the pre-existing project', async () => {
  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'source');
    const destination = path.join(owned.root, 'destination');
    await mkdir(path.join(source, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(source, 'ProjectOne', 'project.json'), 'source');
    await mkdir(path.join(destination, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(destination, 'ProjectOne', 'project.json'), 'existing destination');
    const [inventory] = await scanLegacyProjects(source);
    await assert.rejects(copyLegacyProject({ sourceRoot: source, destinationRoot: destination, project: inventory }), { code: 'EEXIST' });
    assert.equal(await readFile(path.join(destination, 'ProjectOne', 'project.json'), 'utf8'), 'existing destination');
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('honors migration cancellation before creating the destination root', async () => {
  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'source');
    const destination = path.join(owned.root, 'destination');
    await mkdir(path.join(source, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(source, 'ProjectOne', 'data.json'), 'synthetic');
    const [inventory] = await scanLegacyProjects(source);
    const controller = new AbortController();
    controller.abort(new Error('synthetic apply deadline'));
    await assert.rejects(copyLegacyProject({ sourceRoot: source, destinationRoot: destination, project: inventory,
      signal: controller.signal }), /synthetic apply deadline/u);
    await assert.rejects(lstat(destination), { code: 'ENOENT' });
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('legacy project copy and recovery reject unsupported OS before filesystem side effects', async () => {
  const owned = await createOwnedRoot();
  try {
    const source = path.join(owned.root, 'source');
    const destination = path.join(owned.root, 'destination');
    await mkdir(path.join(source, 'ProjectOne'), { recursive: true });
    await writeFile(path.join(source, 'ProjectOne', 'data.json'), 'synthetic');
    const [inventory] = await scanLegacyProjects(source);
    await assert.rejects(copyLegacyProject({ sourceRoot: source, destinationRoot: destination, project: inventory,
      platform: 'freebsd' }), /supported platform/u);
    await assert.rejects(lstat(destination), { code: 'ENOENT' });

    await assert.rejects(recoverIncompleteLegacyProject({ destinationRoot: destination, projectName: 'ProjectOne',
      expectedOwnerToken: `1:${randomUUID()}`, isProcessAlive: async () => false, platform: 'freebsd' }), /supported platform/u);
    await assert.rejects(lstat(destination), { code: 'ENOENT' });
  } finally {
    await removeOwnedRoot(owned);
  }
});

test('legacy project scan rejects unsupported OS before reading its root', async () => {
  const owned = await createOwnedRoot();
  try {
    await assert.rejects(scanLegacyProjects(path.join(owned.root, 'missing-root'), { platform: 'freebsd' }), /supported platform/u);
  } finally {
    await removeOwnedRoot(owned);
  }
});
