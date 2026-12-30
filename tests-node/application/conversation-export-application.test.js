import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationExportApplication } from '../../src/application/conversation-export-application.js';

test('選択されたSession IDから会話と状態を読み、明示形式をDomain exporterへ渡す', async () => {
  const calls = [];
  const session = { id: 'session-target', title: 'Target session', created_at: '2026-12-06T00:00:00.000Z' };
  const conversation = { artifact_type: 'conversation', schema_version: 1, entries: [] };
  const state = { history: [] };
  const application = createConversationExportApplication({
    listSessions: async (projectName) => { calls.push(['list', projectName]); return [{ id: 'other', title: 'Other' }, session]; },
    getConversation: async (projectName, sessionId) => { calls.push(['conversation', projectName, sessionId]); return conversation; },
    getExecutionData: async (projectName, sessionId) => { calls.push(['execution', projectName, sessionId]); return { task: {}, state }; },
  });
  const text = await application.exportSession('ProjectA', 'session-target', 'json');
  const output = JSON.parse(text);
  assert.deepEqual(output.session, { id: session.id, title: session.title, created_at: session.created_at, updated_at: '' });
  assert.deepEqual(output.conversation, conversation);
  assert.deepEqual(output.state, state);
  assert.deepEqual(calls, [['list', 'ProjectA'], ['conversation', 'ProjectA', session.id], ['execution', 'ProjectA', session.id]]);
});

test('存在しないSessionのexportは他Sessionのデータを読まない', async () => {
  let reads = 0;
  const application = createConversationExportApplication({
    listSessions: async () => [{ id: 'another', title: 'Other' }],
    getConversation: async () => { reads += 1; return { schema_version: 1, artifact_type: 'conversation', entries: [] }; },
    getExecutionData: async () => { reads += 1; return { state: { history: [] } }; },
  });
  await assert.rejects(application.exportSession('ProjectA', 'missing', 'json'), { code: 'SESSION_NOT_FOUND' });
  assert.equal(reads, 0);
});

test('ファイル保存は保存先選択後に対象Sessionだけを読み、UTF-8本文を保存する', async () => {
  const calls = [];
  const application = createConversationExportApplication({
    listSessions: async () => [{ id: 'target', title: 'Target' }],
    getConversation: async (_project, id) => { calls.push(['conversation', id]); return { artifact_type: 'conversation', schema_version: 1, entries: [] }; },
    getExecutionData: async (_project, id) => { calls.push(['execution', id]); return { state: { history: [] } }; },
    selectExportDestination: async (input) => { calls.push(['select', input.fileName]); return { path: 'C:/exports/Target.json', fileName: 'Target.json' }; },
    writeExportFile: async (destination, text) => calls.push(['write', destination, JSON.parse(text).session.id]),
  });
  assert.deepEqual(await application.saveSessionToFile('ProjectA', 'target', 'json'), { status: 'saved', fileName: 'Target.json' });
  assert.deepEqual(calls, [['select', 'Target.json'], ['conversation', 'target'], ['execution', 'target'], ['write', 'C:/exports/Target.json', 'target']]);
});

test('ファイル保存の取消時は会話を読まない', async () => {
  let reads = 0;
  const application = createConversationExportApplication({
    listSessions: async () => [{ id: 'target', title: 'Target' }],
    getConversation: async () => { reads += 1; }, getExecutionData: async () => { reads += 1; },
    selectExportDestination: async () => null, writeExportFile: async () => { reads += 1; },
  });
  assert.deepEqual(await application.saveSessionToFile('ProjectA', 'target', 'json'), { status: 'cancelled' });
  assert.equal(reads, 0);
});
