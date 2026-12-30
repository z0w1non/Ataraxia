import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationImportApplication } from '../../src/application/conversation-import-application.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

const createApplication = (options) => createConversationImportApplication({ now: () => new Date('2026-12-04T00:00:00Z'), hashText: hashUtf8Sha256, ...options });

test('全入力のparseに成功した後だけ新Sessionを作成する', async () => {
  const calls = [];
  const application = createApplication({
    createId: () => '00000000-0000-4000-8000-000000000001',
    createImportedSession: async (...args) => { calls.push(args); return { id: 'session-imported', title: args[1] }; },
  });
  assert.deepEqual(application.getImportChoices(JSON.stringify({ schema_version: 1, artifact_type: 'conversation', entries: [] }), 'json'), [
    { id: '', title: 'Imported conversation', source_format: 'ataraxia_json' },
  ]);
  const result = await application.importIntoProject('Alpha', JSON.stringify({ schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: 'aa7ed631-a245-4f5a-84ac-53edeaed7a66', kind: 'user_query', body: 'hello', timestamp: '2026-12-06T00:00:00Z' },
  ] }), 'json');
  assert.equal(result.status, 'imported');
  assert.equal(result.session.id, 'session-imported');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2].entries[0].body, 'hello');
});

test('複数ChatGPT conversationのIDを選択して対象の会話だけを作成する', async () => {
  let created;
  const one = (id, text) => ({ id, title: id, current_node: 'node', mapping: {
    node: { id: 'node', parent: null, message: { author: { role: 'user' }, content: { content_type: 'text', parts: [text] } } },
  } });
  const content = JSON.stringify([one('first', 'first body'), one('second', 'second body')]);
  const application = createApplication({
    createId: () => '00000000-0000-4000-8000-000000000001',
    createImportedSession: async (...args) => { created = args; return { id: 'session-selected', title: args[1] }; },
  });
  const choices = application.getImportChoices(content, 'json');
  assert.deepEqual(choices.map((choice) => choice.id), ['first', 'second']);
  await application.importIntoProject('Alpha', content, 'json', 'second');
  assert.equal(created[1], 'second');
  assert.equal(created[2].entries[0].body, 'second body');
});

test('Open WebUI importのtags・pinned・archivedをSession作成portへ渡す', async () => {
  let created;
  const content = JSON.stringify({ title: 'Open WebUI', pinned: true, archived: true,
    meta: { tags: ['research', 'review'] }, history: { currentId: 'm', messages: {
      m: { id: 'm', parentId: null, childrenIds: [], role: 'user', content: 'question' },
    } } });
  const application = createApplication({
    createId: () => '00000000-0000-4000-8000-000000000001',
    createImportedSession: async (...args) => { created = args; return { id: 'session-openwebui', title: args[1], ...args[3] }; },
  });
  const choice = application.getImportChoices(content, 'json')[0];
  const result = await application.importIntoProject('Alpha', content, 'json', choice.id);
  assert.deepEqual(created[3], { tags: ['research', 'review'], pinned: true, archived: true });
  assert.deepEqual(result.session, { id: 'session-openwebui', title: 'Open WebUI', tags: ['research', 'review'], pinned: true, archived: true });
});

test('破損データはSession作成前に拒否する', async () => {
  let calls = 0;
  const application = createApplication({
    createId: () => '00000000-0000-4000-8000-000000000001',
    createImportedSession: async () => { calls += 1; },
  });
  await assert.rejects(application.importIntoProject('Alpha', '{', 'json'), { code: 'CONVERSATION_IMPORT_INVALID' });
  assert.equal(calls, 0);
});
