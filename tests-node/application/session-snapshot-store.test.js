import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRunNodeLinkOperationCase } from '../node-test-execution-partitions.js';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { lstat, mkdir, mkdtemp, readFile, realpath, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createSessionSnapshotStore } from '../../src/application/session-snapshot-store.js';
import { createNodeFileSystemAdapter } from '../../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

async function containsSymbolicLink(directoryPath) {
  for (const entry of await readdir(directoryPath, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) return true;
    if (entry.isDirectory() && await containsSymbolicLink(path.join(directoryPath, entry.name))) return true;
  }
  return false;
}

async function removeOwnedFixture(directoryPath, ownerMarker, ownerId) {
  const tempRoot = await realpath(tmpdir());
  const resolvedDirectory = await realpath(directoryPath);
  const relative = path.relative(tempRoot, resolvedDirectory);
  const markerInfo = await lstat(ownerMarker);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)
      || !markerInfo.isFile() || markerInfo.isSymbolicLink()
      || (await readFile(ownerMarker, 'utf8')) !== ownerId || await containsSymbolicLink(resolvedDirectory)) {
    throw new Error('Refusing to remove an unowned or unsafe test fixture.');
  }
  await rm(resolvedDirectory, { recursive: true });
}

function setup({ files = {}, links = [], maxFiles, maxBytes, copyResultMismatch = false } = {}) {
  const directories = new Set(['/session', '/session/workspace']);
  const blobs = new Map();
  const copies = [];
  for (const filePath of Object.keys(files)) {
    let parent = path.posix.dirname(filePath);
    while (parent !== '/') { directories.add(parent); parent = path.posix.dirname(parent); }
  }
  const fileSystem = {
    async getAvailableDiskBytes() { return 64n * 1024n * 1024n; },
    async ensureDirectory(directoryPath) { directories.add(directoryPath); },
    async deleteFile(filePath) { blobs.delete(filePath); },
    async readJson(filePath) {
      if (!Object.hasOwn(files, filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return structuredClone(files[filePath]);
    },
    async writeJsonAtomically(filePath, value) { files[filePath] = structuredClone(value); },
    async inspectPath(targetPath) {
      if (links.includes(targetPath)) return { isDirectory: false, isFile: false, isSymbolicLink: true, size: 0 };
      if (directories.has(targetPath)) return { isDirectory: true, isFile: false, isSymbolicLink: false, size: 0 };
      if (Object.hasOwn(files, targetPath)) return { isDirectory: false, isFile: true, isSymbolicLink: false, size: Buffer.byteLength(files[targetPath]) };
      if (blobs.has(targetPath)) return { isDirectory: false, isFile: true, isSymbolicLink: false, size: blobs.get(targetPath).byteLength };
      return null;
    },
    async listEntries(directoryPath) {
      const names = new Set();
      for (const candidate of [...Object.keys(files), ...links]) {
        const relative = path.posix.relative(directoryPath, candidate);
        if (!relative || relative.startsWith('../') || path.posix.isAbsolute(relative)) continue;
        names.add(relative.split('/')[0]);
      }
      return [...names].map((name) => {
        const entryPath = path.posix.join(directoryPath, name);
        const info = links.includes(entryPath)
          ? { isSymbolicLink: true, isDirectory: false, isFile: false, size: 0 }
          : directories.has(entryPath)
            ? { isSymbolicLink: false, isDirectory: true, isFile: false, size: 0 }
            : { isSymbolicLink: false, isDirectory: false, isFile: true, size: Buffer.byteLength(files[entryPath]) };
        return { name, ...info };
      });
    },
    async hashFile(filePath) {
      const bytes = blobs.get(filePath) ?? Buffer.from(files[filePath]);
      return createHash('sha256').update(bytes).digest('hex');
    },
    async copyFileAtomically(sourcePath, targetPath) {
      copies.push(sourcePath);
      const bytes = Buffer.from(files[sourcePath]);
      blobs.set(targetPath, bytes);
      return { sha256: copyResultMismatch ? '0'.repeat(64) : createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.byteLength };
    },
  };
  const paths = {
    normalizeLegacySessionWorkspace: createNodePathAdapter().normalizeLegacySessionWorkspace,
    resolveProjectPathFromSession: (session) => path.posix.resolve(session, '..', '..'),
    resolveProjectSettingsPathFromSession: (session) => path.posix.resolve(session, '..', '..', 'project.json'),
    pathsEqual: (left, right) => path.posix.resolve(left) === path.posix.resolve(right),
    resolveWorkspacePath: (session) => path.posix.resolve(session, 'workspace'),
    resolveSessionFilePath: (session, name) => path.posix.resolve(session, name),
    resolveWorkspaceFilePath: (root, relative) => path.posix.resolve(root, relative),
    resolveSnapshotBlobDirectory: (root) => path.posix.resolve(root, 'blobs'),
    resolveSnapshotBlobPath: (root, sha256) => path.posix.resolve(root, 'blobs', `${sha256}.blob`),
    resolveSnapshotBlobEntryPath: (blobDirectory, entryName) => path.posix.resolve(blobDirectory, entryName),
    isWithinDirectory(root, candidate) {
      const relative = path.posix.relative(path.posix.resolve(root), path.posix.resolve(candidate));
      return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.posix.sep}`) && !path.posix.isAbsolute(relative);
    },
  };
  return {
    store: createSessionSnapshotStore({ fileSystem, paths, now: () => new Date('2026-12-06T10:00:00Z'), maxFiles, maxBytes, hashText: hashUtf8Sha256, createId: randomUUID }),
    fileSystem, paths, blobs, copies,
  };
}

test('captures sorted workspace paths as verified content-addressed blobs and deduplicates equal content', async () => {
  const { store, blobs, copies } = setup({ files: {
    '/session/workspace/z.txt': 'same',
    '/session/workspace/nested/a.txt': 'same',
    '/session/workspace/b.txt': 'other',
  } });

  const result = await store.captureWorkspace({ sessionPath: '/session' });

  assert.deepEqual(result.files.map(({ relative_path }) => relative_path), ['b.txt', 'nested/a.txt', 'z.txt']);
  assert.equal(result.files[1].sha256, result.files[2].sha256);
  assert.equal(result.files[1].byte_length, 4);
  assert.equal(copies.length, 2);
  assert.equal(blobs.size, 2);
  assert.equal(result.total_bytes, 13);
});

test('refuses a workspace or nested symlink before copying snapshot content', async () => {
  const { store, copies } = setup({ files: { '/session/workspace/ok.txt': 'ok' }, links: ['/session/workspace/link'] });

  await assert.rejects(store.captureWorkspace({ sessionPath: '/session' }), /symbolic link/i);
  assert.deepEqual(copies, []);
});

test('rejects file-count and byte limits before writing any snapshot blob', async () => {
  const files = { '/session/workspace/a': '123', '/session/workspace/b': '456' };
  const byCount = setup({ files, maxFiles: 1 });
  await assert.rejects(byCount.store.captureWorkspace({ sessionPath: '/session' }), /file limit/i);
  assert.deepEqual(byCount.copies, []);

  const byBytes = setup({ files, maxBytes: 5 });
  await assert.rejects(byBytes.store.captureWorkspace({ sessionPath: '/session' }), /size limit/i);
  assert.deepEqual(byBytes.copies, []);
});

test('rejects a workspace entry whose resolved path escapes the workspace', async () => {
  const unsafe = setup({ files: { '/session/workspace/outside.txt': 'outside' } });
  const paths = {
    ...unsafe.paths,
    resolveWorkspaceFilePath: (_root, relative) => relative === 'outside.txt' ? '/session/outside.txt' : path.posix.resolve('/session/workspace', relative),
  };
  const unsafeStore = createSessionSnapshotStore({ fileSystem: unsafe.fileSystem, paths, now: () => new Date('2026-12-06T10:00:00Z'), hashText: hashUtf8Sha256, createId: randomUUID });

  await assert.rejects(unsafeStore.captureWorkspace({ sessionPath: '/session' }), /escaped/i);
  assert.deepEqual(unsafe.copies, []);
});

test('removes a newly copied blob when the filesystem reports content that fails verification', async () => {
  const { store, blobs } = setup({ files: { '/session/workspace/file.txt': 'actual' }, copyResultMismatch: true });

  await assert.rejects(store.captureWorkspace({ sessionPath: '/session' }), /failed verification/i);
  assert.equal(blobs.size, 0);
});

test('persists base and completed manifests with verified task, state, and workspace blob references',
  { skip: !shouldRunNodeLinkOperationCase() }, async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-turn-snapshot-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const projectPath = path.join(directory, 'Project');
  const sessionPath = path.join(projectPath, 'sessions', 'session-1');
  const workspacePath = path.join(sessionPath, 'workspace');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(workspacePath, { recursive: true });
    await writeFile(path.join(workspacePath, 'notes.txt'), 'workspace bytes', { encoding: 'utf8', flag: 'wx' });
    await writeFile(path.join(projectPath, 'project.json'), JSON.stringify({
      artifact_type: 'project', common_prompt: 'Project prompt', prompt_components: [{ id: 'p1', content: 'Keep this.' }],
      default_agent_profile_id: 'project-profile-at-turn',
      default_agent_profile_snapshot: { id: 'project-profile-at-turn', name: 'Project profile at turn' },
    }), { encoding: 'utf8', flag: 'wx' });
    const sessionMetadata = {
      artifact_type: 'session', id: 'session-1', task_file: 'session-1.task.json',
      common_prompt: 'Session prompt', prompt_components: [{ id: 's1', content: 'Also keep this.' }],
      knowledge_evidence_query_sha256: 'a'.repeat(64),
      knowledge_evidence_snapshot: [{ id: 'knowledge-at-turn', text: 'Historical evidence' }],
      rag_settings: { reference_enabled: false, reference_max_results: 3 },
      active_parameter_preset_id: 'user:historical', parameter_preset_snapshot: {
        id: 'user:historical', name: 'Historical parameters',
        request_parameters: { context_size: 8192, max_tokens: 1024, temperature: 0.4 },
      },
    };
    await writeFile(path.join(sessionPath, 'session.json'), JSON.stringify(sessionMetadata), { encoding: 'utf8', flag: 'wx' });
    const task = { name: 'session-1', working_directory: 'workspace', goal: 'old goal', roles: [], workflow: { stages: [{ id: 'Core', role: 'core' }] } };
    const taskPath = path.join(sessionPath, sessionMetadata.task_file);
    await writeFile(taskPath, JSON.stringify(task), { encoding: 'utf8', flag: 'wx' });
    const conversationPath = path.join(sessionPath, 'conversation.json');
    await writeFile(conversationPath, JSON.stringify({ artifact_type: 'conversation', schema_version: 1, entries: [] }), { encoding: 'utf8', flag: 'wx' });

    let nextId = 0;
    const adapter = createNodeFileSystemAdapter();
    let failMetadataWrite = false;
    let pauseCheckpointManifestRead = false;
    let checkpointManifestReadStarted;
    let releaseCheckpointManifestRead;
    const checkpointManifestReadGate = new Promise((resolve) => { releaseCheckpointManifestRead = resolve; });
    const checkpointManifestReadStartedGate = new Promise((resolve) => { checkpointManifestReadStarted = resolve; });
    let availableBytes = 64n * 1024n * 1024n;
    const fileSystem = {
      ...adapter,
      async readJson(filePath) {
        if (pauseCheckpointManifestRead && filePath.includes('snapshot-checkpoint-')) {
          pauseCheckpointManifestRead = false;
          checkpointManifestReadStarted();
          await checkpointManifestReadGate;
        }
        return adapter.readJson(filePath);
      },
      async writeJsonAtomically(filePath, value) {
        if (failMetadataWrite && filePath === path.join(sessionPath, 'session.json')) {
          failMetadataWrite = false;
          throw new Error('simulated metadata write failure');
        }
        return adapter.writeJsonAtomically(filePath, value);
      },
    };
    const store = createSessionSnapshotStore({
      fileSystem, paths: createNodePathAdapter(),
      hashText: hashUtf8Sha256,
      getAvailableDiskBytes: async () => availableBytes,
      now: () => new Date('2026-12-06T10:00:00.000Z'), createId: () => String(++nextId).padStart(32, '0'),
    });
    const baseSnapshot = await store.saveTurnSnapshot({ sessionPath, stage: 'base', queryBody: 'request', queryEntryIndex: 0 });
    assert.equal(baseSnapshot.manifest.snapshot_stage, 'base');
    assert.equal(baseSnapshot.manifest.project_agent_profile_id, 'project-profile-at-turn');
    assert.equal(baseSnapshot.manifest.task_sha256, createHash('sha256').update(JSON.stringify(task)).digest('hex'));
    assert.equal(baseSnapshot.manifest.state_sha256, null);
    assert.equal(baseSnapshot.manifest.workspace_files[0].path, 'notes.txt');
    const blobDirectory = path.join(sessionPath, 'turn-snapshots', 'blobs');
    const blobsBeforeCapacityFailure = await readdir(blobDirectory);
    const changedWorkspace = Buffer.from('different workspace bytes');
    await adapter.writeBytesAtomically(path.join(workspacePath, 'notes.txt'), changedWorkspace);
    availableBytes = 16_777_216n + BigInt(changedWorkspace.byteLength) - 1n;
    await assert.rejects(store.saveTurnSnapshot({ sessionPath, stage: 'base', queryBody: 'request', queryEntryIndex: 0 }),
      (error) => error?.code === 'SNAPSHOT_DISK_SPACE_INSUFFICIENT'
        && error.availableBytes === String(16_777_216 + changedWorkspace.byteLength - 1)
        && error.requiredBytes === String(16_777_216 + changedWorkspace.byteLength));
    assert.deepEqual(await readdir(blobDirectory), blobsBeforeCapacityFailure);
    assert.equal((await readdir(path.join(sessionPath, 'turn-snapshots'))).filter((name) => name.endsWith('.json')).length, 1);
    availableBytes = 16_777_216n + BigInt(changedWorkspace.byteLength);
    const boundarySnapshot = await store.saveTurnSnapshot({ sessionPath, stage: 'base', queryBody: 'request', queryEntryIndex: 0 });
    assert.equal(boundarySnapshot.manifest.snapshot_revision, 2);
    assert.equal(boundarySnapshot.cleanup_completed, true);
    await adapter.writeBytesAtomically(path.join(workspacePath, 'notes.txt'), Buffer.from('workspace bytes'));
    availableBytes = 64n * 1024n * 1024n;
    const repeatedBases = await Promise.all([
      store.saveTurnSnapshot({ sessionPath, stage: 'base', queryBody: 'request', queryEntryIndex: 0 }),
      store.saveTurnSnapshot({ sessionPath, stage: 'base', queryBody: 'request', queryEntryIndex: 0 }),
    ]);
    assert.deepEqual(repeatedBases.map((snapshot) => snapshot.snapshot_revision).sort(), [3, 4]);
    assert.ok(repeatedBases.every((snapshot) => snapshot.cleanup_completed));
    const baseManifests = (await readdir(path.join(sessionPath, 'turn-snapshots')))
      .filter((name) => name.startsWith('snapshot-base-'));
    assert.equal(baseManifests.length, 1, 'only the latest retry base manifest is retained');
    assert.equal((await adapter.readJson(path.join(sessionPath, 'turn-snapshots', baseManifests[0]))).snapshot_revision, 4);
    const conversation = {
      artifact_type: 'conversation', schema_version: 1,
      entries: [{ kind: 'user_query', body: 'request', timestamp: '2026-12-06T10:01:00.000Z', entry_id: '00000000-0000-4000-8000-000000000001' }],
    };
    await adapter.writeJsonAtomically(conversationPath, conversation);
    assert.equal(await store.isAtBaseSnapshot({ sessionPath, queryEntryIndex: 0 }), true);
    await adapter.writeBytesAtomically(path.join(workspacePath, 'notes.txt'), Buffer.from('changed by user'));
    assert.equal(await store.isAtBaseSnapshot({ sessionPath, queryEntryIndex: 0 }), false);
    assert.equal(await readFile(path.join(workspacePath, 'notes.txt'), 'utf8'), 'changed by user');
    await adapter.writeBytesAtomically(path.join(workspacePath, 'notes.txt'), Buffer.from('workspace bytes'));
    await adapter.writeJsonAtomically(path.join(sessionPath, 'state.json'), { phase: 'changed' });
    assert.equal(await store.isAtBaseSnapshot({ sessionPath, queryEntryIndex: 0 }), false);
    await adapter.deleteFile(path.join(sessionPath, 'state.json'));
    assert.equal(await store.isAtBaseSnapshot({ sessionPath, queryEntryIndex: 0 }), true);
    const selectedBase = await store.getTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'base' });
    await adapter.writeJsonAtomically(taskPath, { ...task, goal: 'edited after request' });
    await adapter.writeBytesAtomically(path.join(workspacePath, 'notes.txt'), Buffer.from('edited workspace'));
    await adapter.writeJsonAtomically(path.join(sessionPath, 'state.json'), { cycle: 1, phase: 'changed', history: [], results: {} });
    await adapter.writeJsonAtomically(path.join(sessionPath, 'session.json'), { ...sessionMetadata, common_prompt: 'changed prompt',
      active_agent_profile_id: 'later-session-profile', rag_settings: { reference_enabled: true },
      knowledge_evidence_query_sha256: 'b'.repeat(64), knowledge_evidence_snapshot: [{ id: 'later-knowledge' }],
      agent_profile_snapshot: { id: 'later-session-profile', name: 'Profile selected after turn' } });
    await adapter.writeJsonAtomically(path.join(projectPath, 'project.json'), {
      artifact_type: 'project', common_prompt: 'Changed project prompt', prompt_components: [{ id: 'p2', content: 'Changed project prompt.' }],
      default_agent_profile_id: 'project-profile-later',
      default_agent_profile_snapshot: { id: 'project-profile-later', name: 'Project profile selected later' },
    });
    const restoredBase = await store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'base' });
    assert.equal(restoredBase.snapshot_stage, 'base');
    assert.equal(await store.isAtBaseSnapshot({ sessionPath, queryEntryIndex: 0 }), true);
    assert.equal((await adapter.readJson(taskPath)).goal, 'old goal');
    assert.equal(await adapter.readUtf8Text(path.join(workspacePath, 'notes.txt')), 'workspace bytes');
    assert.equal(await adapter.inspectPath(path.join(sessionPath, 'state.json')), null);
    assert.equal((await adapter.readJson(path.join(sessionPath, 'session.json'))).common_prompt, 'Session prompt');
    assert.equal((await adapter.readJson(path.join(sessionPath, 'session.json'))).active_agent_profile_id, 'project-profile-at-turn');
    assert.deepEqual((await adapter.readJson(path.join(sessionPath, 'session.json'))).agent_profile_snapshot,
      { id: 'project-profile-at-turn', name: 'Project profile at turn' },
      'restoring a turn must reinstate the project profile assigned at capture time rather than the later selection');
    assert.equal((await adapter.readJson(path.join(sessionPath, 'session.json'))).knowledge_evidence_query_sha256, 'a'.repeat(64));
    assert.deepEqual((await adapter.readJson(path.join(sessionPath, 'session.json'))).knowledge_evidence_snapshot,
      [{ id: 'knowledge-at-turn', text: 'Historical evidence' }]);
    assert.equal((await adapter.readJson(path.join(sessionPath, 'session.json'))).active_parameter_preset_id, 'user:historical');
    assert.deepEqual((await adapter.readJson(path.join(sessionPath, 'session.json'))).rag_settings,
      { reference_enabled: false, reference_max_results: 3 });
    assert.deepEqual((await adapter.readJson(path.join(sessionPath, 'session.json'))).parameter_preset_snapshot.request_parameters,
      { context_size: 8192, max_tokens: 1024, temperature: 0.4 });
    const executionLockPath = path.join(sessionPath, '.ataraxia-run.lock');
    await mkdir(executionLockPath);
    try {
      await assert.rejects(store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'base' }), {
        code: 'SESSION_ACTIVITY_ACTIVE',
      });
      const restoredWhileHoldingLock = await store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0,
        stage: 'base', sessionExecutionLockHeld: true });
      assert.equal(restoredWhileHoldingLock.snapshot_stage, 'base');
    } finally { await rm(executionLockPath, { recursive: true, force: true }); }
    const rollbackTask = { ...task, goal: 'state before failed restore' };
    const rollbackState = { cycle: 4, phase: 'Verifier', history: [], results: {} };
    const rollbackMetadata = { ...sessionMetadata, common_prompt: 'prompt before failed restore' };
    await adapter.writeJsonAtomically(taskPath, rollbackTask);
    await adapter.writeJsonAtomically(path.join(sessionPath, 'state.json'), rollbackState);
    await adapter.writeJsonAtomically(path.join(sessionPath, 'session.json'), rollbackMetadata);
    await adapter.writeBytesAtomically(path.join(workspacePath, 'notes.txt'), Buffer.from('workspace before failed restore'));
    failMetadataWrite = true;
    await assert.rejects(store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'base' }), /simulated metadata write failure/i);
    assert.deepEqual(await adapter.readJson(taskPath), rollbackTask);
    assert.deepEqual(await adapter.readJson(path.join(sessionPath, 'state.json')), rollbackState);
    assert.deepEqual(await adapter.readJson(path.join(sessionPath, 'session.json')), rollbackMetadata);
    assert.equal(await adapter.readUtf8Text(path.join(workspacePath, 'notes.txt')), 'workspace before failed restore');

    const state = { cycle: 1, phase: 'complete', history: [{ role: 'answer', status: 'complete', result: { response_text: 'final answer', role_text: 'summary' } }], results: {} };
    await adapter.writeJsonAtomically(path.join(sessionPath, 'state.json'), state);
    const completed = await store.saveTurnSnapshot({ sessionPath, stage: 'completed',
      responseCandidateId: String(8).padStart(32, '0'), generationMetadata: { elapsed_ms: 1_234 } });
    assert.equal(completed.manifest.snapshot_stage, 'completed');
    assert.equal(completed.manifest.query_entry_index, 0);
    assert.equal(completed.manifest.response_text, 'final answer');
    assert.equal(completed.manifest.response_candidate_id, String(8).padStart(32, '0'));
    assert.deepEqual(completed.manifest.generation_metadata, { elapsed_ms: 1_234 });
    assert.deepEqual(await adapter.readJson(completed.manifest_path), completed.manifest);
    await assert.rejects(store.saveTurnSnapshot({ sessionPath, stage: 'completed', responseTextOverride: 'unbound' }), /candidate ID/u);
    await assert.rejects(store.saveTurnSnapshot({ sessionPath, stage: 'base', responseCandidateId: String(9).padStart(32, '0'),
      responseTextOverride: 'invalid stage' }), /completed snapshot/u);
    const comparedCompleted = await store.saveTurnSnapshot({ sessionPath, stage: 'completed',
      responseCandidateId: String(9).padStart(32, '0'), responseTextOverride: 'alternative verified wording' });
    assert.equal(comparedCompleted.manifest.response_text, 'alternative verified wording');
    assert.equal(comparedCompleted.manifest.role_text, 'summary');
    assert.equal((await adapter.readJson(path.join(sessionPath, 'state.json'))).history[0].result.response_text, 'final answer');
    const candidateConversation = structuredClone(conversation);
    candidateConversation.entries[0].response_candidates = [{
      id: 'older-candidate', manifest: 'older.json', response_text: 'older answer', role_text: 'older role',
    }, {
      id: completed.manifest.response_candidate_id,
      manifest: completed.manifest_name,
      snapshot_revision: completed.snapshot_revision,
      response_text: completed.manifest.response_text,
      role_text: completed.manifest.role_text,
    }];
    candidateConversation.entries[0].active_candidate_id = 'older-candidate';
    await adapter.writeJsonAtomically(conversationPath, candidateConversation);
    await assert.rejects(store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'completed',
      candidateId: completed.manifest.response_candidate_id }), { code: 'SNAPSHOT_CANDIDATE_MISMATCH' });
    candidateConversation.entries.push({ kind: 'assistant_report', body: 'older answer',
      timestamp: '2026-12-06T10:02:00.000Z', entry_id: '00000000-0000-4000-8000-000000000002',
      parent_entry_id: '00000000-0000-4000-8000-000000000001' });
    await adapter.writeJsonAtomically(conversationPath, candidateConversation);
    const restoredCompleted = await store.restoreTurnSnapshot({
      sessionPath, queryEntryIndex: 0, stage: 'completed', candidateId: completed.manifest.response_candidate_id,
    });
    assert.equal(restoredCompleted.snapshot_stage, 'completed');
    assert.equal((await adapter.readJson(conversationPath)).entries[0].active_candidate_id, completed.manifest.response_candidate_id);
    assert.equal((await adapter.readJson(conversationPath)).entries[1].body, completed.manifest.response_text);
    const selectedCompleted = await store.getTurnSnapshot({
      sessionPath, queryEntryIndex: 0, stage: 'completed', candidateId: completed.manifest.response_candidate_id,
    });
    assert.equal(await adapter.hashFile(selectedCompleted.task_path), completed.manifest.task_sha256);
    assert.equal(await adapter.hashFile(selectedCompleted.state_path), completed.manifest.state_sha256);
    assert.equal(selectedCompleted.workspace_files[0].relative_path, 'notes.txt');
    assert.equal(selectedBase.manifest.snapshot_revision, 4);
    const checkpoint = await store.saveTurnSnapshot({ sessionPath, stage: 'checkpoint', checkpointName: 'Before release' });
    assert.equal(checkpoint.manifest.checkpoint_name, 'Before release');
    assert.equal(checkpoint.manifest.conversation_sha256, createHash('sha256').update(await readFile(conversationPath)).digest('hex'));
    assert.equal(typeof store.listCheckpoints, 'function', 'Electron needs a safe checkpoint inventory port');
    assert.equal(typeof store.getStorageUsage, 'function', 'Electron needs verified snapshot storage accounting');
    assert.equal(typeof store.deleteCheckpoint, 'function', 'Electron needs explicit checkpoint deletion');
    assert.equal(typeof store.cleanupOrphanBlobs, 'function', 'Electron needs confirmation-bound orphan cleanup');
    assert.deepEqual((await store.listCheckpoints({ sessionPath })).map((item) => item.checkpoint_name), ['Before release']);
    pauseCheckpointManifestRead = true;
    const checkpointListDuringRemoval = store.listCheckpoints({ sessionPath });
    await checkpointManifestReadStartedGate;
    const checkpointRemovalDuringRead = store.deleteCheckpoint({ sessionPath, checkpointName: 'Before release' });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal((await lstat(checkpoint.manifest_path)).isFile(), true,
      '一覧のmanifest読取中は削除を待機させてください');
    releaseCheckpointManifestRead();
    assert.deepEqual((await checkpointListDuringRemoval).map((item) => item.checkpoint_name), ['Before release']);
    await checkpointRemovalDuringRead;
    const checkpointRecreated = await store.saveTurnSnapshot({ sessionPath, stage: 'checkpoint', checkpointName: 'Before release' });
    assert.equal(checkpointRecreated.manifest.checkpoint_name, 'Before release');
    const selectedCheckpoint = await store.getTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'checkpoint', checkpointName: 'Before release' });
    const restoredCheckpointConversation = structuredClone(candidateConversation);
    restoredCheckpointConversation.entries[0].active_candidate_id = completed.manifest.response_candidate_id;
    restoredCheckpointConversation.entries[1].body = completed.manifest.response_text;
    assert.deepEqual(selectedCheckpoint.conversation, restoredCheckpointConversation);
    await adapter.writeJsonAtomically(conversationPath, conversation);
    await store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'checkpoint', checkpointName: 'Before release' });
    assert.deepEqual(await adapter.readJson(conversationPath), restoredCheckpointConversation);
    const storageBeforeDelete = await store.getStorageUsage({ sessionPath });
    assert.ok(storageBeforeDelete.snapshot_count >= 1);
    assert.ok(storageBeforeDelete.total_blob_bytes >= storageBeforeDelete.referenced_blob_bytes);
    assert.ok(storageBeforeDelete.orphan_blob_count >= 0);
    const removedCheckpoint = await store.deleteCheckpoint({ sessionPath, checkpointName: 'Before release' });
    assert.equal(removedCheckpoint.checkpoint_name, 'Before release');
    assert.deepEqual(await store.listCheckpoints({ sessionPath }), []);
    assert.equal(await store.getTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'checkpoint', checkpointName: 'Before release' }), null);
    if (storageBeforeDelete.orphan_blob_count > 0) {
      await store.cleanupOrphanBlobs({ sessionPath, expectedOrphanBlobCount: storageBeforeDelete.orphan_blob_count,
        expectedOrphanBlobBytes: storageBeforeDelete.orphan_blob_bytes });
    }
    const invalidManifestName = `snapshot-base-00000000-${'f'.repeat(32)}.json`;
    const invalidManifestPath = path.join(sessionPath, 'turn-snapshots', invalidManifestName);
    await adapter.writeJsonAtomically(invalidManifestPath, {
      artifact_type: 'session_turn_snapshot', schema_version: 1, snapshot_stage: 'base',
      query_entry_index: 0, snapshot_revision: 999, workspace_files: [],
    });
    const retainedDuringAuditFailure = await store.saveTurnSnapshot({
      sessionPath, stage: 'base', queryBody: 'request', queryEntryIndex: 0,
    });
    assert.equal(retainedDuringAuditFailure.cleanup_completed, false);
    assert.equal((await readdir(path.join(sessionPath, 'turn-snapshots'))).filter((name) => name.startsWith('snapshot-base-')).length, 3);
    await adapter.deleteFile(invalidManifestPath);
    const originalTaskBlob = await readFile(selectedCompleted.task_path);
    await adapter.writeBytesAtomically(selectedCompleted.task_path, Buffer.from('tampered', 'utf8'));
    await assert.rejects(store.getTurnSnapshot({
      sessionPath, queryEntryIndex: 0, stage: 'completed', candidateId: completed.manifest.response_candidate_id,
    }), /hash\/size verification/i);
    assert.equal((await readdir(path.join(sessionPath, 'turn-snapshots'))).filter((name) => name.endsWith('.json')).length, 4);
    await adapter.writeBytesAtomically(selectedCompleted.task_path, originalTaskBlob);

    // 依頼と回答を編集した後も、明示的に参照された候補の復帰点を選択できる。
    const edited = structuredClone(candidateConversation);
    edited.entries[0].body = 'edited request';
    edited.entries[0].response_candidates[1].response_text = 'edited answer';
    await adapter.writeJsonAtomically(conversationPath, edited);
    assert.equal(await store.getTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'completed' }), null);
    const invalidRevision = structuredClone(edited);
    invalidRevision.entries[0].response_candidates[1].snapshot_revision += 1;
    await adapter.writeJsonAtomically(conversationPath, invalidRevision);
    await assert.rejects(store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'completed',
      candidateId: completed.manifest.response_candidate_id }), { code: 'SNAPSHOT_CANDIDATE_MISMATCH' });
    await adapter.writeJsonAtomically(conversationPath, edited);
    await store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'completed',
      candidateId: completed.manifest.response_candidate_id });
    const afterEdit = await adapter.readJson(conversationPath);
    assert.equal(afterEdit.entries[0].body, 'edited request');
    assert.equal(afterEdit.entries[1].body, 'edited answer');
    const newCandidateId = String(123).padStart(32, '0');
    const newSnapshot = await store.saveTurnSnapshot({ sessionPath, stage: 'completed', responseCandidateId: newCandidateId });
    const latest = await store.getTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'completed', candidateId: newCandidateId });
    assert.equal(latest.manifest_name, newSnapshot.manifest_name);
    afterEdit.entries[0].response_candidates.push({ id: newCandidateId, manifest: newSnapshot.manifest_name,
      snapshot_revision: newSnapshot.snapshot_revision, response_text: newSnapshot.manifest.response_text });
    await adapter.writeJsonAtomically(conversationPath, afterEdit);
    for (const id of [newCandidateId, completed.manifest.response_candidate_id, newCandidateId]) {
      await store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'completed', candidateId: id });
      assert.equal((await adapter.readJson(conversationPath)).entries[0].active_candidate_id, id);
    }
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    const entries = await readdir(actualDirectory, { withFileTypes: true });
    const noReparseEntries = !(await containsSymbolicLink(actualDirectory));
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory) || path.isAbsolute(relative)
        || !path.basename(directory).startsWith(`ataraxia-turn-snapshot-${ownerId}-`)
        || markerId !== ownerId || !noReparseEntries || !entries.some((entry) => entry.name === 'Project')) {
      throw new Error(`Refused to clean test data without verified ownership: ${directory}`);
    }
    await rm(actualDirectory, { recursive: true, force: false });
  }
  assert.equal(await lstat(directory).then(() => true, () => false), false);
});

test('rejects a legacy absolute Windows workspace path in a verified snapshot without changing the task',
  { skip: !shouldRunNodeLinkOperationCase() }, async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-legacy-snapshot-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const projectPath = path.join(directory, 'Project');
  const sessionPath = path.join(projectPath, 'sessions', 'session-1');
  const workspacePath = path.join(sessionPath, 'workspace');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(workspacePath, { recursive: true });
    await writeFile(path.join(projectPath, 'project.json'), JSON.stringify({ artifact_type: 'project' }), { encoding: 'utf8', flag: 'wx' });
    await writeFile(path.join(sessionPath, 'session.json'), JSON.stringify({
      artifact_type: 'session', id: 'session-1', task_file: 'session-1.task.json',
    }), { encoding: 'utf8', flag: 'wx' });
    const taskPath = path.join(sessionPath, 'session-1.task.json');
    await writeFile(taskPath, JSON.stringify({ name: 'session-1', working_directory: 'workspace', goal: 'request', roles: [], workflow: { stages: [] } }), { encoding: 'utf8', flag: 'wx' });
    await writeFile(path.join(sessionPath, 'conversation.json'), JSON.stringify({ artifact_type: 'conversation', schema_version: 1,
      entries: [{ kind: 'user_query', body: 'request', timestamp: '2026-12-10T00:00:00.000Z', entry_id: '11111111-1111-4111-8111-111111111111' }] }), { encoding: 'utf8', flag: 'wx' });

    const adapter = createNodeFileSystemAdapter();
    const store = createSessionSnapshotStore({ fileSystem: adapter, paths: createNodePathAdapter(), hashText: hashUtf8Sha256,
      now: () => new Date('2026-12-06T10:00:00Z'),
      createId: () => randomUUID().replaceAll('-', '') });
    const saved = await store.saveTurnSnapshot({ sessionPath, stage: 'base', queryBody: 'request', queryEntryIndex: 0 });
    const legacyTask = { name: 'session-1', working_directory: 'F:\\ChatGPT\\Ataraxia\\projects\\OldProject\\sessions\\session-1\\workspace',
      goal: 'request', roles: [], workflow: { stages: [] } };
    const legacyBytes = Buffer.from(JSON.stringify(legacyTask));
    const legacyHash = createHash('sha256').update(legacyBytes).digest('hex');
    const blobPath = path.join(sessionPath, 'turn-snapshots', 'blobs', `${legacyHash}.blob`);
    await adapter.writeBytesAtomically(blobPath, legacyBytes);
    const legacyManifest = { ...saved.manifest, task_sha256: legacyHash };
    await adapter.writeJsonAtomically(saved.manifest_path, legacyManifest);

    await assert.rejects(store.restoreTurnSnapshot({ sessionPath, queryEntryIndex: 0, stage: 'base' }),
      { code: 'SNAPSHOT_TASK_INVALID' });

    assert.equal((await adapter.readJson(taskPath)).working_directory, 'workspace');
  } finally {
    await removeOwnedFixture(directory, ownerMarker, ownerId);
  }
});
