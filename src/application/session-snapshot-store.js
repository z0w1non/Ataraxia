import { findConversationAnswerForRequest, validateConversation } from '../domain/conversation-model.js';
import { createSessionTurnSnapshotManifest, validateSessionTurnSnapshotManifest } from '../domain/session-snapshot.js';

const defaultMaxFiles = 10_000;
const defaultMaxBytes = 536_870_912;
const snapshotFreeSpaceReserveBytes = 16_777_216n;
const sha256Pattern = /^[a-f0-9]{64}$/;

function comparePaths(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function createSessionSnapshotStore({
  fileSystem,
  paths,
  maxFiles = defaultMaxFiles,
  maxBytes = defaultMaxBytes,
  getAvailableDiskBytes = fileSystem?.getAvailableDiskBytes,
  now,
  createId,
  hashText,
}) {
  if (typeof fileSystem?.inspectPath !== 'function'
      || typeof fileSystem?.listEntries !== 'function'
      || typeof fileSystem?.ensureDirectory !== 'function'
      || typeof fileSystem?.hashFile !== 'function'
      || typeof fileSystem?.copyFileAtomically !== 'function'
      || typeof fileSystem?.deleteFile !== 'function'
      || typeof fileSystem?.readJson !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof getAvailableDiskBytes !== 'function'
      || typeof paths?.resolveWorkspacePath !== 'function'
      || typeof paths?.resolveSessionFilePath !== 'function'
      || typeof paths?.resolveProjectPathFromSession !== 'function'
      || typeof paths?.resolveProjectSettingsPathFromSession !== 'function'
      || typeof paths?.pathsEqual !== 'function'
      || typeof paths?.normalizeLegacySessionWorkspace !== 'function'
      || typeof paths?.resolveWorkspaceFilePath !== 'function'
      || typeof paths?.resolveSnapshotBlobDirectory !== 'function'
      || typeof paths?.resolveSnapshotBlobPath !== 'function'
      || typeof paths?.resolveSnapshotBlobEntryPath !== 'function'
      || typeof paths?.isWithinDirectory !== 'function'
      || !Number.isSafeInteger(maxFiles) || maxFiles < 1
      || !Number.isSafeInteger(maxBytes) || maxBytes < 1
      || typeof now !== 'function' || typeof createId !== 'function' || typeof hashText !== 'function') {
    throw new TypeError('Session snapshot store requires filesystem, path and positive limit ports.');
  }
  const mutationQueues = new Map();

  function serializeSessionMutation(sessionPath, operation) {
    const previous = mutationQueues.get(sessionPath) ?? Promise.resolve();
    const pending = previous.then(operation);
    mutationQueues.set(sessionPath, pending.catch(() => undefined));
    return pending;
  }

  async function getSessionSnapshotContext(sessionPath) {
    const sessionInfo = await fileSystem.inspectPath(sessionPath);
    if (!sessionInfo?.isDirectory || sessionInfo.isSymbolicLink) {
      throw Object.assign(new Error('Snapshot management requires a real session directory.'), { code: 'UNSAFE_SESSION' });
    }
    const metadata = await readSafeJson(paths.resolveSessionFilePath(sessionPath, 'session.json'), 262_144, 'Session metadata');
    const conversation = validateConversation(await readSafeJson(
      paths.resolveSessionFilePath(sessionPath, 'conversation.json'), 16_777_216, 'Session conversation'));
    if (!metadata || metadata.artifact_type !== 'session' || typeof metadata.id !== 'string') {
      throw Object.assign(new Error('Session metadata is invalid.'), { code: 'SESSION_METADATA_INVALID' });
    }
    const projectPath = paths.resolveProjectPathFromSession(sessionPath);
    const sessionsRoot = paths.resolveSessionRoot(projectPath);
    const expectedSessionPath = paths.resolveSessionPath(sessionsRoot, metadata.id);
    const projectInfo = await fileSystem.inspectPath(projectPath);
    const sessionsInfo = await fileSystem.inspectPath(sessionsRoot);
    if (!paths.isWithinDirectory(projectPath, sessionsRoot) || !paths.isWithinDirectory(sessionsRoot, sessionPath)
        || !paths.pathsEqual(expectedSessionPath, sessionPath) || !projectInfo?.isDirectory || projectInfo.isSymbolicLink
        || !sessionsInfo?.isDirectory || sessionsInfo.isSymbolicLink) {
      throw Object.assign(new Error('Snapshot session must be directly beneath its project sessions directory.'), { code: 'UNSAFE_SESSION' });
    }
    const snapshotRoot = paths.resolveSessionFilePath(sessionPath, 'turn-snapshots');
    const rootInfo = await fileSystem.inspectPath(snapshotRoot);
    if (!rootInfo) return { metadata, conversation, snapshotRoot, entries: [] };
    if (!rootInfo.isDirectory || rootInfo.isSymbolicLink || !paths.isWithinDirectory(sessionPath, snapshotRoot)) {
      throw Object.assign(new Error('Snapshot storage is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    }
    return { metadata, conversation, snapshotRoot, entries: await fileSystem.listEntries(snapshotRoot) };
  }

  async function validateSnapshotInventoryManifest(entry, context) {
    if (entry.isSymbolicLink || !entry.isFile || !/^snapshot-(?:base|completed|checkpoint)-\d{8}-[a-f0-9]{32}\.json$/u.test(entry.name)) {
      throw Object.assign(new Error('Snapshot manifest entry is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    }
    const manifestPath = paths.resolveSessionFilePath(context.snapshotRoot, entry.name);
    if (!paths.isWithinDirectory(context.snapshotRoot, manifestPath)) {
      throw Object.assign(new Error('Snapshot manifest path escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    }
    const raw = await readSafeJson(manifestPath, 4_194_304, 'Snapshot manifest');
    const query = context.conversation.entries[raw?.query_entry_index];
    if (!query || query.kind !== 'user_query') {
      throw Object.assign(new Error('Snapshot manifest does not reference a saved user request.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
    }
    const manifest = validateSessionTurnSnapshotManifest(raw, query.body, { hashText });
    if (manifest.session_id !== context.metadata.id
        || entry.name !== `snapshot-${manifest.snapshot_stage}-${String(manifest.query_entry_index).padStart(8, '0')}-${entry.name.match(/[a-f0-9]{32}/u)?.[0]}.json`) {
      throw Object.assign(new Error('Snapshot manifest does not match its session or filename.'), { code: 'SNAPSHOT_MANIFEST_INVALID' });
    }
    return { manifest, manifestName: entry.name, manifestPath };
  }

  async function listCheckpointsCore({ sessionPath } = {}) {
    const context = await getSessionSnapshotContext(sessionPath);
    const checkpoints = [];
    const names = new Set();
    for (const entry of context.entries) {
      if (!entry.name.startsWith('snapshot-checkpoint-')) continue;
      const { manifest, manifestName } = await validateSnapshotInventoryManifest(entry, context);
      const name = manifest.checkpoint_name;
      const key = name.toLocaleLowerCase('en-US');
      if (!name || names.has(key)) throw Object.assign(new Error('Session contains an invalid or duplicate checkpoint name.'), { code: 'SNAPSHOT_CHECKPOINT_DUPLICATE' });
      names.add(key);
      checkpoints.push({ checkpoint_name: name, captured_at: manifest.captured_at,
        snapshot_revision: manifest.snapshot_revision, query_entry_index: manifest.query_entry_index,
        manifest_name: manifestName });
    }
    return checkpoints.sort((left, right) => Date.parse(right.captured_at) - Date.parse(left.captured_at)
      || left.checkpoint_name.localeCompare(right.checkpoint_name, 'en'));
  }

  async function getStorageUsageCore({ sessionPath } = {}) {
    const context = await getSessionSnapshotContext(sessionPath);
    const referenced = new Set();
    let snapshotCount = 0;
    for (const entry of context.entries) {
      if (!entry.name.startsWith('snapshot-') || !entry.name.endsWith('.json')) continue;
      const { manifest } = await validateSnapshotInventoryManifest(entry, context);
      snapshotCount += 1;
      for (const hash of [manifest.task_sha256, manifest.state_sha256, manifest.conversation_sha256,
        ...manifest.workspace_files.map((file) => file.sha256)]) {
        if (hash) referenced.add(hash);
      }
    }
    const blobDirectory = paths.resolveSnapshotBlobDirectory(context.snapshotRoot);
    if (!paths.isWithinDirectory(context.snapshotRoot, blobDirectory)) {
      throw Object.assign(new Error('Snapshot blob directory escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    }
    const blobRoot = await fileSystem.inspectPath(blobDirectory);
    if (!blobRoot && referenced.size) throw Object.assign(new Error('Snapshot storage is missing a referenced blob directory.'), { code: 'SNAPSHOT_BLOB_INVALID' });
    if (blobRoot && (!blobRoot.isDirectory || blobRoot.isSymbolicLink)) {
      throw Object.assign(new Error('Snapshot blob storage is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    }
    let totalBytes = 0; let referencedBytes = 0; let orphanBytes = 0;
    let blobCount = 0; let referencedBlobCount = 0; let orphanBlobCount = 0;
    const found = new Set();
    if (blobRoot) {
      for (const entry of await fileSystem.listEntries(blobDirectory)) {
        if (entry.isSymbolicLink || !entry.isFile) throw Object.assign(new Error('Snapshot storage refuses linked or non-file blobs.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
        const match = /^([a-f0-9]{64})\.blob$/u.exec(entry.name);
        if (!match) {
          if (entry.name.endsWith('.blob')) throw Object.assign(new Error('Snapshot storage contains an invalid blob name.'), { code: 'SNAPSHOT_BLOB_INVALID' });
          continue;
        }
        const hash = match[1];
        const blobPath = paths.resolveSnapshotBlobPath(context.snapshotRoot, hash);
        if (!paths.isWithinDirectory(blobDirectory, blobPath)
            || !paths.pathsEqual(blobPath, paths.resolveSnapshotBlobEntryPath(blobDirectory, entry.name))) {
          throw Object.assign(new Error('Snapshot blob path escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
        }
        const info = await fileSystem.inspectPath(blobPath);
        if (!info?.isFile || info.isSymbolicLink || info.size !== entry.size || await fileSystem.hashFile(blobPath) !== hash) {
          throw Object.assign(new Error('Snapshot blob is missing or failed hash/size verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
        }
        found.add(hash); totalBytes += info.size; blobCount += 1;
        if (referenced.has(hash)) { referencedBytes += info.size; referencedBlobCount += 1; }
        else { orphanBytes += info.size; orphanBlobCount += 1; }
      }
    }
    for (const hash of referenced) if (!found.has(hash)) {
      throw Object.assign(new Error('Snapshot storage is missing a referenced blob.'), { code: 'SNAPSHOT_BLOB_INVALID' });
    }
    return { snapshot_count: snapshotCount, total_blob_bytes: totalBytes,
      referenced_blob_bytes: referencedBytes, orphan_blob_bytes: orphanBytes,
      blob_count: blobCount, referenced_blob_count: referencedBlobCount, orphan_blob_count: orphanBlobCount };
  }

  async function cleanupOrphanBlobsCore({ sessionPath, expectedOrphanBlobCount, expectedOrphanBlobBytes } = {}) {
    const before = await getStorageUsageCore({ sessionPath });
    if (expectedOrphanBlobCount !== undefined && expectedOrphanBlobCount !== before.orphan_blob_count
        || expectedOrphanBlobBytes !== undefined && expectedOrphanBlobBytes !== before.orphan_blob_bytes) {
      throw Object.assign(new Error('Snapshot cleanup data changed since confirmation.'), { code: 'SNAPSHOT_CLEANUP_STALE' });
    }
    const context = await getSessionSnapshotContext(sessionPath);
    const blobDirectory = paths.resolveSnapshotBlobDirectory(context.snapshotRoot);
    const removed = [];
    const referenced = await getReferencedSnapshotHashes(context);
    if (await fileSystem.inspectPath(blobDirectory)) {
      for (const entry of await fileSystem.listEntries(blobDirectory)) {
        const hash = /^([a-f0-9]{64})\.blob$/u.exec(entry.name)?.[1];
        if (hash && (entry.isSymbolicLink || !entry.isFile)) {
          throw Object.assign(new Error('Snapshot cleanup refuses linked or non-file blobs.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
        }
        if (!hash) continue;
        if (!referenced.has(hash)) {
          const blobPath = paths.resolveSnapshotBlobPath(context.snapshotRoot, hash);
          if (!paths.isWithinDirectory(blobDirectory, blobPath)
              || !paths.pathsEqual(blobPath, paths.resolveSnapshotBlobEntryPath(blobDirectory, entry.name))) {
            throw Object.assign(new Error('Snapshot blob path escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
          }
          await fileSystem.deleteFile(blobPath);
          removed.push({ hash, size: entry.size });
        }
      }
    }
    const after = await getStorageUsageCore({ sessionPath });
    return { removed_blob_count: removed.length, removed_bytes: removed.reduce((sum, item) => sum + item.size, 0), storage: after };
  }

  async function getReferencedSnapshotHashes(context) {
    const referenced = new Set();
    for (const entry of context.entries) {
      if (!entry.name.startsWith('snapshot-') || !entry.name.endsWith('.json')) continue;
      const { manifest } = await validateSnapshotInventoryManifest(entry, context);
      for (const hash of [manifest.task_sha256, manifest.state_sha256, manifest.conversation_sha256,
        ...manifest.workspace_files.map((file) => file.sha256)]) if (hash) referenced.add(hash);
    }
    return referenced;
  }

  async function verifySnapshotCapacity(directoryPath, blobBytes) {
    let availableBytes;
    try { availableBytes = await getAvailableDiskBytes(directoryPath); }
    catch (cause) {
      throw Object.assign(new Error('Snapshot destination free space could not be checked.'), {
        code: 'SNAPSHOT_CAPACITY_CHECK_FAILED', cause,
      });
    }
    if (typeof availableBytes === 'number' && Number.isSafeInteger(availableBytes) && availableBytes >= 0) {
      availableBytes = BigInt(availableBytes);
    }
    if (typeof availableBytes !== 'bigint' || availableBytes < 0n) {
      throw Object.assign(new TypeError('Free-space port returned an invalid byte count.'), { code: 'SNAPSHOT_CAPACITY_CHECK_FAILED' });
    }
    const requiredBytes = BigInt(blobBytes) + snapshotFreeSpaceReserveBytes;
    if (availableBytes < requiredBytes) {
      throw Object.assign(new Error('SNAPSHOT_DISK_SPACE_INSUFFICIENT'), {
        code: 'SNAPSHOT_DISK_SPACE_INSUFFICIENT', availableBytes: availableBytes.toString(),
        requiredBytes: requiredBytes.toString(), blobBytes,
      });
    }
  }

  async function captureWorkspace({ sessionPath, hashOnly = false }) {
    if (typeof sessionPath !== 'string' || !sessionPath) {
      throw new TypeError('Session path is required.');
    }
    const sessionInfo = await fileSystem.inspectPath(sessionPath);
    if (!sessionInfo?.isDirectory || sessionInfo.isSymbolicLink) {
      throw Object.assign(new Error('Session snapshot requires a real session directory.'), { code: 'UNSAFE_SESSION' });
    }
    const workspacePath = paths.resolveWorkspacePath(sessionPath);
    const snapshotRoot = paths.resolveSessionFilePath(sessionPath, 'turn-snapshots');
    if (!paths.isWithinDirectory(sessionPath, workspacePath) || !paths.isWithinDirectory(sessionPath, snapshotRoot)) {
      throw Object.assign(new Error('Session snapshot paths escaped their session directory.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    }
    const workspaceInfo = await fileSystem.inspectPath(workspacePath);
    if (!workspaceInfo?.isDirectory || workspaceInfo.isSymbolicLink) {
      throw Object.assign(new Error('Session snapshot requires a real workspace directory.'), { code: 'UNSAFE_WORKSPACE' });
    }

    const files = [];
    const pending = [{ directoryPath: workspacePath, prefix: '' }];
    let totalBytes = 0;
    while (pending.length > 0) {
      const { directoryPath, prefix } = pending.pop();
      const directoryInfo = await fileSystem.inspectPath(directoryPath);
      if (!directoryInfo?.isDirectory || directoryInfo.isSymbolicLink) {
        throw Object.assign(new Error('Session snapshot refuses a symbolic link or invalid workspace directory.'), { code: 'UNSAFE_WORKSPACE_ENTRY' });
      }
      const entries = await fileSystem.listEntries(directoryPath);
      if (!Array.isArray(entries)) throw new TypeError('Workspace listing must return an array.');
      for (const entry of entries) {
        if (!entry || typeof entry.name !== 'string' || !entry.name || entry.name === '.' || entry.name === '..'
            || entry.name.includes('/') || entry.name.includes('\\')) {
          throw Object.assign(new Error('Session snapshot contains an invalid workspace entry name.'), { code: 'UNSAFE_WORKSPACE_ENTRY' });
        }
        const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
        const fullPath = paths.resolveWorkspaceFilePath(workspacePath, relativePath);
        if (!paths.isWithinDirectory(workspacePath, fullPath)) {
          throw Object.assign(new Error('Session snapshot entry escaped the workspace.'), { code: 'UNSAFE_WORKSPACE_PATH' });
        }
        const info = await fileSystem.inspectPath(fullPath);
        if (!info || info.isSymbolicLink) {
          throw Object.assign(new Error('Session snapshot refuses symbolic links in the workspace.'), { code: 'UNSAFE_WORKSPACE_ENTRY' });
        }
        if (info.isDirectory) {
          pending.push({ directoryPath: fullPath, prefix: relativePath });
          continue;
        }
        if (!info.isFile || !Number.isSafeInteger(info.size) || info.size < 0) {
          throw Object.assign(new Error('Session snapshot supports only regular workspace files.'), { code: 'UNSAFE_WORKSPACE_ENTRY' });
        }
        files.push({ relative_path: relativePath, source_path: fullPath, byte_length: info.size });
        totalBytes += info.size;
        if (files.length > maxFiles) throw new RangeError('Session snapshot exceeds the file limit.');
        if (!Number.isSafeInteger(totalBytes) || totalBytes > maxBytes) throw new RangeError('Session snapshot exceeds the size limit.');
      }
    }
    files.sort((left, right) => comparePaths(left.relative_path, right.relative_path));

    if (hashOnly) {
      const hashes = [];
      for (const file of files) {
        const sha256 = await fileSystem.hashFile(file.source_path);
        if (typeof sha256 !== 'string' || !sha256Pattern.test(sha256)) throw new TypeError('Filesystem returned an invalid SHA-256 digest.');
        hashes.push({ relative_path: file.relative_path, sha256, byte_length: file.byte_length });
      }
      return { files: hashes, total_bytes: totalBytes };
    }

    const snapshotInfo = await fileSystem.inspectPath(snapshotRoot);
    if (snapshotInfo && (!snapshotInfo.isDirectory || snapshotInfo.isSymbolicLink)) {
      throw Object.assign(new Error('Session snapshot storage must be a real directory.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    }
    const blobDirectory = paths.resolveSnapshotBlobDirectory(snapshotRoot);
    const blobDirectoryInfo = await fileSystem.inspectPath(blobDirectory);
    if (blobDirectoryInfo && (!blobDirectoryInfo.isDirectory || blobDirectoryInfo.isSymbolicLink)) {
      throw Object.assign(new Error('Session snapshot blob storage must be a real directory.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    }
    await fileSystem.ensureDirectory(blobDirectory);

    const byHash = new Map();
    for (const file of files) {
      const sha256 = await fileSystem.hashFile(file.source_path);
      if (typeof sha256 !== 'string' || !sha256Pattern.test(sha256)) {
        throw new TypeError('Filesystem returned an invalid SHA-256 digest.');
      }
      const blobPath = paths.resolveSnapshotBlobPath(snapshotRoot, sha256);
      if (!paths.isWithinDirectory(blobDirectory, blobPath)) {
        throw Object.assign(new Error('Session snapshot blob path escaped its storage directory.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
      }
      const blobInfo = await fileSystem.inspectPath(blobPath);
      if (blobInfo) {
        if (!blobInfo.isFile || blobInfo.isSymbolicLink || blobInfo.size !== file.byte_length
            || await fileSystem.hashFile(blobPath) !== sha256) {
          throw Object.assign(new Error('Existing session snapshot blob failed verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
        }
      } else {
        await verifySnapshotCapacity(blobDirectory, file.byte_length);
        const copied = await fileSystem.copyFileAtomically(file.source_path, blobPath, { maxBytes: file.byte_length });
        if (copied?.sha256 !== sha256 || copied?.byteLength !== file.byte_length) {
          try { await fileSystem.deleteFile(blobPath); } catch (cleanupError) {
            throw Object.assign(new Error('Copied session snapshot blob failed verification and cleanup.'), {
              code: 'SNAPSHOT_BLOB_CLEANUP_FAILED', cause: cleanupError,
            });
          }
          throw Object.assign(new Error('Copied session snapshot blob failed verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
        }
      }
      byHash.set(sha256, { sha256, byte_length: file.byte_length });
      file.sha256 = sha256;
    }

    return {
      files: files.map(({ relative_path, sha256, byte_length }) => ({ relative_path, sha256, byte_length })),
      blobs: [...byHash.values()].sort((left, right) => comparePaths(left.sha256, right.sha256)),
      total_bytes: totalBytes,
    };
  }

  function normalizedId(value, label) {
    const normalized = String(value).replaceAll('-', '').toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(normalized)) throw new TypeError(`${label} provider must return a 128-bit hexadecimal ID.`);
    return normalized;
  }

  async function copyPathToBlob(sessionPath, snapshotRoot, blobDirectory, sourcePath, maxFileBytes) {
    if (!paths.isWithinDirectory(sessionPath, sourcePath)) {
      throw Object.assign(new RangeError('Session snapshot source escaped its session.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    }
    const sourceInfo = await fileSystem.inspectPath(sourcePath);
    if (!sourceInfo?.isFile || sourceInfo.isSymbolicLink || sourceInfo.size > maxFileBytes) {
      throw Object.assign(new Error('Session snapshot source is missing, linked, invalid, or too large.'), { code: 'UNSAFE_SNAPSHOT_SOURCE' });
    }
    const sha256 = await fileSystem.hashFile(sourcePath);
    if (typeof sha256 !== 'string' || !sha256Pattern.test(sha256)) throw new TypeError('Filesystem returned an invalid SHA-256 digest.');
    const blobPath = paths.resolveSnapshotBlobPath(snapshotRoot, sha256);
    if (!paths.isWithinDirectory(blobDirectory, blobPath)) throw Object.assign(new Error('Session snapshot blob escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    const existing = await fileSystem.inspectPath(blobPath);
    if (existing) {
      if (!existing.isFile || existing.isSymbolicLink || existing.size !== sourceInfo.size
          || await fileSystem.hashFile(blobPath) !== sha256) {
        throw Object.assign(new Error('Existing session snapshot blob failed verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
      }
    } else {
      await verifySnapshotCapacity(blobDirectory, sourceInfo.size);
      const copied = await fileSystem.copyFileAtomically(sourcePath, blobPath, { maxBytes: sourceInfo.size });
      if (copied?.sha256 !== sha256 || copied?.byteLength !== sourceInfo.size) {
        try { await fileSystem.deleteFile(blobPath); } catch (cleanupError) {
          throw Object.assign(new Error('Copied session snapshot blob failed verification and cleanup.'), {
            code: 'SNAPSHOT_BLOB_CLEANUP_FAILED', cause: cleanupError,
          });
        }
        throw Object.assign(new Error('Copied session snapshot blob failed verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
      }
    }
    return { sha256, byteLength: sourceInfo.size };
  }

  async function readSafeJson(filePath, maximumBytes, label, { required = true } = {}) {
    const info = await fileSystem.inspectPath(filePath);
    if (!info && !required) return null;
    if (!info?.isFile || info.isSymbolicLink || info.size > maximumBytes) {
      throw Object.assign(new Error(`${label} is missing, linked, invalid, or too large.`), { code: 'UNSAFE_SNAPSHOT_SOURCE' });
    }
    return fileSystem.readJson(filePath);
  }

  async function nextSnapshotRevision(snapshotRoot, stage, queryEntryIndex) {
    const rootInfo = await fileSystem.inspectPath(snapshotRoot);
    if (!rootInfo) return 1;
    if (!rootInfo.isDirectory || rootInfo.isSymbolicLink) throw Object.assign(new Error('Snapshot manifest directory is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    const entries = await fileSystem.listEntries(snapshotRoot);
    let revision = 1;
    for (const entry of entries) {
      if (entry.isSymbolicLink) throw Object.assign(new Error('Snapshot storage refuses symbolic links.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
      if (!entry.name.startsWith('snapshot-') || !entry.name.endsWith('.json')) continue;
      if (!entry.isFile || entry.isSymbolicLink) throw Object.assign(new Error('Snapshot manifest entry is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
      const manifestPath = paths.resolveSessionFilePath(snapshotRoot, entry.name);
      if (!paths.isWithinDirectory(snapshotRoot, manifestPath)) throw Object.assign(new Error('Snapshot manifest path escaped its directory.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
      let existing;
      try { existing = await fileSystem.readJson(manifestPath); }
      catch (error) { throw Object.assign(new Error(`Snapshot manifest could not be validated: ${entry.name}`), { code: 'SNAPSHOT_MANIFEST_INVALID', cause: error }); }
      if (!existing || existing.artifact_type !== 'session_turn_snapshot' || existing.schema_version !== 1
          || !Array.isArray(existing.workspace_files)) {
        throw Object.assign(new Error(`Snapshot manifest is invalid: ${entry.name}`), { code: 'SNAPSHOT_MANIFEST_INVALID' });
      }
      if (existing.snapshot_stage === stage && existing.query_entry_index === queryEntryIndex) {
        revision = Math.max(revision, existing.snapshot_revision + 1);
      }
    }
    return revision;
  }

  async function pruneSupersededBaseSnapshots({ snapshotRoot, blobDirectory, sessionId, queryBody, queryEntryIndex, conversationEntries, currentManifestName }) {
    const rootInfo = await fileSystem.inspectPath(snapshotRoot);
    const blobInfo = await fileSystem.inspectPath(blobDirectory);
    if (!rootInfo?.isDirectory || rootInfo.isSymbolicLink || !blobInfo?.isDirectory || blobInfo.isSymbolicLink) return false;
    const manifestEntries = await fileSystem.listEntries(snapshotRoot);
    const manifests = [];
    for (const entry of manifestEntries) {
      if (entry.isSymbolicLink) return false;
      if (!entry.name.startsWith('snapshot-') || !entry.name.endsWith('.json')) continue;
      if (!entry.isFile) return false;
      const manifestPath = paths.resolveSessionFilePath(snapshotRoot, entry.name);
      if (!paths.isWithinDirectory(snapshotRoot, manifestPath)) return false;
      let raw;
      try { raw = await readSafeJson(manifestPath, 4_194_304, 'Snapshot manifest'); } catch { return false; }
      const index = raw?.query_entry_index;
      const body = index === queryEntryIndex ? queryBody : conversationEntries[index]?.kind === 'user_query' ? conversationEntries[index].body : null;
      if (typeof body !== 'string') return false;
      let manifest;
      try { manifest = validateSessionTurnSnapshotManifest(raw, body, { hashText }); } catch { return false; }
      if (manifest.session_id !== sessionId || manifest.query_entry_index !== index) return false;
      const hashes = [manifest.task_sha256, manifest.state_sha256, manifest.conversation_sha256,
        ...manifest.workspace_files.map((file) => file.sha256)].filter(Boolean);
      for (const hash of hashes) {
        const blobPath = paths.resolveSnapshotBlobPath(snapshotRoot, hash);
        if (!paths.isWithinDirectory(blobDirectory, blobPath)) return false;
        const info = await fileSystem.inspectPath(blobPath);
        if (!info?.isFile || info.isSymbolicLink || await fileSystem.hashFile(blobPath) !== hash) return false;
        const workspaceEntry = manifest.workspace_files.find((file) => file.sha256 === hash);
        if (workspaceEntry && info.size !== workspaceEntry.byte_length) return false;
      }
      manifests.push({ name: entry.name, path: manifestPath, manifest });
    }
    const obsolete = manifests.filter(({ name, manifest }) => name !== currentManifestName
      && manifest.snapshot_stage === 'base' && manifest.query_entry_index === queryEntryIndex);
    const retainedHashes = new Set();
    for (const item of manifests) {
      if (obsolete.includes(item)) continue;
      const manifest = item.manifest;
      for (const hash of [manifest.task_sha256, manifest.state_sha256, manifest.conversation_sha256,
        ...manifest.workspace_files.map((file) => file.sha256)].filter(Boolean)) retainedHashes.add(hash);
    }
    const blobEntries = await fileSystem.listEntries(blobDirectory);
    const collectableBlobs = [];
    for (const entry of blobEntries) {
      const hash = entry.name.endsWith('.blob') ? entry.name.slice(0, -5) : '';
      if (entry.isSymbolicLink || !entry.isFile || !sha256Pattern.test(hash)) return false;
      const blobPath = paths.resolveSnapshotBlobPath(snapshotRoot, hash);
      if (!paths.isWithinDirectory(blobDirectory, blobPath) || await fileSystem.hashFile(blobPath) !== hash) return false;
      if (!retainedHashes.has(hash)) collectableBlobs.push(blobPath);
    }
    try {
      for (const item of obsolete) await fileSystem.deleteFile(item.path);
      for (const blobPath of collectableBlobs) await fileSystem.deleteFile(blobPath);
      return true;
    } catch {
      return false;
    }
  }

  async function saveTurnSnapshotCore({ sessionPath, stage, queryBody, queryEntryIndex, checkpointName = '', generationMetadata = null, responseCandidateId: requestedCandidateId = '', responseTextOverride }) {
    if (!['base', 'completed', 'checkpoint'].includes(stage)) throw new TypeError('Snapshot stage is invalid.');
    if (responseTextOverride !== undefined && (stage !== 'completed' || typeof requestedCandidateId !== 'string'
        || !requestedCandidateId || typeof responseTextOverride !== 'string' || !responseTextOverride.trim()
        || responseTextOverride.length > 60_000
        || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(responseTextOverride))) {
      throw new TypeError('A response text override requires a completed snapshot, candidate ID, and bounded clean answer.');
    }
    const sessionInfo = await fileSystem.inspectPath(sessionPath);
    if (!sessionInfo?.isDirectory || sessionInfo.isSymbolicLink) throw Object.assign(new Error('Session snapshot requires a real session directory.'), { code: 'UNSAFE_SESSION' });
    const sessionMetadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
    if (!paths.isWithinDirectory(sessionPath, sessionMetadataPath)) throw Object.assign(new Error('Session metadata path escaped its session.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    const sessionMetadata = await readSafeJson(sessionMetadataPath, 262_144, 'Session metadata');
    if (!sessionMetadata || sessionMetadata.artifact_type !== 'session'
        || typeof sessionMetadata.id !== 'string' || !sessionMetadata.id.startsWith('session-')) {
      throw Object.assign(new Error('Session metadata is invalid.'), { code: 'SESSION_METADATA_INVALID' });
    }
    const projectPath = paths.resolveProjectPathFromSession(sessionPath);
    const sessionsRoot = paths.resolveSessionRoot(projectPath);
    const expectedSessionPath = paths.resolveSessionPath(sessionsRoot, sessionMetadata.id);
    const projectInfo = await fileSystem.inspectPath(projectPath);
    const sessionsInfo = await fileSystem.inspectPath(sessionsRoot);
    if (!paths.isWithinDirectory(projectPath, sessionsRoot) || !paths.isWithinDirectory(sessionsRoot, sessionPath)
        || !paths.pathsEqual(expectedSessionPath, sessionPath)
        || !projectInfo?.isDirectory || projectInfo.isSymbolicLink
        || !sessionsInfo?.isDirectory || sessionsInfo.isSymbolicLink) {
      throw Object.assign(new Error('Snapshot session must be directly beneath its project sessions directory.'), { code: 'UNSAFE_SESSION' });
    }
    const taskFile = sessionMetadata.task_file;
    if (typeof taskFile !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}\.task\.json$/i.test(taskFile)) {
      throw Object.assign(new Error('Session task_file is invalid.'), { code: 'SESSION_TASK_FILE_INVALID' });
    }
    const taskPath = paths.resolveSessionFilePath(sessionPath, taskFile);
    const workspacePath = paths.resolveWorkspacePath(sessionPath);
    if (!paths.isWithinDirectory(sessionPath, taskPath) || !paths.isWithinDirectory(sessionPath, workspacePath)) {
      throw Object.assign(new Error('Session task or workspace path escaped its session.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    }
    const storedTask = await readSafeJson(taskPath, 4_194_304, 'Session task');
    const legacyWorkspace = paths.normalizeLegacySessionWorkspace(storedTask?.working_directory, sessionMetadata.id);
    const task = legacyWorkspace ? { ...storedTask, working_directory: legacyWorkspace } : storedTask;
    if (task.name !== sessionMetadata.id || typeof task.working_directory !== 'string'
        || (task.working_directory !== 'workspace' && !paths.pathsEqual(task.working_directory, workspacePath))) {
      throw Object.assign(new Error('Session task does not target its own workspace.'), { code: 'SESSION_WORKSPACE_INVALID' });
    }
    const statePath = paths.resolveSessionFilePath(sessionPath, 'state.json');
    const stateInfo = await fileSystem.inspectPath(statePath);
    if (!paths.isWithinDirectory(sessionPath, statePath)) throw Object.assign(new Error('Session state path escaped its session.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    if (stateInfo && (!stateInfo.isFile || stateInfo.isSymbolicLink || stateInfo.size > 2_097_152)) throw Object.assign(new Error('Session state is linked, invalid, or too large.'), { code: 'UNSAFE_SNAPSHOT_SOURCE' });
    const state = stateInfo ? await readSafeJson(statePath, 2_097_152, 'Session state') : null;
    const conversationPath = paths.resolveSessionFilePath(sessionPath, 'conversation.json');
    const conversationInfo = await fileSystem.inspectPath(conversationPath);
    if (!paths.isWithinDirectory(sessionPath, conversationPath)) throw Object.assign(new Error('Session conversation path escaped its session.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    if (conversationInfo && (!conversationInfo.isFile || conversationInfo.isSymbolicLink || conversationInfo.size > 16_777_216)) throw Object.assign(new Error('Session conversation is linked, invalid, or too large.'), { code: 'UNSAFE_SNAPSHOT_SOURCE' });
    let conversation = { schema_version: 1, artifact_type: 'conversation', entries: [] };
    if (conversationInfo) conversation = validateConversation(await readSafeJson(conversationPath, 16_777_216, 'Session conversation'));

    let queryIndex;
    let savedQuery;
    if (stage === 'base') {
      queryIndex = queryEntryIndex ?? conversation.entries.length;
      savedQuery = queryBody;
      if (!Number.isSafeInteger(queryIndex) || queryIndex < 0 || typeof savedQuery !== 'string') {
        throw new TypeError('A request-base snapshot requires a request body and valid entry index.');
      }
      if (queryIndex < conversation.entries.length) {
        const existingQuery = conversation.entries[queryIndex];
        if (existingQuery?.kind !== 'user_query' || existingQuery.body !== savedQuery) {
          throw Object.assign(new Error('Request-base snapshot does not match its saved conversation entry.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
        }
      } else if (queryIndex !== conversation.entries.length) {
        throw Object.assign(new Error('Request-base snapshot entry index is not the next conversation entry.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
      }
    } else {
      queryIndex = -1;
      for (let index = conversation.entries.length - 1; index >= 0; index -= 1) {
        if (conversation.entries[index].kind === 'user_query') { queryIndex = index; break; }
      }
      if (queryIndex < 0) throw new Error('Cannot snapshot a session without a saved user request.');
      savedQuery = conversation.entries[queryIndex].body;
      if (queryBody !== undefined && queryBody !== savedQuery) throw Object.assign(new Error('Snapshot request does not match the saved conversation.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
    }
    if (stage === 'completed' && (!stateInfo || !state || !Array.isArray(state.history))) {
      throw new Error('A completed snapshot requires a valid workflow state.');
    }
    if (stage === 'checkpoint' && !conversationInfo) throw new Error('A named checkpoint requires a saved conversation.');

    const projectSettingsPath = paths.resolveProjectSettingsPathFromSession(sessionPath);
    if (!paths.isWithinDirectory(projectPath, projectSettingsPath)) throw Object.assign(new Error('Project settings path escaped its project.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    const projectSettingsInfo = await fileSystem.inspectPath(projectSettingsPath);
    if (projectSettingsInfo?.isSymbolicLink || (projectSettingsInfo && !projectSettingsInfo.isFile)) throw Object.assign(new Error('Project settings path is unsafe.'), { code: 'UNSAFE_SNAPSHOT_SOURCE' });
    const projectMetadata = projectSettingsInfo
      ? await readSafeJson(projectSettingsPath, 262_144, 'Project settings') : {};

    let responseCandidateId = '';
    let responseText = '';
    let roleText = '';
    if (stage === 'completed') {
      for (let index = state.history.length - 1; index >= 0; index -= 1) {
        const item = state.history[index];
        const result = item?.result;
        if (!['answer', 'reporter', 'charactor'].includes(item?.role) || (item.status && item.status !== 'complete')
            || typeof result?.response_text !== 'string' || !result.response_text.trim()) continue;
        responseText = responseTextOverride ?? result.response_text;
        roleText = typeof result.role_text === 'string' ? result.role_text : '';
        responseCandidateId = requestedCandidateId
          ? normalizedId(requestedCandidateId, 'Snapshot candidate ID')
          : normalizedId(createId(), 'Snapshot candidate ID');
        break;
      }
      if (!responseCandidateId) throw new Error('A completed snapshot requires a completed Reporter answer.');
    }

    const snapshotRoot = paths.resolveSessionFilePath(sessionPath, 'turn-snapshots');
    const blobDirectory = paths.resolveSnapshotBlobDirectory(snapshotRoot);
    if (!paths.isWithinDirectory(sessionPath, snapshotRoot) || !paths.isWithinDirectory(snapshotRoot, blobDirectory)) {
      throw Object.assign(new Error('Session snapshot storage path escaped its session.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    }
    const snapshotInfo = await fileSystem.inspectPath(snapshotRoot);
    if (snapshotInfo && (!snapshotInfo.isDirectory || snapshotInfo.isSymbolicLink)) throw Object.assign(new Error('Session snapshot storage is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    const blobInfo = await fileSystem.inspectPath(blobDirectory);
    if (blobInfo && (!blobInfo.isDirectory || blobInfo.isSymbolicLink)) throw Object.assign(new Error('Session snapshot blob storage is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    const revision = await nextSnapshotRevision(snapshotRoot, stage, queryIndex);
    const instant = now();
    const capturedAt = instant instanceof Date ? instant : new Date(instant);
    const manifestId = normalizedId(createId(), 'Snapshot manifest ID');
    const taskSha256 = await fileSystem.hashFile(taskPath);
    const stateSha256 = stateInfo ? await fileSystem.hashFile(statePath) : null;
    const conversationSha256 = stage === 'checkpoint' ? await fileSystem.hashFile(conversationPath) : null;
    createSessionTurnSnapshotManifest({
      sessionId: sessionMetadata.id, stage, queryBody: savedQuery, queryEntryIndex: queryIndex,
      snapshotRevision: revision, capturedAt, taskSha256, stateSha256, conversationSha256,
      checkpointName, sessionMetadata, projectMetadata, generationMetadata,
      responseCandidateId, responseText, roleText, workspaceFiles: [], hashText,
    });
    const workspace = await captureWorkspace({ sessionPath });
    const taskBlob = await copyPathToBlob(sessionPath, snapshotRoot, blobDirectory, taskPath, 4_194_304);
    const stateBlob = stateInfo ? await copyPathToBlob(sessionPath, snapshotRoot, blobDirectory, statePath, 2_097_152) : null;
    const conversationBlob = stage === 'checkpoint'
      ? await copyPathToBlob(sessionPath, snapshotRoot, blobDirectory, conversationPath, 16_777_216) : null;
    const manifest = createSessionTurnSnapshotManifest({
      sessionId: sessionMetadata.id, stage, queryBody: savedQuery, queryEntryIndex: queryIndex,
      snapshotRevision: revision, capturedAt, taskSha256: taskBlob.sha256,
      stateSha256: stateBlob?.sha256 ?? null, conversationSha256: conversationBlob?.sha256 ?? null,
      checkpointName, sessionMetadata, projectMetadata, generationMetadata,
      responseCandidateId, responseText, roleText, workspaceFiles: workspace.files, hashText,
    });
    const manifestName = `snapshot-${stage}-${String(queryIndex).padStart(8, '0')}-${manifestId}.json`;
    const manifestPath = paths.resolveSessionFilePath(snapshotRoot, manifestName);
    if (!paths.isWithinDirectory(snapshotRoot, manifestPath)) throw Object.assign(new Error('Snapshot manifest path escaped its directory.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    await fileSystem.writeJsonAtomically(manifestPath, manifest);
    const cleanupCompleted = stage !== 'base' || await pruneSupersededBaseSnapshots({
      snapshotRoot, blobDirectory, sessionId: sessionMetadata.id, queryBody: savedQuery,
      queryEntryIndex: queryIndex, conversationEntries: conversation.entries, currentManifestName: manifestName,
    });
    return { manifest, manifest_name: manifestName, manifest_path: manifestPath, snapshot_revision: revision,
      query_entry_index: queryIndex, query_sha256: manifest.query_sha256, candidate_id: responseCandidateId,
      cleanup_completed: cleanupCompleted };
  }

  async function getTurnSnapshot({ sessionPath, queryEntryIndex, stage = 'completed', candidateId = '', checkpointName = '', manifestName = '' }) {
    if (!['base', 'completed', 'checkpoint'].includes(stage)
        || !Number.isSafeInteger(queryEntryIndex) || queryEntryIndex < 0) throw new TypeError('Snapshot selection is invalid.');
    const sessionInfo = await fileSystem.inspectPath(sessionPath);
    if (!sessionInfo?.isDirectory || sessionInfo.isSymbolicLink) throw Object.assign(new Error('Snapshot selection requires a real session directory.'), { code: 'UNSAFE_SESSION' });
    const sessionMetadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
    const sessionMetadata = await readSafeJson(sessionMetadataPath, 262_144, 'Session metadata');
    if (!sessionMetadata || sessionMetadata.artifact_type !== 'session' || typeof sessionMetadata.id !== 'string') {
      throw Object.assign(new Error('Session metadata is invalid.'), { code: 'SESSION_METADATA_INVALID' });
    }
    const projectPath = paths.resolveProjectPathFromSession(sessionPath);
    const sessionsRoot = paths.resolveSessionRoot(projectPath);
    const expectedSessionPath = paths.resolveSessionPath(sessionsRoot, sessionMetadata.id);
    const projectInfo = await fileSystem.inspectPath(projectPath);
    const sessionsInfo = await fileSystem.inspectPath(sessionsRoot);
    if (!paths.isWithinDirectory(projectPath, sessionsRoot) || !paths.isWithinDirectory(sessionsRoot, sessionPath)
        || !paths.pathsEqual(expectedSessionPath, sessionPath)
        || !projectInfo?.isDirectory || projectInfo.isSymbolicLink
        || !sessionsInfo?.isDirectory || sessionsInfo.isSymbolicLink) {
      throw Object.assign(new Error('Snapshot session must be directly beneath its project sessions directory.'), { code: 'UNSAFE_SESSION' });
    }
    const conversationPath = paths.resolveSessionFilePath(sessionPath, 'conversation.json');
    if (!paths.isWithinDirectory(sessionPath, conversationPath)) throw Object.assign(new Error('Session conversation path escaped its session.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    const conversation = validateConversation(await readSafeJson(conversationPath, 16_777_216, 'Session conversation'));
    const query = conversation.entries[queryEntryIndex];
    if (!query || query.kind !== 'user_query') throw new Error('A snapshot can only be selected for a saved user request.');
    const expectedQueryHash = hashText(query.body);
    if (typeof expectedQueryHash !== 'string' || !sha256Pattern.test(expectedQueryHash)) {
      throw new TypeError('Session snapshot SHA-256 port returned an invalid digest.');
    }
    const snapshotRoot = paths.resolveSessionFilePath(sessionPath, 'turn-snapshots');
    const snapshotInfo = await fileSystem.inspectPath(snapshotRoot);
    if (!snapshotInfo) return null;
    if (!snapshotInfo.isDirectory || snapshotInfo.isSymbolicLink || !paths.isWithinDirectory(sessionPath, snapshotRoot)) {
      throw Object.assign(new Error('Snapshot storage is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
    }
    const entries = await fileSystem.listEntries(snapshotRoot);
    const expectedName = new RegExp(`^snapshot-${stage}-${String(queryEntryIndex).padStart(8, '0')}-[a-f0-9]{32}\\.json$`);
    const candidates = [];
    for (const entry of entries) {
      if (!expectedName.test(entry.name)) continue;
      if (manifestName && entry.name !== manifestName) continue;
      if (!entry.isFile || entry.isSymbolicLink) throw Object.assign(new Error('Snapshot manifest is not a regular file.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });
      const manifestPath = paths.resolveSessionFilePath(snapshotRoot, entry.name);
      if (!paths.isWithinDirectory(snapshotRoot, manifestPath)) throw Object.assign(new Error('Snapshot manifest path escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
      const manifest = await readSafeJson(manifestPath, 4_194_304, 'Snapshot manifest');
      // 依頼の編集や削除後の位置再利用では、同じ位置に別の依頼の復帰点が残る。
      const referencedHistoricalQuery = stage === 'completed' && Boolean(manifestName && candidateId);
      if (!referencedHistoricalQuery && manifest?.session_id === sessionMetadata.id && manifest.snapshot_stage === stage
          && manifest.query_entry_index === queryEntryIndex && typeof manifest.query_sha256 === 'string'
          && sha256Pattern.test(manifest.query_sha256) && manifest.query_sha256 !== expectedQueryHash) continue;
      const validated = validateSessionTurnSnapshotManifest(manifest, query.body, { hashText,
        allowHistoricalQuery: referencedHistoricalQuery });
      if (validated.session_id !== sessionMetadata.id || validated.snapshot_stage !== stage
          || validated.query_entry_index !== queryEntryIndex
          || (!referencedHistoricalQuery && validated.query_sha256 !== expectedQueryHash)) {
        throw Object.assign(new Error('Snapshot manifest does not match its session or request.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
      }
      if (candidateId && validated.response_candidate_id !== candidateId) continue;
      if (stage === 'checkpoint' && validated.checkpoint_name !== checkpointName) continue;
      candidates.push({ manifest: validated, manifestName: entry.name });
    }
    if (candidates.length === 0) return null;
    candidates.sort((left, right) => right.manifest.snapshot_revision - left.manifest.snapshot_revision
      || Date.parse(right.manifest.captured_at) - Date.parse(left.manifest.captured_at));
    const selected = candidates[0];
    const blobDirectory = paths.resolveSnapshotBlobDirectory(snapshotRoot);
    const blobDirectoryInfo = await fileSystem.inspectPath(blobDirectory);
    if (!blobDirectoryInfo?.isDirectory || blobDirectoryInfo.isSymbolicLink) throw Object.assign(new Error('Snapshot blob storage is unsafe.'), { code: 'UNSAFE_SNAPSHOT_STORAGE' });

    async function verifiedBlob(sha256, maximumBytes, expectedBytes = undefined) {
      if (!sha256Pattern.test(sha256)) throw Object.assign(new Error('Snapshot contains an invalid blob hash.'), { code: 'SNAPSHOT_BLOB_INVALID' });
      const blobPath = paths.resolveSnapshotBlobPath(snapshotRoot, sha256);
      if (!paths.isWithinDirectory(blobDirectory, blobPath)) throw Object.assign(new Error('Snapshot blob path escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
      const info = await fileSystem.inspectPath(blobPath);
      if (!info?.isFile || info.isSymbolicLink || info.size > maximumBytes
          || (expectedBytes !== undefined && info.size !== expectedBytes)
          || await fileSystem.hashFile(blobPath) !== sha256) {
        throw Object.assign(new Error('Snapshot blob is missing or failed hash/size verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
      }
      return blobPath;
    }

    const taskPath = await verifiedBlob(selected.manifest.task_sha256, 4_194_304);
    const statePath = selected.manifest.state_sha256
      ? await verifiedBlob(selected.manifest.state_sha256, 2_097_152) : null;
    const workspaceFiles = [];
    for (const file of selected.manifest.workspace_files) {
      const blobPath = await verifiedBlob(file.sha256, maxBytes, file.byte_length);
      workspaceFiles.push({ source_path: blobPath, relative_path: file.path, sha256: file.sha256, byte_length: file.byte_length });
    }
    let savedConversation = null;
    if (stage === 'checkpoint') {
      const conversationBlob = await verifiedBlob(selected.manifest.conversation_sha256, 16_777_216);
      savedConversation = validateConversation(await readSafeJson(conversationBlob, 16_777_216, 'Snapshot conversation'));
      const savedQuery = savedConversation.entries[queryEntryIndex];
      if (!savedQuery || savedQuery.kind !== 'user_query' || savedQuery.body !== query.body) {
        throw Object.assign(new Error('Checkpoint conversation does not match its selected request.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
      }
    }
    return { manifest: selected.manifest, manifest_name: selected.manifestName,
      task_path: taskPath, state_path: statePath, workspace_files: workspaceFiles, conversation: savedConversation };
  }

  async function isAtBaseSnapshot({ sessionPath, queryEntryIndex }) {
    const snapshot = await getTurnSnapshot({ sessionPath, queryEntryIndex, stage: 'base' });
    if (!snapshot) return false;
    const metadata = await readSafeJson(paths.resolveSessionFilePath(sessionPath, 'session.json'), 262_144, 'Session metadata');
    if (typeof metadata.task_file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}\.task\.json$/i.test(metadata.task_file)) {
      throw Object.assign(new Error('Session task_file is invalid.'), { code: 'SESSION_TASK_FILE_INVALID' });
    }
    const taskPath = paths.resolveSessionFilePath(sessionPath, metadata.task_file);
    const statePath = paths.resolveSessionFilePath(sessionPath, 'state.json');
    const taskInfo = await fileSystem.inspectPath(taskPath);
    const stateInfo = await fileSystem.inspectPath(statePath);
    if (!taskInfo?.isFile || taskInfo.isSymbolicLink || taskInfo.size > 4_194_304
        || (stateInfo && (!stateInfo.isFile || stateInfo.isSymbolicLink || stateInfo.size > 2_097_152))) {
      throw Object.assign(new Error('Current Session task or state is unsafe.'), { code: 'UNSAFE_SNAPSHOT_SOURCE' });
    }
    const task = await readSafeJson(taskPath, 4_194_304, 'Current task');
    const baseTask = await readSafeJson(snapshot.task_path, 4_194_304, 'Snapshot task');
    if (hashText(JSON.stringify(task)) !== hashText(JSON.stringify(baseTask))) return false;
    if (Boolean(stateInfo) !== Boolean(snapshot.state_path)) return false;
    if (stateInfo) {
      const state = await readSafeJson(statePath, 2_097_152, 'Current state');
      const baseState = await readSafeJson(snapshot.state_path, 2_097_152, 'Snapshot state');
      if (hashText(JSON.stringify(state)) !== hashText(JSON.stringify(baseState))) return false;
    }
    const workspace = await captureWorkspace({ sessionPath, hashOnly: true });
    const expected = snapshot.manifest.workspace_files;
    return workspace.files.length === expected.length && workspace.files.every((file, index) =>
      file.relative_path === expected[index].path && file.sha256 === expected[index].sha256
      && file.byte_length === expected[index].byte_length);
  }

  async function restoreTurnSnapshotCore({ sessionPath, queryEntryIndex, stage = 'base', candidateId = '', checkpointName = '',
    sessionExecutionLockHeld = false }) {
    if (typeof sessionExecutionLockHeld !== 'boolean') throw new TypeError('Session execution lock state must be boolean.');
    if (!['base', 'completed', 'checkpoint'].includes(stage)) throw new TypeError('Snapshot restore stage is invalid.');
    if (stage === 'completed' && !candidateId) throw new TypeError('Completed snapshot restore requires a response candidate ID.');
    const sessionMetadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
    const sessionMetadata = await readSafeJson(sessionMetadataPath, 262_144, 'Session metadata');
    const sessionId = sessionMetadata?.id;
    const workspacePath = paths.resolveWorkspacePath(sessionPath);
    const taskPath = paths.resolveSessionFilePath(sessionPath, sessionMetadata?.task_file ?? 'invalid.task.json');
    const statePath = paths.resolveSessionFilePath(sessionPath, 'state.json');
    const conversationPath = paths.resolveSessionFilePath(sessionPath, 'conversation.json');
    for (const name of ['request-transaction.json', 'run-changes.json', '.ataraxia-run.lock']) {
      if (name === '.ataraxia-run.lock' && sessionExecutionLockHeld) continue;
      if (await fileSystem.inspectPath(paths.resolveSessionFilePath(sessionPath, name))) {
        throw Object.assign(new Error(`Cannot restore while session activity is present: ${name}`), { code: 'SESSION_ACTIVITY_ACTIVE' });
      }
    }
    const currentConversation = validateConversation(await readSafeJson(conversationPath, 16_777_216, 'Current conversation'));
    const referencedCandidate = stage === 'completed'
      ? currentConversation.entries[queryEntryIndex]?.response_candidates?.find(item => item.id === candidateId) : null;
    if (stage === 'completed' && (!referencedCandidate || typeof referencedCandidate.manifest !== 'string'
        || !Number.isSafeInteger(referencedCandidate.snapshot_revision) || referencedCandidate.snapshot_revision < 1)) {
      throw Object.assign(new Error('Response candidate does not reference a verified snapshot.'), { code: 'SNAPSHOT_CANDIDATE_MISMATCH' });
    }
    const snapshot = await getTurnSnapshot({ sessionPath, queryEntryIndex, stage, candidateId, checkpointName,
      manifestName: referencedCandidate?.manifest ?? '' });
    if (!snapshot) throw Object.assign(new Error('The selected session snapshot is unavailable.'), { code: 'SNAPSHOT_NOT_FOUND' });

    async function assertTreeHasNoLinks(directoryPath) {
      const info = await fileSystem.inspectPath(directoryPath);
      if (!info?.isDirectory || info.isSymbolicLink) throw Object.assign(new Error('Snapshot restore refuses linked workspace paths.'), { code: 'UNSAFE_WORKSPACE' });
      for (const entry of await fileSystem.listEntries(directoryPath)) {
        if (entry.isSymbolicLink) throw Object.assign(new Error('Snapshot restore refuses workspace symbolic links.'), { code: 'UNSAFE_WORKSPACE' });
        const childPath = paths.resolveWorkspaceFilePath(directoryPath, entry.name);
        if (!paths.isWithinDirectory(directoryPath, childPath)) throw Object.assign(new Error('Workspace entry escaped its directory.'), { code: 'UNSAFE_WORKSPACE_PATH' });
        const childInfo = await fileSystem.inspectPath(childPath);
        if (childInfo?.isDirectory) await assertTreeHasNoLinks(childPath);
        else if (!childInfo?.isFile || childInfo.isSymbolicLink) throw Object.assign(new Error('Snapshot restore supports only regular workspace files.'), { code: 'UNSAFE_WORKSPACE' });
      }
    }
    await assertTreeHasNoLinks(workspacePath);
    const storedRestoredTask = await readSafeJson(snapshot.task_path, 4_194_304, 'Snapshot task');
    const legacyWorkspace = paths.normalizeLegacySessionWorkspace(storedRestoredTask?.working_directory, sessionId);
    const restoredTask = legacyWorkspace
      ? { ...storedRestoredTask, working_directory: legacyWorkspace }
      : storedRestoredTask;
    if (!restoredTask || restoredTask.name !== sessionId
        || (restoredTask.working_directory !== 'workspace' && !paths.pathsEqual(restoredTask.working_directory, workspacePath))
        || !Array.isArray(restoredTask.roles) || !restoredTask.workflow || !Array.isArray(restoredTask.workflow.stages)) {
      throw Object.assign(new Error('Snapshot task targets a different Session workspace.'), { code: 'SNAPSHOT_TASK_INVALID' });
    }
    const restoredState = snapshot.state_path ? await readSafeJson(snapshot.state_path, 2_097_152, 'Snapshot state') : null;
    const oldTask = await readSafeJson(taskPath, 4_194_304, 'Current task');
    const oldStateInfo = await fileSystem.inspectPath(statePath);
    if (oldStateInfo && (!oldStateInfo.isFile || oldStateInfo.isSymbolicLink || oldStateInfo.size > 2_097_152)) {
      throw Object.assign(new Error('Current Session state is unsafe.'), { code: 'UNSAFE_SNAPSHOT_SOURCE' });
    }
    const oldState = oldStateInfo ? await readSafeJson(statePath, 2_097_152, 'Current state') : null;
    let restoredConversation = currentConversation;
    if (stage === 'checkpoint') restoredConversation = snapshot.conversation;
    if (stage === 'completed') {
      const query = currentConversation.entries[queryEntryIndex];
      const candidate = Array.isArray(query?.response_candidates)
        ? query.response_candidates.find((item) => item.id === candidateId) : null;
      // 回答本文は編集可能。復帰点は候補 ID、manifest 名、版で照合する。
      if (!candidate || candidate.manifest !== snapshot.manifest_name
          || candidate.snapshot_revision !== snapshot.manifest.snapshot_revision
          || typeof candidate.response_text !== 'string' || !candidate.response_text.trim()) {
        throw Object.assign(new Error('Response candidate does not match the selected snapshot.'), { code: 'SNAPSHOT_CANDIDATE_MISMATCH' });
      }
      restoredConversation = structuredClone(currentConversation);
      restoredConversation.entries[queryEntryIndex].active_candidate_id = candidateId;
      const answer = findConversationAnswerForRequest(restoredConversation.entries, queryEntryIndex);
      if (!answer) throw Object.assign(new Error('Response candidate has no matching answer.'), { code: 'SNAPSHOT_CANDIDATE_MISMATCH' });
      answer.body = candidate.response_text;
    }

    const oldMetadata = structuredClone(sessionMetadata);
    const restoredMetadata = structuredClone(sessionMetadata);
    const manifest = snapshot.manifest;
    if (manifest.session_rag_settings != null) restoredMetadata.rag_settings = structuredClone(manifest.session_rag_settings);
    else delete restoredMetadata.rag_settings;
    Object.assign(restoredMetadata, {
      common_prompt: manifest.session_common_prompt,
      project_common_prompt_snapshot: manifest.project_common_prompt,
      prompt_components: manifest.session_prompt_components,
      project_prompt_components_snapshot: manifest.project_prompt_components,
      knowledge_evidence_query_sha256: manifest.knowledge_evidence_query_sha256,
      knowledge_evidence_snapshot: manifest.knowledge_evidence_snapshot,
    });
    if (manifest.roleplay_selection) restoredMetadata.roleplay_selection = structuredClone(manifest.roleplay_selection);
    else delete restoredMetadata.roleplay_selection;
    if (manifest.active_agent_profile_id) {
      restoredMetadata.active_agent_profile_id = manifest.active_agent_profile_id;
      restoredMetadata.agent_profile_snapshot = manifest.agent_profile_snapshot;
    } else if (manifest.project_agent_profile_id) {
      restoredMetadata.active_agent_profile_id = manifest.project_agent_profile_id;
      restoredMetadata.agent_profile_snapshot = manifest.project_agent_profile_snapshot;
    } else {
      delete restoredMetadata.active_agent_profile_id;
      delete restoredMetadata.agent_profile_snapshot;
    }
    if (manifest.active_parameter_preset_id) {
      restoredMetadata.active_parameter_preset_id = manifest.active_parameter_preset_id;
      restoredMetadata.parameter_preset_snapshot = manifest.parameter_preset_snapshot;
    } else {
      delete restoredMetadata.active_parameter_preset_id;
      delete restoredMetadata.parameter_preset_snapshot;
    }

    const restoreId = normalizedId(createId(), 'Snapshot restore ID');
    const ownerId = normalizedId(createId(), 'Snapshot restore owner ID');
    const stageArea = paths.resolveSessionFilePath(sessionPath, `.snapshot-restore-${restoreId}`);
    const stageWorkspace = paths.resolveSessionFilePath(stageArea, 'workspace');
    const stageOwner = paths.resolveSessionFilePath(stageArea, '.ataraxia-snapshot-owner');
    const backupWorkspace = paths.resolveSessionFilePath(sessionPath, `workspace-previous-${restoreId}`);
    const backupOwner = paths.resolveSessionFilePath(backupWorkspace, '.ataraxia-snapshot-owner');
    if (!paths.isWithinDirectory(sessionPath, stageArea) || !paths.isWithinDirectory(sessionPath, backupWorkspace)
        || !paths.isWithinDirectory(stageArea, stageWorkspace)
        || await fileSystem.inspectPath(stageArea) || await fileSystem.inspectPath(backupWorkspace)) {
      throw Object.assign(new Error('Snapshot restore staging path is unsafe or already exists.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    }

    let stageAreaCreated = false;
    let oldWorkspaceMoved = false;
    let restoredWorkspaceInstalled = false;
    let commitStarted = false;
    let committed = false;
    try {
      await fileSystem.createDirectory(stageArea);
      stageAreaCreated = true;
      await fileSystem.writeTextExclusive(stageOwner, ownerId);
      await fileSystem.createDirectory(stageWorkspace);
      for (const file of snapshot.workspace_files) {
        const destination = paths.resolveWorkspaceFilePath(stageWorkspace, file.relative_path);
        if (!paths.isWithinDirectory(stageWorkspace, destination)) throw Object.assign(new Error('Snapshot file escaped the staged workspace.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
        const copied = await fileSystem.copyFileAtomically(file.source_path, destination, { maxBytes: file.byte_length });
        if (copied?.sha256 !== file.sha256 || copied?.byteLength !== file.byte_length) {
          throw Object.assign(new Error('Staged workspace file failed verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
        }
      }
      await assertTreeHasNoLinks(stageWorkspace);
      commitStarted = true;
      await fileSystem.renameDirectory(workspacePath, backupWorkspace);
      oldWorkspaceMoved = true;
      await fileSystem.writeTextExclusive(backupOwner, ownerId);
      await fileSystem.renameDirectory(stageWorkspace, workspacePath);
      restoredWorkspaceInstalled = true;
      await fileSystem.writeJsonAtomically(taskPath, restoredTask);
      if (restoredState) await fileSystem.writeJsonAtomically(statePath, restoredState);
      else if (oldStateInfo) await fileSystem.deleteFile(statePath);
      await fileSystem.writeJsonAtomically(sessionMetadataPath, restoredMetadata);
      if (stage === 'completed' || stage === 'checkpoint') await fileSystem.writeJsonAtomically(conversationPath, restoredConversation);
      committed = true;
    } catch (restoreError) {
      const rollbackErrors = [];
      if (restoredWorkspaceInstalled) {
        try { await fileSystem.renameDirectory(workspacePath, stageWorkspace); }
        catch (error) { rollbackErrors.push(`workspace: ${error.message}`); }
      }
      if (oldWorkspaceMoved) {
        try {
          if (await fileSystem.inspectPath(backupOwner)) await fileSystem.deleteFile(backupOwner);
          await fileSystem.renameDirectory(backupWorkspace, workspacePath);
        } catch (error) { rollbackErrors.push(`workspace backup: ${error.message}`); }
      }
      if (commitStarted) {
        for (const item of [
          { target: taskPath, value: oldTask },
          { target: statePath, value: oldState, existed: Boolean(oldStateInfo) },
          { target: sessionMetadataPath, value: oldMetadata },
          { target: conversationPath, value: currentConversation, shouldWrite: stage === 'completed' || stage === 'checkpoint' },
        ]) {
          if (item.target === conversationPath && !item.shouldWrite) continue;
          try {
            if (item.target === statePath && !item.existed) {
              if (await fileSystem.inspectPath(statePath)) await fileSystem.deleteFile(statePath);
            } else await fileSystem.writeJsonAtomically(item.target, item.value);
          } catch (error) { rollbackErrors.push(`${item.target}: ${error.message}`); }
        }
      }
      if (rollbackErrors.length > 0) {
        throw new AggregateError([restoreError, ...rollbackErrors.map((message) => new Error(message))],
          `Snapshot restore failed and rollback was incomplete: ${rollbackErrors.join('; ')}`);
      }
      throw restoreError;
    } finally {
      if (!committed && stageAreaCreated) {
        try { await fileSystem.removeOwnedDirectory(sessionPath, stageArea, '.ataraxia-snapshot-owner', ownerId); }
        catch { /* Retain staging data when ownership or link safety cannot be verified. */ }
      }
    }

    let backupCleanupPending = false;
    let stageCleanupPending = false;
    try { await fileSystem.removeOwnedDirectory(sessionPath, backupWorkspace, '.ataraxia-snapshot-owner', ownerId); }
    catch { backupCleanupPending = true; }
    try { await fileSystem.removeOwnedDirectory(sessionPath, stageArea, '.ataraxia-snapshot-owner', ownerId); }
    catch { stageCleanupPending = true; }
    return { snapshot_stage: stage, query_entry_index: queryEntryIndex,
      candidate_id: manifest.response_candidate_id, backup_cleanup_pending: backupCleanupPending,
      stage_cleanup_pending: stageCleanupPending };
  }

  function restoreTurnSnapshot(input) {
    if (!input || typeof input.sessionPath !== 'string' || !input.sessionPath) return Promise.reject(new TypeError('Session path is required.'));
    return serializeSessionMutation(input.sessionPath, () => restoreTurnSnapshotCore(input));
  }

  function saveTurnSnapshot(input) {
    if (!input || typeof input.sessionPath !== 'string' || !input.sessionPath) return Promise.reject(new TypeError('Session path is required.'));
    return serializeSessionMutation(input.sessionPath, async () => {
      if (input.stage === 'checkpoint') {
        const checkpoints = await listCheckpointsCore({ sessionPath: input.sessionPath });
        const key = String(input.checkpointName ?? '').toLocaleLowerCase('en-US');
        if (checkpoints.some((checkpoint) => checkpoint.checkpoint_name.toLocaleLowerCase('en-US') === key)) {
          throw Object.assign(new Error('A checkpoint with this name already exists.'), { code: 'SNAPSHOT_CHECKPOINT_EXISTS' });
        }
      }
      return saveTurnSnapshotCore(input);
    });
  }

  async function deleteCheckpointCore({ sessionPath, checkpointName } = {}) {
    if (typeof checkpointName !== 'string' || !checkpointName.trim() || checkpointName !== checkpointName.trim()) {
      throw new TypeError('A checkpoint name is required.');
    }
    const checkpoints = await listCheckpointsCore({ sessionPath });
    const matches = checkpoints.filter((checkpoint) => checkpoint.checkpoint_name.toLocaleLowerCase('en-US')
      === checkpointName.toLocaleLowerCase('en-US'));
    if (matches.length !== 1) throw Object.assign(new Error('The selected checkpoint was not found.'), { code: 'SNAPSHOT_CHECKPOINT_NOT_FOUND' });
    await getStorageUsageCore({ sessionPath });
    const context = await getSessionSnapshotContext(sessionPath);
    const selected = matches[0];
    const manifestPath = paths.resolveSessionFilePath(context.snapshotRoot, selected.manifest_name);
    if (!paths.isWithinDirectory(context.snapshotRoot, manifestPath)) throw Object.assign(new Error('Checkpoint manifest path escaped storage.'), { code: 'UNSAFE_SNAPSHOT_PATH' });
    await fileSystem.deleteFile(manifestPath);
    const afterDelete = await getStorageUsageCore({ sessionPath });
    const cleanup = afterDelete.orphan_blob_count > 0
      ? await cleanupOrphanBlobsCore({ sessionPath, expectedOrphanBlobCount: afterDelete.orphan_blob_count,
        expectedOrphanBlobBytes: afterDelete.orphan_blob_bytes })
      : { removed_blob_count: 0, removed_bytes: 0, storage: afterDelete };
    return { checkpoint_name: selected.checkpoint_name, manifest_name: selected.manifest_name,
      removed_blob_count: cleanup.removed_blob_count, removed_bytes: cleanup.removed_bytes, storage: cleanup.storage };
  }

  function deleteCheckpoint(input) {
    if (!input || typeof input.sessionPath !== 'string' || !input.sessionPath) return Promise.reject(new TypeError('Session path is required.'));
    return serializeSessionMutation(input.sessionPath, () => deleteCheckpointCore(input));
  }

  function cleanupOrphanBlobs(input) {
    if (!input || typeof input.sessionPath !== 'string' || !input.sessionPath) return Promise.reject(new TypeError('Session path is required.'));
    const { expectedOrphanBlobCount, expectedOrphanBlobBytes } = input;
    if (!Number.isSafeInteger(expectedOrphanBlobCount) || expectedOrphanBlobCount < 0
        || !Number.isSafeInteger(expectedOrphanBlobBytes) || expectedOrphanBlobBytes < 0) {
      return Promise.reject(new TypeError('Snapshot cleanup requires the confirmed orphan count and byte total.'));
    }
    return serializeSessionMutation(input.sessionPath, () => cleanupOrphanBlobsCore(input));
  }

  function listCheckpoints(input = {}) {
    if (!input || typeof input.sessionPath !== 'string' || !input.sessionPath) return Promise.reject(new TypeError('Session path is required.'));
    return serializeSessionMutation(input.sessionPath, () => listCheckpointsCore(input));
  }

  function getStorageUsage(input = {}) {
    if (!input || typeof input.sessionPath !== 'string' || !input.sessionPath) return Promise.reject(new TypeError('Session path is required.'));
    return serializeSessionMutation(input.sessionPath, () => getStorageUsageCore(input));
  }

  return Object.freeze({ captureWorkspace, saveTurnSnapshot, getTurnSnapshot, isAtBaseSnapshot, restoreTurnSnapshot,
    listCheckpoints, getStorageUsage, deleteCheckpoint, cleanupOrphanBlobs });
}
