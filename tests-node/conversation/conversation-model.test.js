import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRequestConversation,
  appendAssistantReport,
  appendRefinedCandidate,
  appendComparedCandidate,
  setConversationCandidateFavorite,
  setConversationCandidateSnapshot,
  setConversationTurnStatus,
  createConversationBranch,
  validateConversation,
} from '../../src/domain/conversation-model.js';

const entryId = '11111111-1111-4111-8111-111111111111';
const queryId = '22222222-2222-4222-8222-222222222222';
const thirdId = '33333333-3333-4333-8333-333333333333';

test('adds a refined candidate without changing the conversation entries or original workflow result', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z',
      turn_status: 'completed', active_candidate_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      response_candidates: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', response_text: 'original',
        generation_metadata: { task: 'workflow' } }] },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: 'original', timestamp: '2026-12-06T00:01:00Z',
      workflow_result: { state: { history: [] } } },
  ] };
  const updated = appendRefinedCandidate(conversation, entryId, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'Revised',
    { operation: 'response_refinement', protocol: 'koboldcpp', model_id: '', source_candidate_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
    '2026-12-06T00:02:00Z', () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  const request = updated.entries[0];
  assert.equal(request.response_candidates.length, 2);
  assert.equal(request.active_candidate_id, 'bbbbbbbbbbbb4bbb8bbbbbbbbbbbbbbb');
  assert.equal(request.turn_status, 'completed');
  assert.deepEqual(request.response_candidates[0].generation_metadata, { task: 'workflow' });
  assert.deepEqual(request.response_candidates[1].generation_metadata, {
    operation: 'response_refinement', protocol: 'koboldcpp', model_id: '', source_candidate_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  });
  assert.equal(updated.entries.length, 2);
  assert.equal(updated.entries[1].workflow_result.state.history.length, 0);
  assert.equal(conversation.entries[0].response_candidates.length, 1);
});

test('adds compared candidates with their own metadata while preserving the selected source', () => {
  const source = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z', turn_status: 'completed',
      active_candidate_id: source, response_candidates: [{ id: source, response_text: 'verified answer' }] },
  ] };
  const updated = appendComparedCandidate(conversation, entryId, source, 'alternative', {
    operation: 'model_comparison', profile_id: 'local-b', profile_name: 'Local B', protocol: 'koboldcpp',
    model_id: '', elapsed_ms: 42, prompt_sha256: 'a'.repeat(64), source_candidate_id: source,
  }, '2026-12-06T00:01:00Z', () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  assert.equal(updated.entries[0].active_candidate_id, source);
  assert.equal(updated.entries[0].response_candidates.length, 2);
  assert.equal(updated.entries[0].response_candidates[1].response_text, 'alternative');
  assert.equal(updated.entries[0].response_candidates[1].generation_metadata.operation, 'model_comparison');
  assert.equal(conversation.entries[0].response_candidates.length, 1);
});

test('rejects compared candidates after the source is no longer active or metadata is malformed', () => {
  const source = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z', turn_status: 'completed',
      active_candidate_id: source, response_candidates: [{ id: source, response_text: 'verified answer' }] },
  ] };
  const metadata = { operation: 'model_comparison', profile_id: 'local-b', profile_name: 'Local B',
    protocol: 'koboldcpp', model_id: '', elapsed_ms: 42, prompt_sha256: 'b'.repeat(64), source_candidate_id: source };
  const switched = structuredClone(conversation);
  switched.entries[0].response_candidates.push({ id: 'c'.repeat(32), response_text: 'other' });
  switched.entries[0].active_candidate_id = 'c'.repeat(32);
  assert.throws(() => appendComparedCandidate(switched, entryId, source, 'alternative', metadata,
    '2026-12-06T00:01:00Z', () => 'd'.repeat(32)), /source changed/u);
  assert.throws(() => appendComparedCandidate(conversation, entryId, source, 'alternative', { ...metadata, prompt_sha256: 'bad' },
    '2026-12-06T00:01:00Z', () => 'd'.repeat(32)), /metadata/u);
});

test('creates an immutable conversation branch through the selected user request', () => {
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'first', timestamp: '2026-12-06T00:00:00Z' },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: 'answer', timestamp: '2026-12-06T00:01:00Z' },
    { entry_id: thirdId, parent_entry_id: queryId, kind: 'user_query', body: 'second', timestamp: '2026-12-06T00:02:00Z' },
  ] };
  const branch = createConversationBranch(conversation, 2, 'branch_one', '2026-12-06T03:00:00+03:00');
  assert.deepEqual(branch.entries.map((entry) => entry.entry_id), [entryId, queryId, thirdId]);
  assert.equal(branch.branch_id, 'branch_one');
  assert.equal(branch.parent_branch_id, 'main');
  assert.equal(branch.fork_entry_index, 2);
  assert.equal(branch.fork_entry_id, thirdId);
  assert.equal(branch.created_at, '2026-12-06T00:00:00.000Z');
  assert.equal(conversation.branch_id, undefined);
  assert.equal(conversation.entries.length, 3);
});

test('rejects invalid branch points and metadata before producing a branch', () => {
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z' },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: 'answer', timestamp: '2026-12-06T00:01:00Z' },
  ] };
  assert.throws(() => createConversationBranch(conversation, 1, 'branch', '2026-12-06T00:00:00Z'), /user query/i);
  assert.throws(() => createConversationBranch(conversation, 2, 'branch', '2026-12-06T00:00:00Z'), /index/i);
  assert.throws(() => createConversationBranch(conversation, 0, '../bad', '2026-12-06T00:00:00Z'), /branch identifier/i);
  assert.throws(() => createConversationBranch(conversation, 0, 'branch', 'invalid'), /timestamp/i);
});

test('assigns IDs to legacy entries in the retained branch prefix without changing the source', () => {
  const legacy = { artifact_type: 'conversation', entries: [
    { kind: 'user_query', body: 'old request', timestamp: '2026-12-06T00:00:00Z' },
    { kind: 'assistant_report', body: 'old answer', timestamp: '2026-12-06T00:01:00Z' },
  ] };
  const generated = [entryId, queryId];
  const branch = createConversationBranch(legacy, 0, 'legacy-branch', '2026-12-06T00:00:00Z', {
    createId: () => generated.shift(),
  });
  assert.equal(branch.entries[0].entry_id, entryId);
  assert.equal(branch.entries.length, 1);
  assert.equal(legacy.entries[0].entry_id, undefined);
});

test('validates existing conversation entries and stable parent ancestry', () => {
  const conversation = {
    artifact_type: 'conversation',
    entries: [
      { entry_id: entryId, kind: 'user_query', body: 'first', timestamp: '2026-12-06T00:00:00Z' },
      { entry_id: queryId, kind: 'assistant_report', body: 'answer', timestamp: '2026-12-06T00:01:00Z', parent_entry_id: entryId },
    ],
  };
  assert.equal(validateConversation(conversation).schema_version, 1);
  assert.throws(() => validateConversation({ ...conversation, entries: [conversation.entries[1], conversation.entries[0]] }), /parent/i);
  assert.throws(() => validateConversation({ artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'self', timestamp: '2026-12-06T00:00:00Z', parent_entry_id: entryId },
  ] }), /earlier/i);
});

test('changes only the selected response candidate favorite flag', () => {
  const conversation = { artifact_type: 'conversation', schema_version: 1, entries: [
    { entry_id: entryId, kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z',
      response_candidates: [{ id: 'candidate-a', body: 'answer A' }, { id: 'candidate-b', body: 'answer B' }],
      active_candidate_id: 'candidate-a' },
  ] };
  const updated = setConversationCandidateFavorite(conversation, entryId, 'candidate-b', true);
  assert.equal(updated.entries[0].response_candidates[0].is_favorite, undefined);
  assert.equal(updated.entries[0].response_candidates[1].is_favorite, true);
  assert.equal(updated.entries[0].active_candidate_id, 'candidate-a');
  assert.equal(conversation.entries[0].response_candidates[1].is_favorite, undefined);
  const unfavorited = setConversationCandidateFavorite(updated, entryId, 'candidate-b', false);
  assert.equal(unfavorited.entries[0].response_candidates[1].is_favorite, undefined);
  assert.throws(() => setConversationCandidateFavorite(conversation, entryId, 'missing', true), /candidate/i);
  assert.throws(() => setConversationCandidateFavorite(conversation, queryId, 'candidate-a', true), /request/i);
});

test('attaches a validated snapshot reference to only the selected response candidate', () => {
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z',
      response_candidates: [{ id: 'candidate-a', response_text: 'answer' }] },
  ] };
  const updated = setConversationCandidateSnapshot(conversation, entryId, 'candidate-a',
    'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json', 2);
  assert.equal(updated.entries[0].response_candidates[0].manifest,
    'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json');
  assert.equal(updated.entries[0].response_candidates[0].snapshot_revision, 2);
  assert.equal(conversation.entries[0].response_candidates[0].manifest, undefined);
  assert.throws(() => setConversationCandidateSnapshot(conversation, entryId, 'candidate-a', '../bad.json', 2), /snapshot reference/i);
});

test('registers a completed report as the active response candidate on its request', () => {
  const conversation = { artifact_type: 'conversation', schema_version: 1, entries: [
    { entry_id: entryId, kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z' },
  ] };
  const updated = appendAssistantReport(conversation, entryId, 'answer', { state: {} },
    '2026-12-06T00:01:00Z', () => queryId);
  assert.equal(updated.entries[0].active_candidate_id, queryId.replaceAll('-', ''));
  assert.deepEqual(updated.entries[0].response_candidates, [{
    id: queryId.replaceAll('-', ''), response_text: 'answer', created_at: '2026-12-06T00:01:00Z',
  }]);
});

test('adds a request with injected identity and links it to the prior entry', () => {
  const original = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'assistant_report', body: 'done', timestamp: '2026-12-06T00:00:00Z' },
  ] };
  const updated = createRequestConversation(original, 'next task', '2026-12-06T00:02:00.000Z', {
    createId: () => queryId,
  });
  assert.deepEqual(updated.entries[1], {
    entry_id: queryId,
    kind: 'user_query',
    body: 'next task',
    timestamp: '2026-12-06T00:02:00.000Z',
    turn_status: 'running',
    parent_entry_id: entryId,
  });
  assert.equal(original.entries.length, 1);
});

test('assigns stable IDs to legacy entries before adding a linked request', () => {
  const legacy = { artifact_type: 'conversation', entries: [
    { kind: 'assistant_report', body: 'legacy', timestamp: '2026-12-06T00:00:00Z' },
  ] };
  const ids = [entryId, queryId];
  const updated = createRequestConversation(legacy, 'next', '2026-12-06T00:02:00Z', {
    createId: () => ids.shift(),
  });
  assert.equal(updated.entries[0].entry_id, entryId);
  assert.equal(updated.entries[1].entry_id, queryId);
  assert.equal(updated.entries[1].parent_entry_id, entryId);
});

test('replaces the latest request and discards only its descendants', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'old', timestamp: '2026-12-06T00:00:00Z' },
    { entry_id: queryId, kind: 'assistant_report', body: 'answer', timestamp: '2026-12-06T00:01:00Z', parent_entry_id: entryId },
  ] };
  const updated = createRequestConversation(conversation, 'corrected', '2026-12-06T00:02:00Z', {
    replaceLatest: true,
    createId: () => { throw new Error('replace must preserve the query ID'); },
  });
  assert.equal(updated.entries.length, 1);
  assert.equal(updated.entries[0].entry_id, entryId);
  assert.equal(updated.entries[0].body, 'corrected');
  assert.equal(updated.entries[0].turn_status, 'running');
});

test('rejects invalid requests before returning a changed conversation', () => {
  assert.throws(() => createRequestConversation(null, ' \n ', '2026-12-06T00:00:00Z'), /empty/i);
  assert.throws(() => createRequestConversation(null, 'bad\u0001input', '2026-12-06T00:00:00Z'), /control/i);
  assert.throws(() => createRequestConversation(null, 'valid', 'not a timestamp'), /timestamp/i);
});

test('updates only a user query and enforces the expected prior state', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'task', timestamp: '2026-12-06T00:00:00Z', turn_status: 'running' },
  ] };
  assert.throws(() => setConversationTurnStatus(conversation, 0, 'completed', { expectedStatus: 'failed' }), /changed/i);
  const updated = setConversationTurnStatus(conversation, 0, 'completed', { expectedStatus: 'running' });
  assert.equal(updated.entries[0].turn_status, 'completed');
  assert.equal(conversation.entries[0].turn_status, 'running');
  assert.throws(() => setConversationTurnStatus(conversation, 0, 'unknown'), /status/i);
});
