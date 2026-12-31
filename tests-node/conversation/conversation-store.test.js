import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createConversationStore } from '../../src/application/conversation-store.js';
import { createConversationApplication } from '../../src/application/conversation-application.js';
import { createConversationWorkflowApplication } from '../../src/application/conversation-workflow-application.js';
import { createRequestTransaction } from '../../src/application/request-transaction.js';

const projectEntries = [{ name: 'Demo', isDirectory: true, isSymbolicLink: false }];
const sessionEntries = [{ name: 'session-20261206-000000-12345678', isDirectory: true, isSymbolicLink: false }];

function setup(overrides = {}) {
  const records = new Map();
  const writes = [];
  let nextId = 1;
  const fileSystem = {
    listDirectories: async () => [],
    inspectPath: async (path) => records.has(path) ? { isFile: true, isSymbolicLink: false } : null,
    readUtf8Text: async (path) => {
      if (!records.has(path)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return JSON.stringify(records.get(path));
    },
    deleteFile: async (path) => { records.delete(path); },
    readJson: async (path) => {
      if (!records.has(path)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return structuredClone(records.get(path));
    },
    writeJsonAtomically: async (path, value) => {
      writes.push(path);
      records.set(path, structuredClone(value));
    },
    ...overrides.fileSystem,
  };
  const paths = {
    resolveProjectPath: (root, name) => `${root}/${name}`,
    resolveSessionRoot: (project) => `${project}/sessions`,
    resolveSessionPath: (root, id) => `${root}/${id}`,
    resolveSessionFilePath: (session, file) => `${session}/${file}`,
    isWithinDirectory: (root, child) => child.startsWith(`${root}/`),
    ...overrides.paths,
  };
  fileSystem.listDirectories = overrides.fileSystem?.listDirectories
    ?? (async (directory) => directory === '/projects' ? projectEntries
      : directory === '/projects/Demo/sessions' ? sessionEntries : []);
  return {
    records,
    writes,
    fileSystem,
    store: createConversationStore({
      root: '/projects', fileSystem, paths,
      now: overrides.now ?? (() => new Date('2026-12-06T00:00:00.000Z')),
      createId: () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(nextId++).padStart(12, '0')}`,
      hashText: (value) => createHash('sha256').update(value).digest('hex'),
    }),
  };
}

test('実行ロックを取得できた新規依頼は残存する running を中断として記録し生成へ進む', async () => {
  const { store, records } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: 'old' });
  const previous = await store.submitRequest('Demo', sessionId, 'old');
  let locked = false;
  const execute = createConversationWorkflowApplication({ now: () => 0, conversationApplication: createConversationApplication(store),
    acquireSessionExecutionLock: async () => { locked = true; return async () => { locked = false; }; },
    prepareVisualAssets: async () => ({ onlyVisual: true, items: [{}] }),
    applyVisualAssets: async () => { assert.equal(locked, true); return [{ kind: 'image', name: '画像', status: 'generated' }]; },
    executeWorkflow: async () => { assert.fail('text workflow must not run'); },
  });
  const result = await execute({ projectName: 'Demo', sessionId, request: '空の画像を作成' });
  const saved = await store.getConversation('Demo', sessionId);
  assert.equal(saved.entries[0].entry_id, previous.entries[0].entry_id);
  assert.equal(saved.entries[0].turn_status, 'interrupted');
  assert.equal(saved.entries[1].turn_status, 'completed');
  assert.match(result.response_text, /画像を生成済み/u);
  assert.equal(locked, false);
});

test('returns an empty contract when a valid session has no conversation file', async () => {
  const { store } = setup();
  assert.deepEqual(await store.getConversation('Demo', sessionEntries[0].name), {
    schema_version: 1, artifact_type: 'conversation', entries: [],
  });
});

test('目標依頼は内部経路だけで記録し会話の変更と重複を拒否する', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: 'original' });
  const head = await store.getConversationHead('Demo', sessionId);
  const identity = { requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', goalRevision: 2, expectedHead: head };
  const authorize = async () => {};
  await assert.rejects(store.submitGoalRequest('Demo', sessionId, 'automatic', { ...identity, expectedHead: '0'.repeat(64) }, authorize));
  assert.deepEqual(writes, []);
  const result = await store.submitGoalRequest('Demo', sessionId, 'automatic', identity, authorize);
  assert.deepEqual(result.entries[0].metadata, { request_origin: 'goal', goal_revision: 2 });
  assert.equal(result.entries[0].entry_id, identity.requestId);
  assert.equal(records.get(`${root}/${sessionId}.task.json`).goal, 'original');
  await assert.rejects(store.submitGoalRequest('Demo', sessionId, 'automatic', identity, authorize));
  await store.updateRequestStatus('Demo', sessionId, identity.requestId, 'stopped');
  await assert.rejects(store.submitGoalRequest('Demo', sessionId, 'automatic', {
    ...identity, expectedHead: await store.getConversationHead('Demo', sessionId),
  }, authorize));
  const normal = await store.submitRequest('Demo', sessionId, 'manual', {
    metadata: { request_origin: 'goal', goal_revision: 999 }, goalRevision: 999,
  });
  assert.equal(normal.entries.at(-1).metadata, undefined);
});

test('追加指示と同時の目標依頼は保存時の会話版で競合を検出する', async () => {
  const { store, records } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: 'original' });
  const expectedHead = await store.getConversationHead('Demo', sessionId);
  const identity = { requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', goalRevision: 2, expectedHead };
  let authorizations = 0;
  const authorize = async () => { authorizations++; };
  const results = await Promise.allSettled([
    store.submitGoalRequest('Demo', sessionId, 'first', identity, authorize),
    store.submitGoalRequest('Demo', sessionId, 'second', { ...identity, requestId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' }, authorize),
  ]);
  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].reason.code, 'GOAL_CONVERSATION_STALE');
  assert.equal(authorizations, 1);
  await store.updateRequestStatus('Demo', sessionId, identity.requestId, 'stopped');
  const oldHead = await store.getConversationHead('Demo', sessionId);
  await store.submitRequest('Demo', sessionId, '追加指示');
  await assert.rejects(store.submitGoalRequest('Demo', sessionId, 'stale', {
    ...identity, requestId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', expectedHead: oldHead,
  }, authorize), { code: 'GOAL_CONVERSATION_STALE' });
  assert.equal(authorizations, 1);
});

test('保存直前の認可取消は会話とタスクを変更せず、目標依頼の編集も拒否する', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: 'original' });
  const identity = { requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', goalRevision: 2,
    expectedHead: await store.getConversationHead('Demo', sessionId) };
  await assert.rejects(store.submitGoalRequest('Demo', sessionId, 'goal', identity, async () => { throw Error('revoked'); }), /revoked/u);
  assert.deepEqual(writes, []);
  await store.submitGoalRequest('Demo', sessionId, 'goal', identity, async () => {});
  const count = writes.length;
  await assert.rejects(store.setUserQuery('Demo', sessionId, 0, 'goal', 'edited'), { code: 'GOAL_REQUEST_REPLAY_FORBIDDEN' });
  assert.equal(writes.length, count);
});

test('依頼送信は基準保存後にタスク・メタデータ・会話を一括更新する', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: 'old' });
  let snapshot;
  const result = await store.submitRequest('Demo', sessionId, '依頼', {}, async (identity) => {
    snapshot = identity;
    assert.equal(writes.length, 0);
  });
  assert.equal(snapshot.requestId, result.entries[0].entry_id);
  assert.equal(snapshot.requestIndex, 0);
  assert.equal(records.get(`${root}/${sessionId}.task.json`).goal, '依頼');
  assert.equal(records.get(`${root}/session.json`).updated_at, '2026-12-06T00:00:00.000Z');
  assert.deepEqual(records.get(`${root}/conversation.json`), result);
  assert.equal(records.has(`${root}/request-transaction.json`), false);
});

test('不正なタスク参照と未復旧ジャーナルでは依頼も基準保存も行わない', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: '../outside.task.json' });
  let snapshots = 0;
  await assert.rejects(store.submitRequest('Demo', sessionId, '依頼', {}, async () => { snapshots++; }));
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: '' });
  records.set(`${root}/request-transaction.json`, { invalid: true });
  await assert.rejects(store.submitRequest('Demo', sessionId, '依頼', {}, async () => { snapshots++; }),
    { code: 'REQUEST_TRANSACTION_INVALID' });
  assert.equal(snapshots, 0);
  assert.equal(records.has(`${root}/request-transaction.json`), true);
  assert.deepEqual(writes, []);
});

test('会話の実行入口はロック中に基準保存と関連ファイルの確定を行い、回答を保存する', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: 'old' });
  let locked = false;
  const execute = createConversationWorkflowApplication({
    now: () => 0,
    conversationApplication: createConversationApplication(store),
    acquireSessionExecutionLock: async () => { assert.equal(locked, false); locked = true; return async () => { locked = false; }; },
    captureBaseSnapshot: async ({ requestIndex }) => { assert.equal(locked, true); assert.equal(requestIndex, 0); assert.deepEqual(writes, []); },
    executeWorkflow: async (_, lockHeld) => {
      assert.equal(locked, true); assert.equal(lockHeld, true);
      assert.equal(records.get(`${root}/${sessionId}.task.json`).goal, '依頼');
      assert.equal(records.has(`${root}/request-transaction.json`), false);
      return { response_text: '回答', task: {}, state: {} };
    },
  });
  const result = await execute({ projectName: 'Demo', sessionId, request: '依頼' });
  assert.equal(result.conversation.entries.at(-1).body, '回答');
  assert.equal(locked, false);
  assert.equal(writes[0], `${root}/request-transaction.json`);
});

test('次の依頼は検証済みジャーナルを復旧してから保存する', async () => {
  const { store, records, fileSystem } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  const files = { metadata: `${root}/session.json`, task: `${root}/${sessionId}.task.json`,
    conversation: `${root}/conversation.json`, journal: `${root}/request-transaction.json` };
  records.set(files.metadata, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(files.task, { name: sessionId, goal: 'old' });
  const write = fileSystem.writeJsonAtomically;
  fileSystem.writeJsonAtomically = async (path, value) => {
    if (path === files.metadata) throw new Error('unavailable');
    await write(path, value);
  };
  await assert.rejects(createRequestTransaction({ fileSystem }).commit({ sessionId, paths: files, updates: {
    task: { name: sessionId, goal: 'interrupted' }, metadata: { ...records.get(files.metadata), updated_at: 'changed' },
    conversation: { schema_version: 1, artifact_type: 'conversation', entries: [] },
  } }), { code: 'REQUEST_TRANSACTION_RECOVERY_REQUIRED' });
  fileSystem.writeJsonAtomically = write;
  assert.equal(records.has(files.journal), true);
  const result = await store.submitRequest('Demo', sessionId, '次の依頼', {}, async () => {
    assert.equal(records.get(files.task).goal, 'old');
    assert.equal(records.has(files.journal), false);
  });
  assert.equal(result.entries[0].body, '次の依頼');
});

test('基準保存に失敗した場合は関連ファイルを変更せずロックを解放する', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(`${root}/${sessionId}.task.json`, { name: sessionId, goal: 'old' });
  let locked = false;
  const execute = createConversationWorkflowApplication({
    now: () => 0,
    conversationApplication: createConversationApplication(store),
    acquireSessionExecutionLock: async () => { locked = true; return async () => { locked = false; }; },
    captureBaseSnapshot: async () => { throw new Error('snapshot failed'); },
    executeWorkflow: async () => { assert.fail('workflow must not start'); },
  });
  await assert.rejects(execute({ projectName: 'Demo', sessionId, request: '依頼' }), /snapshot failed/u);
  assert.equal(locked, false);
  assert.deepEqual(writes, []);
  assert.equal(records.get(`${root}/${sessionId}.task.json`).goal, 'old');
});

test('依頼の添付パスと参照ハッシュをタスクにも保存し、次の空選択で消去する', async () => {
  const { store, records } = setup();
  const sessionId = sessionEntries[0].name;
  const root = `/projects/Demo/sessions/${sessionId}`;
  const taskPath = `${root}/${sessionId}.task.json`;
  records.set(`${root}/session.json`, { artifact_type: 'session', id: sessionId, task_file: `${sessionId}.task.json` });
  records.set(taskPath, { name: sessionId, goal: 'old' });
  const hashes = { 'doc.md': 'a'.repeat(64) };
  const first = await store.submitRequest('Demo', sessionId, 'first', {
    attachments: ['image.png'], referenceAttachments: ['doc.md'], referenceAttachmentHashes: hashes,
  });
  assert.deepEqual(records.get(taskPath).request_media_paths, ['image.png']);
  assert.deepEqual(records.get(taskPath).request_reference_paths, ['doc.md']);
  assert.deepEqual(records.get(taskPath).request_reference_hashes, hashes);
  await store.updateRequestStatus('Demo', sessionId, first.entries[0].entry_id, 'failed', { expectedStatus: 'running' });
  await store.submitRequest('Demo', sessionId, 'second');
  assert.deepEqual(records.get(taskPath).request_media_paths, []);
  assert.deepEqual(records.get(taskPath).request_reference_paths, []);
  assert.deepEqual(records.get(taskPath).request_reference_hashes, {});
});

test('adds a request atomically to the session conversation and returns the saved value', async () => {
  const { store, records, writes } = setup();
  const updated = await store.addRequest('Demo', sessionEntries[0].name, 'Do the work');
  const conversationPath = '/projects/Demo/sessions/session-20261206-000000-12345678/conversation.json';
  assert.equal(updated.entries[0].body, 'Do the work');
  assert.deepEqual(records.get(conversationPath), updated);
  assert.deepEqual(writes, [conversationPath]);
});

test('uses the injected clock for request and assistant report timestamps', async () => {
  let instant = new Date('2026-12-14T01:02:03.000Z');
  let clockCalls = 0;
  const { store } = setup({ now: () => { clockCalls += 1; return instant; } });
  const sessionId = sessionEntries[0].name;
  const started = await store.addRequest('Demo', sessionId, '依頼');
  assert.equal(started.entries[0].timestamp, '2026-12-14T01:02:03.000Z');

  instant = new Date('2026-12-14T01:04:05.000Z');
  const completed = await store.addAssistantReport('Demo', sessionId, started.entries[0].entry_id, '回答', {}, { elapsed_ms: 1_234 });
  assert.equal(completed.entries.at(-1).timestamp, '2026-12-14T01:04:05.000Z');
  assert.equal(completed.entries[0].response_candidates[0].generation_metadata.elapsed_ms, 1_234);
  assert.equal(clockCalls, 2);
});

test('persists context visibility by index and rejects a stale conversation entry without writing', async () => {
  const { store, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const created = await store.addRequest('Demo', sessionId, 'Request');
  const beforeVisibilityWrites = writes.length;
  const updated = await store.setEntryVisibility('Demo', sessionId, 0, 'user_query', 'Request', false);
  assert.equal(updated.entries[0].included_in_context, false);
  assert.equal(writes.length, beforeVisibilityWrites + 1);
  await assert.rejects(store.setEntryVisibility('Demo', sessionId, 0, 'user_query', 'Edited elsewhere', true),
    { code: 'CONVERSATION_ENTRY_CHANGED' });
  assert.equal(writes.length, beforeVisibilityWrites + 1);
});

test('restores a validated conversation snapshot atomically for a failed regeneration rollback', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const saved = await store.addRequest('Demo', sessionId, 'Original');
  const before = structuredClone(saved);
  await store.addRequest('Demo', sessionId, 'Replacement', { replaceLatest: true });
  const writesBeforeRestore = writes.length;
  const restored = await store.restoreConversation('Demo', sessionId, before);
  const path = `/projects/Demo/sessions/${sessionId}/conversation.json`;
  assert.deepEqual(restored, before);
  assert.deepEqual(records.get(path), before);
  assert.equal(writes.length, writesBeforeRestore + 1);
  await assert.rejects(store.restoreConversation('Demo', sessionId, { artifact_type: 'wrong', entries: [] }), /conversation/i);
  assert.equal(writes.length, writesBeforeRestore + 1);
});

test('persists a user-query edit without changing answer history and rejects stale edits without writing', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  let conversation = await store.addRequest('Demo', sessionId, 'Original request');
  conversation = await store.addAssistantReport('Demo', sessionId, conversation.entries[0].entry_id, 'Saved answer', { task: {}, state: {} });
  const path = `/projects/Demo/sessions/${sessionId}/conversation.json`;
  const before = writes.length;
  const updated = await store.setUserQuery('Demo', sessionId, 0, 'Original request', 'Corrected request');
  assert.equal(updated.entries[0].body, 'Corrected request');
  assert.equal(updated.entries[1].body, 'Saved answer');
  assert.deepEqual(records.get(path), updated);
  assert.equal(writes.length, before + 1);
  await assert.rejects(store.setUserQuery('Demo', sessionId, 0, 'Stale request', 'Must not save'),
    { code: 'CONVERSATION_ENTRY_CHANGED' });
  assert.equal(writes.length, before + 1);
  assert.deepEqual(records.get(path), updated);
});

test('stores Reporter output under its request and updates only that request status', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const requestConversation = await store.addRequest('Demo', sessionId, 'Run the workflow');
  const requestId = requestConversation.entries[0].entry_id;
  const result = await store.addAssistantReport('Demo', sessionId, requestId, 'Finished', {
    task: { name: sessionId }, state: { phase: 'Complete' },
  });
  const report = result.entries.at(-1);
  assert.deepEqual(report, {
    entry_id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002',
    parent_entry_id: requestId,
    kind: 'assistant_report',
    body: 'Finished',
    timestamp: '2026-12-06T00:00:00.000Z',
    workflow_result: { task: { name: sessionId }, state: { phase: 'Complete' } },
  });
  assert.equal(result.entries[0].turn_status, 'completed');
  assert.equal(writes.length, 2);

  const failedConversation = await store.addRequest('Demo', sessionId, 'Will fail');
  const failedRequest = failedConversation.entries.at(-1);
  const failed = await store.updateRequestStatus('Demo', sessionId, failedRequest.entry_id, 'failed', { expectedStatus: 'running' });
  assert.equal(failed.entries.at(-1).turn_status, 'failed');
});

test('persists a refined candidate atomically without appending a workflow report', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  let conversation = await store.addRequest('Demo', sessionId, 'Request');
  const request = conversation.entries[0];
  request.turn_status = 'completed';
  request.active_candidate_id = 'bbbbbbbbbbbb4bbb8bbbbbbbbbbbbbbb';
  request.response_candidates = [{ id: request.active_candidate_id, response_text: 'Original' }];
  const path = `/projects/Demo/sessions/${sessionId}/conversation.json`;
  records.set(path, structuredClone(conversation));
  const updated = await store.addRefinedCandidate('Demo', sessionId, request.entry_id, request.active_candidate_id,
    'Revised', { operation: 'response_refinement', protocol: 'koboldcpp', model_id: '', elapsed_ms: 0,
      source_candidate_id: request.active_candidate_id });
  assert.equal(updated.entries.length, 1);
  assert.equal(updated.entries[0].response_candidates.length, 2);
  assert.equal(updated.entries[0].response_candidates[1].response_text, 'Revised');
  assert.equal(updated.entries[0].turn_status, 'completed');
  assert.deepEqual(writes, [path, path]);
  assert.deepEqual(records.get(path), updated);
});

test('persists a compared candidate without changing the selected verified response', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const conversation = await store.addRequest('Demo', sessionId, 'Request');
  const request = conversation.entries[0];
  request.turn_status = 'completed';
  request.active_candidate_id = 'bbbbbbbbbbbb4bbb8bbbbbbbbbbbbbbb';
  request.response_candidates = [{ id: request.active_candidate_id, response_text: 'Verified original' }];
  const filePath = `/projects/Demo/sessions/${sessionId}/conversation.json`;
  records.set(filePath, structuredClone(conversation));
  const updated = await store.addComparedCandidate('Demo', sessionId, request.entry_id, request.active_candidate_id,
    'Alternative', { operation: 'model_comparison', profile_id: 'local-b', profile_name: 'Local B',
      protocol: 'koboldcpp', model_id: '', elapsed_ms: 37, prompt_sha256: 'a'.repeat(64),
      source_candidate_id: request.active_candidate_id }, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', {
      manifest: 'snapshot-completed-00000000-dddddddddddddddddddddddddddddddd.json', snapshot_revision: 3,
    });
  assert.equal(updated.entries[0].active_candidate_id, request.active_candidate_id);
  assert.equal(updated.entries[0].response_candidates.at(-1).response_text, 'Alternative');
  assert.equal(updated.entries[0].response_candidates.at(-1).manifest,
    'snapshot-completed-00000000-dddddddddddddddddddddddddddddddd.json');
  assert.equal(updated.entries[0].response_candidates.at(-1).snapshot_revision, 3);
  assert.equal(updated.entries[0].turn_status, 'completed');
  assert.deepEqual(writes, [filePath, filePath]);
  assert.deepEqual(records.get(filePath), updated);
});

test('persists a favorite toggle for only the selected response candidate', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  let conversation = await store.addRequest('Demo', sessionId, 'Request');
  const request = conversation.entries[0];
  request.response_candidates = [
    { id: 'candidate-a', body: 'first' }, { id: 'candidate-b', body: 'second' },
  ];
  request.active_candidate_id = 'candidate-a';
  const path = '/projects/Demo/sessions/session-20261206-000000-12345678/conversation.json';
  records.set(path, structuredClone(conversation));
  conversation = await store.setCandidateFavorite('Demo', sessionId, request.entry_id, 'candidate-b', true);
  assert.equal(conversation.entries[0].response_candidates[1].is_favorite, true);
  assert.equal(conversation.entries[0].response_candidates[0].is_favorite, undefined);
  assert.equal(conversation.entries[0].active_candidate_id, 'candidate-a');
  assert.equal(writes.at(-1), path);
  assert.deepEqual(records.get(path), conversation);
});

test('取り込み回答の候補切替は会話だけを保存し、古い本文の操作を拒否する', async () => {
  const { store, records, writes } = setup();
  const sessionId = sessionEntries[0].name;
  const conversation = await store.addRequest('Demo', sessionId, 'Request');
  const entry = { entry_id: '11111111-1111-4111-8111-111111111111', kind: 'assistant_report',
    imported: true, body: 'First', timestamp: '2026-12-06T00:00:00Z', active_candidate_id: 'first',
    response_candidates: [{ id: 'first', response_text: 'First' }, { id: 'second', response_text: 'Second' }] };
  conversation.entries.push(entry);
  const path = '/projects/Demo/sessions/session-20261206-000000-12345678/conversation.json';
  records.set(path, structuredClone(conversation));
  const before = writes.length;
  const updated = await store.selectImportedCandidate('Demo', sessionId, 1, entry.entry_id, 'First', 'second');
  assert.equal(updated.entries[1].body, 'Second');
  assert.deepEqual(records.get(path), updated);
  await assert.rejects(store.selectImportedCandidate('Demo', sessionId, 1, entry.entry_id, 'First', 'first'),
    { code: 'CONVERSATION_ENTRY_CHANGED' });
  assert.deepEqual(writes.slice(before), [path]);
});

test('rejects missing projects, sessions, and traversal before reading or writing conversation data', async () => {
  let reads = 0;
  let writes = 0;
  const { store } = setup({ fileSystem: {
    readJson: async () => { reads += 1; throw Object.assign(new Error('unexpected read'), { code: 'ENOENT' }); },
    writeJsonAtomically: async () => { writes += 1; },
    listDirectories: async (directory) => directory === '/projects' ? projectEntries : [],
  } });
  await assert.rejects(store.addRequest('missing', sessionEntries[0].name, 'valid'), { code: 'PROJECT_NOT_FOUND' });
  await assert.rejects(store.addRequest('Demo', '../outside', 'valid'), { code: 'SESSION_ID_INVALID' });
  await assert.rejects(store.addRequest('Demo', sessionEntries[0].name, 'valid'), { code: 'SESSION_NOT_FOUND' });
  assert.equal(reads, 0);
  assert.equal(writes, 0);
});

test('rejects malformed persisted conversations without overwriting them', async () => {
  const { store, records, writes } = setup();
  const conversationPath = '/projects/Demo/sessions/session-20261206-000000-12345678/conversation.json';
  records.set(conversationPath, { artifact_type: 'wrong', entries: [] });
  await assert.rejects(store.addRequest('Demo', sessionEntries[0].name, 'valid'), { code: 'CONVERSATION_INVALID' });
  assert.deepEqual(records.get(conversationPath), { artifact_type: 'wrong', entries: [] });
  assert.equal(writes.length, 0);
});
