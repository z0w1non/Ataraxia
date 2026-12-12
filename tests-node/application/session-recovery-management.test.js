import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionRecoveryManagementApplication } from '../../src/application/session-recovery-management.js';

function createApplication(overrides = {}) {
  const calls = [];
  const ports = {
    async getExecutionData() { return { task: { working_directory: 'workspace' } }; },
    async resolveWorkspace(input) { calls.push(['workspace', input]); return '/project/session/workspace'; },
    async recoverWorkspaceChanges(path) { calls.push(['journal', path]); return { recovered: true, files_restored: ['draft.txt'] }; },
    activeSessionRegistry: new Set(), ...overrides,
  };
  return { application: createSessionRecoveryManagementApplication(ports), calls, ports };
}

test('rolls back pending workspace changes through the recovery adapter', async () => {
  const { application, calls } = createApplication();
  assert.deepEqual(await application.rollback({ projectName: 'Research', sessionId: 'session-a' }), {
    status: 'rolled-back', files_restored: ['draft.txt'], state_restored: false, journal_recovered: true,
  });
  assert.deepEqual(calls.filter(([kind]) => kind === 'journal'), [['journal', '/project/session/workspace']]);
});

test('returns a no-op when no workspace journal exists', async () => {
  const { application } = createApplication({ async recoverWorkspaceChanges() { return { recovered: false, files_restored: [] }; } });
  assert.deepEqual(await application.rollback({ projectName: 'Research', sessionId: 'session-a' }), {
    status: 'rolled-back', files_restored: [], state_restored: false, journal_recovered: false,
  });
});

test('restores the base snapshot of an interrupted request and marks it interrupted', async () => {
  const calls = [];
  const { application } = createApplication({
    conversationApplication: { async getConversation() { return { entries: [
      { kind: 'user_query', entry_id: 'request-1', turn_status: 'completed' },
      { kind: 'user_query', entry_id: 'request-2', turn_status: 'running' },
    ] }; }, async updateRequestStatus(...args) { calls.push(['status', ...args]); } },
    async hasBaseSnapshot(input) { calls.push(['has-snapshot', input]); return true; },
    async restoreBaseSnapshot(input) { calls.push(['restore-snapshot', input]); },
  });
  assert.deepEqual(await application.rollback({ projectName: 'Research', sessionId: 'session-a' }), {
    status: 'rolled-back', files_restored: ['draft.txt'], state_restored: true,
    journal_recovered: true, interrupted_request_restored: true,
  });
  assert.deepEqual(calls, [
    ['has-snapshot', { projectName: 'Research', sessionId: 'session-a', queryEntryIndex: 1 }],
    ['restore-snapshot', { projectName: 'Research', sessionId: 'session-a', queryEntryIndex: 1 }],
    ['status', 'Research', 'session-a', 'request-2', 'interrupted', { expectedStatus: 'running' }],
  ]);
});

test('rejects rollback while a workflow owns the Session before reading or mutating it', async () => {
  const activeSessionRegistry = new Set(['research\0session-a']);
  const { application, calls } = createApplication({ activeSessionRegistry });
  await assert.rejects(application.rollback({ projectName: 'Research', sessionId: 'session-a' }), { code: 'SESSION_BUSY' });
  assert.deepEqual(calls, []);
});

test('rejects rollback while a different process holds the Session lock before reading or recovering it', async () => {
  const { application, calls } = createApplication({
    async acquireSessionExecutionLock() {
      throw Object.assign(new Error('A workflow is active elsewhere.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    },
  });
  await assert.rejects(application.rollback({ projectName: 'Research', sessionId: 'session-a' }), { code: 'SESSION_BUSY' });
  assert.deepEqual(calls, []);
});

test('releases the Session lock after recovery errors', async () => {
  const calls = [];
  const { application } = createApplication({
    async acquireSessionExecutionLock() {
      calls.push('acquire');
      return async () => calls.push('release');
    },
    async recoverWorkspaceChanges() { throw Object.assign(new Error('failure'), { code: 'RECOVERY_FAILED' }); },
  });
  await assert.rejects(application.rollback({ projectName: 'Research', sessionId: 'session-a' }), { code: 'RECOVERY_FAILED' });
  assert.deepEqual(calls, ['acquire', 'release']);
});

test('holds the cross-process Session lock across journal and snapshot recovery', async () => {
  const calls = [];
  const { application } = createApplication({
    async acquireSessionExecutionLock(identity) {
      calls.push(['acquire', identity]);
      return async () => calls.push(['release', identity]);
    },
    async getExecutionData() { calls.push(['read']); return { task: { working_directory: 'workspace' } }; },
    async resolveWorkspace() { calls.push(['workspace']); return '/project/session/workspace'; },
    async recoverWorkspaceChanges() { calls.push(['journal']); return { recovered: true, files_restored: [] }; },
  });
  await application.rollback({ projectName: 'Research', sessionId: 'session-a' });
  assert.deepEqual(calls.map(([step]) => step), ['acquire', 'read', 'workspace', 'journal', 'release']);
});
