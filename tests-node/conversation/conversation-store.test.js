import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationStore } from '../../src/application/conversation-store.js';

const projectEntries = [{ name: 'Demo', isDirectory: true, isSymbolicLink: false }];
const sessionEntries = [{ name: 'session-20261206-000000-12345678', isDirectory: true, isSymbolicLink: false }];

function setup(overrides = {}) {
  const records = new Map();
  const writes = [];
  let nextId = 1;
  const fileSystem = {
    listDirectories: async () => [],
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
    store: createConversationStore({
      root: '/projects', fileSystem, paths,
      now: () => new Date('2026-12-06T00:00:00.000Z'),
      createId: () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(nextId++).padStart(12, '0')}`,
    }),
  };
}

test('returns an empty contract when a valid session has no conversation file', async () => {
  const { store } = setup();
  assert.deepEqual(await store.getConversation('Demo', sessionEntries[0].name), {
    schema_version: 1, artifact_type: 'conversation', entries: [],
  });
});

test('adds a request atomically to the session conversation and returns the saved value', async () => {
  const { store, records, writes } = setup();
  const updated = await store.addRequest('Demo', sessionEntries[0].name, 'Do the work');
  const conversationPath = '/projects/Demo/sessions/session-20261206-000000-12345678/conversation.json';
  assert.equal(updated.entries[0].body, 'Do the work');
  assert.deepEqual(records.get(conversationPath), updated);
  assert.deepEqual(writes, [conversationPath]);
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
    'Revised', { operation: 'response_refinement', protocol: 'koboldcpp', model_id: '', source_candidate_id: request.active_candidate_id });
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
