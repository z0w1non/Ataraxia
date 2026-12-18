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

export function createSessionSnapshotManagementApplication({ resolveSessionPath, snapshotStore, isSessionBusy = () => false,
  acquireSessionExecutionLock, createOperationId, onDiagnostic = () => {}, onDiagnosticError = () => {},
  onRestored = () => {} } = {}) {
  if (typeof resolveSessionPath !== 'function'
      || typeof snapshotStore?.listCheckpoints !== 'function'
      || typeof snapshotStore?.saveTurnSnapshot !== 'function'
      || typeof snapshotStore?.restoreTurnSnapshot !== 'function'
      || typeof snapshotStore?.deleteCheckpoint !== 'function'
      || typeof snapshotStore?.getStorageUsage !== 'function'
      || typeof snapshotStore?.cleanupOrphanBlobs !== 'function'
      || typeof acquireSessionExecutionLock !== 'function'
      || typeof isSessionBusy !== 'function' || typeof onDiagnostic !== 'function'
      || typeof onDiagnosticError !== 'function' || typeof onRestored !== 'function'
      || (createOperationId !== undefined && typeof createOperationId !== 'function')) {
    throw new TypeError('Session snapshot management requires resolver, snapshot store, and busy-state ports.');
  }

  let operationSequence = 0;
  const pendingOperations = new Map();
  function reportDiagnostic(event) { try { onDiagnostic(event); } catch { /* diagnostics must not change the operation result */ } }
  function reportDiagnosticError(event) { try { onDiagnosticError(event); } catch { /* diagnostics must not change the operation result */ } }
  function serializeSessionOperation(input, action) {
    validateInput(input);
    const key = `${input.projectName.toLowerCase()}\0${input.sessionId}`;
    const previous = pendingOperations.get(key) ?? Promise.resolve();
    const pending = previous.catch(() => {}).then(action);
    pendingOperations.set(key, pending);
    return pending.finally(() => { if (pendingOperations.get(key) === pending) pendingOperations.delete(key); });
  }
  async function runOperation(operation, input, action) {
    let operationId;
    try { operationId = createOperationId?.(); } catch { /* use a local correlation ID */ }
    if (typeof operationId !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/u.test(operationId)) {
      operationSequence += 1;
      operationId = `snapshot-${operationSequence}`;
    }
    reportDiagnostic({ operation, operationId, state: 'started' });
    try {
      const result = await serializeSessionOperation(input, async () => {
        const sessionPath = await resolveIdleSession(input);
        let release;
        try {
          try { release = await acquireSessionExecutionLock({ projectName: input.projectName, sessionId: input.sessionId }); }
          catch (error) {
            if (error?.code === 'WORKFLOW_ALREADY_RUNNING') {
              throw Object.assign(new Error('Session snapshot management is unavailable while a workflow is running.'), { code: 'SESSION_BUSY' });
            }
            throw error;
          }
          if (typeof release !== 'function') throw new TypeError('Session execution lock must return a release function.');
          if (await isSessionBusy({ projectName: input.projectName, sessionId: input.sessionId })) {
            throw Object.assign(new Error('Session snapshot management is unavailable while a workflow is running.'), { code: 'SESSION_BUSY' });
          }
          return await action(sessionPath);
        } finally {
          if (typeof release === 'function') await release();
        }
      });
      reportDiagnostic({ operation, operationId, state: 'succeeded' });
      return result;
    } catch (error) {
      const errorCode = typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(error.code) ? error.code : 'UNCLASSIFIED';
      reportDiagnostic({ operation, operationId, state: 'failed', errorCode });
      reportDiagnosticError({ operation, operationId, error });
      throw error;
    }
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
    return runOperation('list', input, async (sessionPath) => {
      return snapshotStore.listCheckpoints({ sessionPath });
    });
  }

  async function create(input) {
    return runOperation('create', input, async (sessionPath) => {
      const checkpointName = validateCheckpointName(input.checkpointName);
      const checkpoint = await snapshotStore.saveTurnSnapshot({ sessionPath, stage: 'checkpoint', checkpointName });
      return { checkpoint, checkpoints: await snapshotStore.listCheckpoints({ sessionPath }) };
    });
  }

  async function restore(input) {
    const result = await runOperation('restore', input, async (sessionPath) => {
      const checkpointName = validateCheckpointName(input.checkpointName);
      const checkpoints = await snapshotStore.listCheckpoints({ sessionPath });
      const match = checkpoints.filter((item) => item.checkpoint_name.toLocaleLowerCase('en-US')
        === checkpointName.toLocaleLowerCase('en-US'));
      if (match.length !== 1) throw Object.assign(new Error('The selected checkpoint was not found.'), { code: 'SNAPSHOT_CHECKPOINT_NOT_FOUND' });
      return snapshotStore.restoreTurnSnapshot({ sessionPath, stage: 'checkpoint', checkpointName: match[0].checkpoint_name,
        queryEntryIndex: match[0].query_entry_index, sessionExecutionLockHeld: true });
    });
    try { await onRestored({ projectName: input.projectName, sessionId: input.sessionId }); }
    catch (error) { reportDiagnosticError({ operation: 'reference-index-refresh', error }); }
    return result;
  }

  async function remove(input) {
    return runOperation('remove', input, async (sessionPath) => {
      const checkpointName = validateCheckpointName(input.checkpointName);
      return snapshotStore.deleteCheckpoint({ sessionPath, checkpointName });
    });
  }

  async function getStorage(input) {
    return runOperation('get-storage', input, async (sessionPath) => {
      const [checkpoints, storage] = await Promise.all([
        snapshotStore.listCheckpoints({ sessionPath }), snapshotStore.getStorageUsage({ sessionPath }),
      ]);
      return { checkpoint_count: checkpoints.length, ...storage };
    });
  }

  async function cleanupOrphans(input) {
    return runOperation('cleanup-orphans', input, async (sessionPath) => {
      if (!Number.isSafeInteger(input.expectedOrphanBlobCount) || input.expectedOrphanBlobCount < 0
          || !Number.isSafeInteger(input.expectedOrphanBlobBytes) || input.expectedOrphanBlobBytes < 0) {
        throw new TypeError('Snapshot cleanup requires the confirmed orphan count and byte total.');
      }
      return snapshotStore.cleanupOrphanBlobs({ sessionPath,
        expectedOrphanBlobCount: input.expectedOrphanBlobCount,
        expectedOrphanBlobBytes: input.expectedOrphanBlobBytes });
    });
  }

  return Object.freeze({ list, create, restore, remove, getStorage, cleanupOrphans });
}
