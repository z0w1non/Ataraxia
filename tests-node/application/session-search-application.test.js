import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionSearchApplication } from '../../src/application/session-search-application.js';

function fixture() {
  const reads = [];
  const projects = ['Alpha'];
  const sessions = [{ id: 'session-one', title: 'Planning', tags: ['research'], pinned: true, archived: false }];
  const app = createSessionSearchApplication({
    projectApplication: { listProjects: async () => projects },
    sessionApplication: { listSessions: async () => sessions },
    conversationApplication: { getConversation: async (_project, id) => {
      reads.push(id);
      return { entries: [{ kind: 'user_query', body: 'Build the Unicode résumé',
        response_candidates: [{ response_text: 'Candidate comparison material' }],
        workflow_result: { state: { history: [{ status: 'complete', result: { role_text: 'phase evidence' } }] } } }] };
    } },
  });
  return { app, reads };
}

test('searches session titles before bodies and avoids body reads for title matches', async () => {
  const { app, reads } = fixture();
  const results = await app.search('plan');
  assert.equal(results.length, 1);
  assert.deepEqual(reads, []);
});

test('project name matches remain searchable and avoid reading session bodies', async () => {
  const { app, reads } = fixture();
  assert.equal((await app.search('alpha')).length, 1);
  assert.deepEqual(reads, []);
});

test('searches conversation and role result bodies after applying metadata filters', async () => {
  const { app, reads } = fixture();
  const results = await app.search('pinned:true résumé');
  assert.equal(results.length, 1);
  assert.deepEqual(reads, ['session-one']);
  assert.deepEqual(await app.search('pinned:false résumé'), []);
});

test('malformed query returns without reading conversation content', async () => {
  const { app, reads } = fixture();
  assert.deepEqual(await app.search('résumé OR'), []);
  assert.deepEqual(reads, []);
});

test('applies tag filters and searches response candidate text', async () => {
  const { app } = fixture();
  assert.equal((await app.search('tag:Research résumé')).length, 1);
  assert.deepEqual(await app.search('tag:none résumé'), []);
  assert.equal((await app.search('candidate*')).length, 1);
});

test('builds recent sessions from the latest user request and excludes archived or empty conversations', async () => {
  const reads = [];
  const sessions = [
    { id: 'session-a', title: 'A', pinned: false, unread: false, archived: false },
    { id: 'session-b', title: 'B', pinned: true, unread: true, archived: false },
    { id: 'session-c', title: 'C', pinned: true, unread: true, archived: true },
    { id: 'session-empty', title: 'Empty', pinned: false, unread: false, archived: false },
  ];
  const app = createSessionSearchApplication({
    projectApplication: { listProjects: async () => ['Alpha'] },
    sessionApplication: { listSessions: async () => sessions },
    conversationApplication: { async getConversation(_project, id) {
      reads.push(id);
      if (id === 'session-empty') return { entries: [{ kind: 'assistant_report', timestamp: '2026-12-07T00:00:00.000Z' }] };
      if (id === 'session-a') return { entries: [
        { kind: 'user_query', timestamp: '2026-12-05T00:00:00.000Z' },
        { kind: 'assistant_report', timestamp: '2026-12-06T00:00:00.000Z' },
        { kind: 'user_query', timestamp: '2026-12-06T00:00:00.000Z' },
      ] };
      return { entries: [{ kind: 'user_query', timestamp: '2026-12-04T00:00:00.000Z' }] };
    } },
  });
  const recent = await app.listRecentSessions(5);
  assert.deepEqual(recent.map(({ session }) => session.id), ['session-b', 'session-a']);
  assert.deepEqual(recent.map(({ projectName }) => projectName), ['Alpha', 'Alpha']);
  assert.deepEqual(recent.map(({ lastRequestAt }) => lastRequestAt), ['2026-12-04T00:00:00.000Z', '2026-12-06T00:00:00.000Z']);
  assert.deepEqual(reads, ['session-a', 'session-b', 'session-empty']);
});

test('最近のセッション表示数は呼出し時の設定を参照し、0件と変更後の値を反映する', async () => {
  let limit = 1;
  const app = createSessionSearchApplication({
    getRecentLimit: () => limit,
    projectApplication: { listProjects: async () => ['Alpha'] },
    sessionApplication: { listSessions: async () => [{ id: 'a' }, { id: 'b' }] },
    conversationApplication: { getConversation: async () => ({
      entries: [{ kind: 'user_query', timestamp: '2026-12-05T00:00:00.000Z' }],
    }) },
  });
  assert.equal((await app.listRecentSessions()).length, 1);
  limit = 0;
  assert.deepEqual(await app.listRecentSessions(), []);
  limit = 2;
  assert.equal((await app.listRecentSessions()).length, 2);
  limit = -1;
  await assert.rejects(app.listRecentSessions(), RangeError);
});

test('表示数が0でも固定済みと未読のセッションを保持する', async () => {
  const app = createSessionSearchApplication({
    getRecentLimit: () => 0,
    projectApplication: { listProjects: async () => ['Alpha'] },
    sessionApplication: { listSessions: async () => [
      { id: 'pinned', pinned: true }, { id: 'unread', unread: true }, { id: 'read' },
      { id: 'archived', pinned: true, archived: true },
    ] },
    conversationApplication: { getConversation: async () => ({
      entries: [{ kind: 'user_query', timestamp: '2026-12-05T00:00:00.000Z' }],
    }) },
  });
  assert.deepEqual((await app.listRecentSessions()).map(({ session }) => session.id), ['pinned', 'unread']);
});

test('表示数未指定時は直近の通常セッションを10件まで返す', async () => {
  const app = createSessionSearchApplication({
    projectApplication: { listProjects: async () => ['Alpha'] },
    sessionApplication: { listSessions: async () => Array.from({ length: 11 }, (_, index) => ({ id: String(index) })) },
    conversationApplication: { getConversation: async () => ({
      entries: [{ kind: 'user_query', timestamp: '2026-12-05T00:00:00.000Z' }],
    }) },
  });
  assert.equal((await app.listRecentSessions()).length, 10);
});
