import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionApplication as createSessionApplicationCore } from '../../src/application/session-application.js';

const createSessionApplication = (store, options = {}) => createSessionApplicationCore(store, {
  createBranchId: () => '12345678-90ab-cdef-1234-567890abcdef', ...options,
});

test('session application exposes only session values without local paths', async () => {
  const store = {
    async listSessions(name) {
      assert.equal(name, 'Alpha');
      return [{
        id: 'session-a', title: 'Earlier', path: 'C:/private/session-a',
        created_at: 'created', updated_at: 'updated', pinned: true, archived: false, unread: true,
      }];
    },
    async createSession(name, title) {
      assert.equal(name, 'Alpha');
      assert.equal(title, 'New session');
      return {
        id: 'session-b', title, path: 'C:/private/session-b', workspace: 'C:/private/workspace',
        created_at: 'created', updated_at: 'updated', pinned: false, archived: false, unread: false,
      };
    },
    async createSessionBranch(name, sourceSessionId, entryIndex, branchId) {
      assert.equal(name, 'Alpha');
      assert.equal(sourceSessionId, 'session-a');
      assert.equal(entryIndex, 2);
      return { id: 'session-c', title: 'Branch: Earlier', parent_session_id: sourceSessionId,
        branch_id: branchId, fork_entry_index: entryIndex, path: 'C:/private/session-c' };
    },
    async setSessionStatus(name, sessionId, status) {
      assert.equal(name, 'Alpha');
      assert.equal(sessionId, 'session-a');
      return { id: sessionId, title: 'Earlier', status, priority: 'high' };
    },
    async setSessionPriority(name, sessionId, priority) {
      assert.equal(name, 'Alpha');
      assert.equal(sessionId, 'session-a');
      return { id: sessionId, title: 'Earlier', status: 'todo', priority };
    },
  };
  const application = createSessionApplication(store, { createBranchId: () => '12345678-90ab-cdef-1234-567890abcdef' });

  assert.deepEqual(await application.listSessions('Alpha'), [{
    id: 'session-a', title: 'Earlier', created_at: 'created', updated_at: 'updated',
    pinned: true, archived: false, unread: true,
    tags: [], status: '', priority: '',
  }]);
  assert.deepEqual(await application.createSession('Alpha'), {
    id: 'session-b', title: 'New session', created_at: 'created', updated_at: 'updated',
    pinned: false, archived: false, unread: false,
    tags: [], status: '', priority: '',
  });
  assert.deepEqual(await application.createSessionBranch('Alpha', 'session-a', 2), {
    id: 'session-c', title: 'Branch: Earlier', created_at: '', updated_at: '', pinned: false,
    archived: false, unread: false, tags: [], parent_session_id: 'session-a',
    status: '', priority: '',
    branch_id: 'branch-1234567890abcdef1234567890abcdef', fork_entry_index: 2,
  });
});

test('session application returns only the current project branch family without local paths', async () => {
  const application = createSessionApplication({
    async listSessions(projectName) {
      assert.equal(projectName, 'Alpha');
      return [
        { id: 'parent', title: 'Parent', path: 'C:/secret/parent' },
        { id: 'current', title: 'Current', parent_session_id: 'parent', path: 'C:/secret/current' },
        { id: 'sibling', title: 'Sibling', parent_session_id: 'parent', path: 'C:/secret/sibling' },
        { id: 'elsewhere', title: 'Elsewhere', path: 'C:/secret/elsewhere' },
      ];
    },
    async createSession() { return {}; },
    async createSessionBranch() { return {}; },
  });
  const result = await application.getBranchNavigation('Alpha', 'current');
  assert.equal(result.can_navigate, true);
  assert.deepEqual(result.sessions.map(({ id }) => id), ['parent', 'current', 'sibling']);
  assert.equal(JSON.stringify(result).includes('C:/secret'), false);
  assert.equal((await application.getBranchNavigation('Alpha', 'missing')).reason, 'session_not_found');
});

test('status and priority updates are normalized before reaching the store', async () => {
  let writes = 0;
  const store = {
    async listSessions() { return []; }, async createSession() { return {}; }, async createSessionBranch() { return {}; },
    async setSessionStatus(_project, _session, value) { writes += 1; return { id: 'session-a', status: value }; },
    async setSessionPriority(_project, _session, value) { writes += 1; return { id: 'session-a', priority: value }; },
  };
  const application = createSessionApplication(store);
  assert.equal((await application.setStatus('Alpha', 'session-a', 'done')).status, 'done');
  assert.equal((await application.setPriority('Alpha', 'session-a', 'urgent')).priority, 'urgent');
  await assert.rejects(application.setStatus('Alpha', 'session-a', 'complete'), { code: 'SESSION_STATUS_INVALID' });
  await assert.rejects(application.setPriority('Alpha', 'session-a', 'critical'), { code: 'SESSION_PRIORITY_INVALID' });
  assert.equal(writes, 2);
});

test('pin, archive, and unread updates validate booleans before calling the store', async () => {
  const calls = [];
  const store = {
    async listSessions() { return []; }, async createSession() { return {}; }, async createSessionBranch() { return {}; },
    async setSessionPinned(_project, _session, value) { calls.push(['pinned', value]); return { id: 'session-a', pinned: value }; },
    async setSessionArchived(_project, _session, value) { calls.push(['archived', value]); return { id: 'session-a', archived: value }; },
    async setSessionUnread(_project, _session, value) { calls.push(['unread', value]); return { id: 'session-a', unread: value }; },
  };
  const application = createSessionApplication(store);
  assert.equal((await application.setPinned('Alpha', 'session-a', true)).pinned, true);
  assert.equal((await application.setArchived('Alpha', 'session-a', true)).archived, true);
  assert.equal((await application.setUnread('Alpha', 'session-a', false)).unread, false);
  await assert.rejects(application.setPinned('Alpha', 'session-a', 'true'), { code: 'SESSION_PINNED_INVALID' });
  await assert.rejects(application.setArchived('Alpha', 'session-a', 1), { code: 'SESSION_ARCHIVED_INVALID' });
  await assert.rejects(application.setUnread('Alpha', 'session-a', null), { code: 'SESSION_UNREAD_INVALID' });
  assert.deepEqual(calls, [['pinned', true], ['archived', true], ['unread', false]]);
});

test('session application rejects an incomplete store at composition time', () => {
  assert.throws(() => createSessionApplication({}), /session store/i);
});

test('session rename returns a path-free view and deletion forwards the selected identifier', async () => {
  const calls = [];
  const application = createSessionApplication({
    async listSessions() { return []; }, async createSession() { return {}; }, async createSessionBranch() { return {}; },
    async renameSession(projectName, sessionId, title) {
      calls.push(['rename', projectName, sessionId, title]);
      return { id: sessionId, title, path: 'C:/private/session' };
    },
    async deleteSession(projectName, sessionId) { calls.push(['delete', projectName, sessionId]); return { id: sessionId }; },
  });
  assert.deepEqual(await application.renameSession('Alpha', 'session-a', 'Updated'), {
    id: 'session-a', title: 'Updated', created_at: '', updated_at: '', pinned: false, archived: false,
    unread: false, tags: [], status: '', priority: '',
  });
  assert.deepEqual(await application.deleteSession('Alpha', 'session-a'), { id: 'session-a' });
  assert.deepEqual(calls, [['rename', 'Alpha', 'session-a', 'Updated'], ['delete', 'Alpha', 'session-a']]);
});

test('imported conversation is seeded atomically with the new Session', async () => {
  let call;
  const store = {
    async listSessions() { return []; },
    async createSession(...args) { call = args; return { id: 'session-imported', title: args[1], ...args[2]?.metadata }; },
    async createSessionBranch() { return {}; },
  };
  const application = createSessionApplication(store);
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [] };
  const metadata = { tags: ['research'], pinned: true, archived: true };
  assert.deepEqual(await application.createImportedSession('Alpha', 'Imported title', conversation, metadata), {
    id: 'session-imported', title: 'Imported title', created_at: '', updated_at: '', pinned: true,
    archived: true, unread: false, tags: ['research'],
    status: '', priority: '',
  });
  assert.deepEqual(call, ['Alpha', 'Imported title', { conversation, metadata }]);
});
