import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createNodeFileSystemAdapter } from '../../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createWorkspaceChangeAdapter } from '../../src/platform/workspace-change-adapter.js';
import { evaluateWorkflowOutcome } from '../../src/domain/workflow-outcome-evaluation.js';
import { createWorkflowPreflight } from '../../src/application/workflow-preflight-application.js';

const hash = (text) => createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex');

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isSymbolicLink() || (await lstat(entryPath)).isSymbolicLink()) throw new Error(`Refused cleanup of reparse point: ${entryPath}`);
    if (entry.isDirectory()) await assertNoReparseEntries(entryPath);
  }
}

async function snapshotSyntheticWorkspace(directory, relative = '') {
  const snapshot = {};
  for (const entry of await readdir(path.join(directory, relative), { withFileTypes: true })) {
    const name = relative ? `${relative}/${entry.name}` : entry.name;
    const absolute = path.join(directory, name);
    const info = await lstat(absolute);
    if (info.isSymbolicLink()) throw new Error('Synthetic snapshot contains a reparse point.');
    if (info.isDirectory()) Object.assign(snapshot, await snapshotSyntheticWorkspace(directory, name));
    else if (info.isFile()) snapshot[name] = await readFile(absolute, 'utf8');
    else throw new Error('Synthetic snapshot contains an unsupported entry.');
  }
  return snapshot;
}

test('applies validated create, modify, and delete changes in an owned synthetic workspace', async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-workspace-change-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const workspace = path.join(directory, 'workspace');
  const original = path.join(workspace, 'note.txt');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(workspace);
    await writeFile(original, 'old', 'utf8');
    const preserved = path.join(workspace, 'keep.txt');
    await writeFile(preserved, 'original', 'utf8');
    const before = await snapshotSyntheticWorkspace(workspace);
    const fileSystem = createNodeFileSystemAdapter();
    const preflight = createWorkflowPreflight({ observe: async ({ kind }) => {
      if (kind !== 'capacity') return 'unknown';
      return await fileSystem.getAvailableDiskBytes(workspace) >= 1n ? 'available' : 'unavailable';
    } });
    const readiness = await preflight([{ id: 'disk', kind: 'capacity', required: true },
      { id: 'connection', kind: 'connection', required: true }]);
    assert.equal(readiness.status, 'unconfirmed');
    assert.deepEqual(readiness.unconfirmed, ['connection']);
    assert.deepEqual(readiness.missing, []);
    const adapter = createWorkspaceChangeAdapter({
      fileSystem, paths: createNodePathAdapter(),
    });
    const changes = await adapter.prepareChanges(workspace, [
      { path: 'note.txt', action: 'modify', base_hash: hash('old'), operations: [{ op: 'replace', count: 0, lines: ['new'] }] },
      { path: 'nested/create.txt', action: 'create', base_hash: hash(''), operations: [{ op: 'replace', count: 0, lines: ['created'] }] },
    ]);
    const committed = await adapter.commitChanges(workspace, changes);
    assert.deepEqual(committed.files_changed, ['note.txt', 'nested/create.txt']);
    assert.equal(await readFile(original, 'utf8'), 'new');
    assert.equal(await readFile(path.join(workspace, 'nested', 'create.txt'), 'utf8'), 'created');

    const rubric = { id: 'synthetic_update', allowed_changes: ['note.txt', 'nested/create.txt'], conditions: [
      { id: 'updated', path: 'note.txt', before_exists: true, changed: true, contains: ['new'] },
      { id: 'created', path: 'nested/create.txt', before_exists: false, changed: true, contains: ['created'] },
      { id: 'preserved', path: 'keep.txt', unchanged: true },
    ] };
    const snapshot = () => snapshotSyntheticWorkspace(workspace);
    assert.equal(evaluateWorkflowOutcome(rubric, { before, after: await snapshot(), reportedComplete: true }).passed, true);
    const unexpected = await adapter.prepareChanges(workspace, [{ path: 'keep.txt', action: 'modify',
      base_hash: hash('original'), operations: [{ op: 'replace', count: 0, lines: ['changed'] }] },
    { path: 'extra.txt', action: 'create', base_hash: hash(''), operations: [{ op: 'replace', count: 0, lines: ['extra'] }] }]);
    await adapter.commitChanges(workspace, unexpected);
    const rejected = evaluateWorkflowOutcome(rubric, { before, after: await snapshot(), reportedComplete: true });
    assert.equal(rejected.claim_mismatch, true);
    assert.deepEqual(rejected.disallowed_changes, ['extra.txt', 'keep.txt']);
    assert.deepEqual(rejected.failed_conditions, ['preserved']);

    const deletePlan = await adapter.prepareChanges(workspace, [
      { path: 'note.txt', action: 'delete', base_hash: hash('new'), operations: [] },
    ]);
    await adapter.commitChanges(workspace, deletePlan);
    await assert.rejects(readFile(original, 'utf8'), { code: 'ENOENT' });
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory) || path.isAbsolute(relative)
        || !path.basename(directory).startsWith(`ataraxia-workspace-change-${ownerId}-`)
        || markerId !== ownerId || !(await lstat(actualDirectory)).isDirectory()) {
      throw new Error(`Refused to clean unverified workspace: ${directory}`);
    }
    await assertNoReparseEntries(actualDirectory);
    await rm(actualDirectory, { recursive: true, force: false });
  }
  assert.equal(await lstat(directory).then(() => true, () => false), false);
});

test('requires explicit recovery of an interrupted file batch before the next snapshot', async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-workspace-recovery-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const workspace = path.join(directory, 'workspace');
  const file = path.join(workspace, 'note.txt');
  const createdFile = path.join(workspace, 'created.txt');
  const journal = path.join(workspace, '.ataraxia-run-journal.json');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(workspace);
    await writeFile(file, 'after', 'utf8');
    await writeFile(createdFile, 'created by interrupted batch', 'utf8');
    await writeFile(journal, JSON.stringify({
      schema_version: 1,
      status: 'active',
      workspace_root: path.resolve(workspace),
      entries: [
        { path: 'note.txt', before_exists: true, before_base64: Buffer.from('before').toString('base64'),
          before_hash: hash('before'), after_exists: true, after_hash: hash('after') },
        { path: 'created.txt', before_exists: false, before_base64: '', before_hash: '',
          after_exists: true, after_hash: hash('created by interrupted batch') },
      ],
    }), { encoding: 'utf8', flag: 'wx' });

    const newProcessAdapter = createWorkspaceChangeAdapter({
      fileSystem: createNodeFileSystemAdapter(), paths: createNodePathAdapter(),
    });
    await assert.rejects(newProcessAdapter.readWorkspaceFiles(workspace), { code: 'WORKSPACE_RECOVERY_REQUIRED' });
    assert.equal(await readFile(file, 'utf8'), 'after');
    assert.equal(await readFile(createdFile, 'utf8'), 'created by interrupted batch');
    assert.ok(await readFile(journal, 'utf8'));
    const recovery = await newProcessAdapter.recoverChanges(workspace);
    assert.equal(recovery.recovered, true);
    const snapshot = await newProcessAdapter.readWorkspaceFiles(workspace);
    assert.deepEqual(snapshot.map((entry) => entry.path), ['note.txt']);
    assert.equal(snapshot[0].content, 'before');
    await assert.rejects(readFile(createdFile, 'utf8'), { code: 'ENOENT' });
    await assert.rejects(readFile(journal, 'utf8'), { code: 'ENOENT' });
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory) || path.isAbsolute(relative)
        || !path.basename(directory).startsWith(`ataraxia-workspace-recovery-${ownerId}-`)
        || markerId !== ownerId || !(await lstat(actualDirectory)).isDirectory()) {
      throw new Error(`Refused to clean unverified recovery fixture: ${directory}`);
    }
    await assertNoReparseEntries(actualDirectory);
    await rm(actualDirectory, { recursive: true, force: false });
  }
  assert.equal(await lstat(directory).then(() => true, () => false), false);
});

test('restores a newly created file from a journal written before a command fails', async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-workspace-create-rollback-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const workspace = path.join(directory, 'workspace');
  const file = path.join(workspace, 'created.txt');
  const journal = path.join(workspace, '.ataraxia-run-journal.json');
  const content = 'created before process failure';
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(workspace);
    const firstAdapter = createWorkspaceChangeAdapter({
      fileSystem: createNodeFileSystemAdapter(), paths: createNodePathAdapter(),
    });
    const plan = await firstAdapter.prepareChanges(workspace, [{ path: 'created.txt', action: 'create', base_hash: hash(''),
      operations: [{ op: 'replace', count: 0, lines: [content] }] }]);
    await firstAdapter.commitChanges(workspace, plan, { retainJournal: true });
    assert.equal(await readFile(file, 'utf8'), content);
    assert.equal(JSON.parse(await readFile(journal, 'utf8')).entries[0].before_hash, '');

    const nextProcessAdapter = createWorkspaceChangeAdapter({
      fileSystem: createNodeFileSystemAdapter(), paths: createNodePathAdapter(),
    });
    assert.deepEqual(await nextProcessAdapter.recoverChanges(workspace), {
      recovered: true, files_restored: ['created.txt'],
    });
    await assert.rejects(readFile(file, 'utf8'), { code: 'ENOENT' });
    await assert.rejects(readFile(journal, 'utf8'), { code: 'ENOENT' });
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory) || path.isAbsolute(relative)
        || !path.basename(directory).startsWith(`ataraxia-workspace-create-rollback-${ownerId}-`)
        || markerId !== ownerId || !(await lstat(actualDirectory)).isDirectory()) {
      throw new Error(`Refused to clean unverified create rollback fixture: ${directory}`);
    }
    await assertNoReparseEntries(actualDirectory);
    await rm(actualDirectory, { recursive: true, force: false });
  }
  assert.equal(await lstat(directory).then(() => true, () => false), false);
});
