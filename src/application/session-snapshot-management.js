const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;
const checkpointNamePattern = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}$/u;

function validateInput({ projectName, sessionId } = {}) {
  if (typeof projectName !== 'string' || !projectName.trim() || projectName !== projectName.trim()
      || /[\\/:*?"<>|\x00-\x1f]/u.test(projectName)
      || typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
    throw Object.assign(new TypeError('Project and session identifiers are invalid.'), { code: 'SNAPSHOT_SESSION_INVALID' });
  }
}

function validateCheckpointName(value) {
  if (typeof value !== 'string' || !checkpointNamePattern.test(value) || /[. ]$/u.test(value)) {
    throw Object.assign(new TypeError('Checkpoint name must be 1 to 64 letters, digits, spaces, dots, underscores, or hyphens and cannot end with a space or dot.'), {
      code: 'SNAPSHOT_CHECKPOINT_NAME_INVALID',
    });
  }
  return value;
}

export function createSessionSnapshotManagementApplication({ resolveSessionPath, snapshotStore, isSessionBusy = () => false } = {}) {
  if (typeof resolveSessionPath !== 'function'
      || typeof snapshotStore?.listCheckpoints !== 'function'
      || typeof snapshotStore?.saveTurnSnapshot !== 'function'
      || typeof snapshotStore?.restoreTurnSnapshot !== 'function'
      || typeof snapshotStore?.deleteCheckpoint !== 'function'
      || typeof snapshotStore?.getStorageUsage !== 'function'
      || typeof snapshotStore?.cleanupOrphanBlobs !== 'function'
      || typeof isSessionBusy !== 'function') {
    throw new TypeError('Session snapshot management requires resolver, snapshot store, and busy-state ports.');
  }

  async function resolveIdleSession(input) {
    validateInput(input);
    if (await isSessionBusy({ projectName: input.projectName, sessionId: input.sessionId })) {
      throw Object.assign(new Error('Session snapshot management is unavailable while a workflow is running.'), { code: 'SESSION_BUSY' });
    }
    const sessionPath = await resolveSessionPath(input.projectName, input.sessionId);
    if (typeof sessionPath !== 'string' || !sessionPath) throw new TypeError('Session path could not be resolved.');
    return sessionPath;
  }

  async function list(input) {
    const sessionPath = await resolveIdleSession(input);
    return snapshotStore.listCheckpoints({ sessionPath });
  }

  async function create(input) {
    const sessionPath = await resolveIdleSession(input);
    const checkpointName = validateCheckpointName(input.checkpointName);
    const checkpoint = await snapshotStore.saveTurnSnapshot({ sessionPath, stage: 'checkpoint', checkpointName });
    return { checkpoint, checkpoints: await snapshotStore.listCheckpoints({ sessionPath }) };
  }

  async function restore(input) {
    const sessionPath = await resolveIdleSession(input);
    const checkpointName = validateCheckpointName(input.checkpointName);
    const checkpoints = await snapshotStore.listCheckpoints({ sessionPath });
    const match = checkpoints.filter((item) => item.checkpoint_name.toLocaleLowerCase('en-US')
      === checkpointName.toLocaleLowerCase('en-US'));
    if (match.length !== 1) throw Object.assign(new Error('The selected checkpoint was not found.'), { code: 'SNAPSHOT_CHECKPOINT_NOT_FOUND' });
    return snapshotStore.restoreTurnSnapshot({ sessionPath, stage: 'checkpoint', checkpointName: match[0].checkpoint_name,
      queryEntryIndex: match[0].query_entry_index });
  }

  async function remove(input) {
    const sessionPath = await resolveIdleSession(input);
    const checkpointName = validateCheckpointName(input.checkpointName);
    return snapshotStore.deleteCheckpoint({ sessionPath, checkpointName });
  }

  async function getStorage(input) {
    const sessionPath = await resolveIdleSession(input);
    const [checkpoints, storage] = await Promise.all([
      snapshotStore.listCheckpoints({ sessionPath }), snapshotStore.getStorageUsage({ sessionPath }),
    ]);
    return { checkpoint_count: checkpoints.length, ...storage };
  }

  async function cleanupOrphans(input) {
    const sessionPath = await resolveIdleSession(input);
    if (!Number.isSafeInteger(input.expectedOrphanBlobCount) || input.expectedOrphanBlobCount < 0
        || !Number.isSafeInteger(input.expectedOrphanBlobBytes) || input.expectedOrphanBlobBytes < 0) {
      throw new TypeError('Snapshot cleanup requires the confirmed orphan count and byte total.');
    }
    return snapshotStore.cleanupOrphanBlobs({ sessionPath,
      expectedOrphanBlobCount: input.expectedOrphanBlobCount,
      expectedOrphanBlobBytes: input.expectedOrphanBlobBytes });
  }

  return Object.freeze({ list, create, restore, remove, getStorage, cleanupOrphans });
}
