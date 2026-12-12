import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionApplication as createSessionApplicationCore } from '../../src/application/session-application.js';

const createSessionApplication = (store) => createSessionApplicationCore(store, {
  createBranchId: () => '12345678-90ab-cdef-1234-567890abcdef',
});

test('Session applicationは検証済みtagsをStoreへ渡し、更新後一覧を返す', async () => {
  let saved;
  const store = { async listSessions() { return []; }, async createSession() {}, async createSessionBranch() {},
    async setSessionTags(project, session, tags) { saved = { project, session, tags }; return { id: session, title: 'Session', tags }; } };
  const app = createSessionApplication(store);
  assert.deepEqual(await app.setTags('Research', 'session-a', 'one, two\nONE'), {
    id: 'session-a', title: 'Session', created_at: '', updated_at: '', pinned: false, archived: false,
    unread: false, tags: ['one', 'two'], status: '', priority: '',
  });
  assert.deepEqual(saved, { project: 'Research', session: 'session-a', tags: ['one', 'two'] });
});

test('Session applicationは不正tagsをStoreの前に拒否する', async () => {
  let calls = 0;
  const app = createSessionApplication({ listSessions: async () => [], createSession: async () => {}, createSessionBranch: async () => {},
    async setSessionTags() { calls += 1; } });
  await assert.rejects(app.setTags('Research', 'session-a', Array.from({ length: 17 }, (_, i) => `tag${i}`)));
  assert.equal(calls, 0);
});
