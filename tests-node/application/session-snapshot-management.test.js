import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionSnapshotManagementApplication } from '../../src/application/session-snapshot-management.js';

function setup({ busy = false, diagnostics = [], failures = [], onRestored = () => {} } = {}) {
  const calls = [];
  const checkpoints = [{ checkpoint_name: 'Before release', query_entry_index: 4 }];
  const snapshotStore = {
    async listCheckpoints(input) { calls.push(['list', input]); return structuredClone(checkpoints); },
    async saveTurnSnapshot(input) { calls.push(['save', input]); return { manifest_name: 'snapshot.json' }; },
    async restoreTurnSnapshot(input) { calls.push(['restore', input]); return { snapshot_stage: 'checkpoint' }; },
    async deleteCheckpoint(input) { calls.push(['delete', input]); return { removed_blob_count: 1, removed_bytes: 8 }; },
    async getStorageUsage(input) { calls.push(['usage', input]); return { orphan_blob_count: 2, orphan_blob_bytes: 9 }; },
    async cleanupOrphanBlobs(input) { calls.push(['cleanup', input]); return { removed_blob_count: 2, removed_bytes: 9 }; },
  };
  const application = createSessionSnapshotManagementApplication({
    resolveSessionPath: (projectName, sessionId) => `/${projectName}/sessions/${sessionId}`,
    snapshotStore,
    onRestored,
    isSessionBusy: () => busy,
    acquireSessionExecutionLock: async () => async () => {},
    createOperationId: () => `snapshot-operation-${diagnostics.length + failures.length + 1}`,
    onDiagnostic: (event) => diagnostics.push(event),
    onDiagnosticError: (event) => failures.push(event),
  });
  return { application, calls, diagnostics, failures };
}

test('復帰成功時だけ対象セッションの索引更新を通知する', async () => {
  const notifications = [];
  const { application } = setup({ onRestored: (identity) => notifications.push(identity) });
  await assert.rejects(application.restore({ projectName: 'Project', sessionId: 'session-a', checkpointName: 'Missing' }));
  assert.deepEqual(notifications, []);
  await application.restore({ projectName: 'Project', sessionId: 'session-a', checkpointName: 'Before release' });
  assert.deepEqual(notifications, [{ projectName: 'Project', sessionId: 'session-a' }]);
});

test('creates a named checkpoint only for an idle valid session and returns its inventory', async () => {
  const { application, calls } = setup();
  const result = await application.create({ projectName: 'Project', sessionId: 'session-a', checkpointName: 'Before deploy' });
  assert.equal(result.checkpoint.manifest_name, 'snapshot.json');
  assert.deepEqual(calls.map(([name]) => name), ['save', 'list']);
  assert.equal(calls[0][1].stage, 'checkpoint');
  assert.equal(calls[0][1].checkpointName, 'Before deploy');
});

test('restores a listed checkpoint by its exact saved name and query index', async () => {
  const { application, calls } = setup();
  const result = await application.restore({ projectName: 'Project', sessionId: 'session-a', checkpointName: 'Before release' });
  assert.deepEqual(result, { snapshot_stage: 'checkpoint' });
  assert.deepEqual(calls.at(-1), ['restore', { sessionPath: '/Project/sessions/session-a',
    queryEntryIndex: 4, stage: 'checkpoint', checkpointName: 'Before release', sessionExecutionLockHeld: true }]);
});

test('does not restore a missing checkpoint or perform any mutation', async () => {
  const { application, calls } = setup();
  await assert.rejects(application.restore({ projectName: 'Project', sessionId: 'session-a', checkpointName: 'Missing' }),
    { code: 'SNAPSHOT_CHECKPOINT_NOT_FOUND' });
  assert.deepEqual(calls.map(([name]) => name), ['list']);
});

test('refuses checkpoint mutations while the session workflow is active', async () => {
  const { application, calls } = setup({ busy: true });
  await assert.rejects(application.create({ projectName: 'Project', sessionId: 'session-a', checkpointName: 'Now' }),
    { code: 'SESSION_BUSY' });
  await assert.rejects(application.cleanupOrphans({ projectName: 'Project', sessionId: 'session-a',
    expectedOrphanBlobCount: 2, expectedOrphanBlobBytes: 9 }), { code: 'SESSION_BUSY' });
  assert.deepEqual(calls, []);
});

test('binds orphan cleanup to the count and byte total displayed for confirmation', async () => {
  const { application, calls } = setup();
  await application.cleanupOrphans({ projectName: 'Project', sessionId: 'session-a',
    expectedOrphanBlobCount: 2, expectedOrphanBlobBytes: 9 });
  assert.deepEqual(calls.at(-1), ['cleanup', { sessionPath: '/Project/sessions/session-a',
    expectedOrphanBlobCount: 2, expectedOrphanBlobBytes: 9 }]);
  await assert.rejects(application.cleanupOrphans({ projectName: 'Project', sessionId: 'session-a',
    expectedOrphanBlobCount: 2, expectedOrphanBlobBytes: -1 }), /confirmed orphan count/u);
});

test('correlates snapshot operation outcomes without including project or session identifiers', async () => {
  const { application, diagnostics } = setup();
  await application.list({ projectName: 'PrivateProject', sessionId: 'session-private' });
  assert.deepEqual(diagnostics.map(({ operation, operationId, state }) => [operation, operationId, state]), [
    ['list', 'snapshot-operation-1', 'started'], ['list', 'snapshot-operation-1', 'succeeded'],
  ]);
  assert.equal(JSON.stringify(diagnostics).includes('PrivateProject'), false);
  assert.equal(JSON.stringify(diagnostics).includes('session-private'), false);
});

test('別プロセスの実行ロックを取得できない場合はチェックポイントを変更しない', async () => {
  let writes = 0;
  const application = createSessionSnapshotManagementApplication({
    resolveSessionPath: () => '/synthetic/session',
    acquireSessionExecutionLock: async () => { throw Object.assign(new Error('locked'), { code: 'WORKFLOW_ALREADY_RUNNING' }); },
    snapshotStore: { async listCheckpoints() { return []; }, async saveTurnSnapshot() { writes++; },
      async restoreTurnSnapshot() { writes++; }, async deleteCheckpoint() { writes++; },
      async getStorageUsage() { return {}; }, async cleanupOrphanBlobs() { writes++; } },
  });
  for (const method of ['create', 'restore', 'remove', 'cleanupOrphans']) {
    await assert.rejects(application[method]({ projectName: 'Project', sessionId: 'session-a',
      checkpointName: 'Before', expectedOrphanBlobCount: 0, expectedOrphanBlobBytes: 0 }), { code: 'SESSION_BUSY' });
  }
  assert.equal(writes, 0);
});

test('チェックポイント復元中は実行ロックを保持し失敗後に解放する', async () => {
  let held = false;
  let released = 0;
  const failure = new Error('restore failed');
  const application = createSessionSnapshotManagementApplication({
    resolveSessionPath: () => '/synthetic/session',
    acquireSessionExecutionLock: async () => { held = true; return async () => { held = false; released++; }; },
    snapshotStore: { async listCheckpoints() { assert.equal(held, true); return [{ checkpoint_name: 'Before', query_entry_index: 1 }]; },
      async saveTurnSnapshot() {}, async restoreTurnSnapshot(input) {
        assert.equal(held, true); assert.equal(input.sessionExecutionLockHeld, true); throw failure;
      }, async deleteCheckpoint() {}, async getStorageUsage() {}, async cleanupOrphanBlobs() {} },
  });
  await assert.rejects(application.restore({ projectName: 'Project', sessionId: 'session-a', checkpointName: 'Before' }),
    (error) => error === failure);
  assert.equal(held, false);
  assert.equal(released, 1);
});

test('同一セッションの一覧と容量取得はロックを順番に取得し失敗後も続行する', async () => {
  let held = false;
  let releases = 0;
  let lists = 0;
  let unblock;
  const gate = new Promise((resolve) => { unblock = resolve; });
  const application = createSessionSnapshotManagementApplication({
    resolveSessionPath: () => '/synthetic/session',
    acquireSessionExecutionLock: async () => {
      assert.equal(held, false); held = true;
      return async () => { held = false; releases++; };
    },
    snapshotStore: { async listCheckpoints() { if (++lists === 1) { await gate; throw new Error('read failed'); } return []; },
      async getStorageUsage() { assert.equal(held, true); return {}; },
      async saveTurnSnapshot() {}, async restoreTurnSnapshot() {}, async deleteCheckpoint() {}, async cleanupOrphanBlobs() {} },
  });
  const input = { projectName: 'Project', sessionId: 'session-a' };
  const first = assert.rejects(application.list(input), /read failed/u);
  const second = application.getStorage(input);
  unblock();
  await first;
  assert.deepEqual(await second, { checkpoint_count: 0 });
  assert.equal(held, false);
  assert.equal(releases, 2);
});

test('reports a stable error code with operation correlation and preserves the original rejection', async () => {
  const diagnostics = [];
  const failures = [];
  const error = Object.assign(new Error('private file path'), { code: 'EPERM' });
  const rejectingApp = createSessionSnapshotManagementApplication({
    resolveSessionPath: () => '/private/path',
    acquireSessionExecutionLock: async () => async () => {},
    snapshotStore: { async listCheckpoints() { throw error; }, async saveTurnSnapshot() {}, async restoreTurnSnapshot() {},
      async deleteCheckpoint() {}, async getStorageUsage() {}, async cleanupOrphanBlobs() {} },
    createOperationId: () => 'op-eperm', onDiagnostic: (event) => diagnostics.push(event),
    onDiagnosticError: (event) => failures.push(event),
  });
  await assert.rejects(rejectingApp.list({ projectName: 'PrivateProject', sessionId: 'session-private' }), (actual) => actual === error);
  assert.equal(diagnostics.at(-1).state, 'failed');
  assert.equal(diagnostics.at(-1).errorCode, 'EPERM');
  assert.deepEqual(failures.map(({ operation, operationId, error: actual }) => [operation, operationId, actual]), [['list', 'op-eperm', error]]);
  assert.equal(JSON.stringify(diagnostics).includes('private/path'), false);
  assert.equal(JSON.stringify(diagnostics).includes('private file path'), false);
});
