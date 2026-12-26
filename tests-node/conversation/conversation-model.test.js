import test from 'node:test';
import assert from 'node:assert/strict';
import { exportConversation } from '../../src/domain/conversation-export.js';
import {
  createRequestConversation,
  appendAssistantReport,
  appendRefinedCandidate,
  appendComparedCandidate,
  setConversationCandidateFavorite,
  selectImportedConversationCandidate,
  selectUncapturedConversationCandidate,
  setConversationCandidateSnapshot,
  setConversationTurnStatus,
  setConversationUserQuery,
  setConversationAnswer,
  deleteConversationEntry,
  deleteInactiveConversationCandidate,
  createConversationBranch,
  validateConversation,
} from '../../src/domain/conversation-model.js';

const entryId = '11111111-1111-4111-8111-111111111111';
const queryId = '22222222-2222-4222-8222-222222222222';
const thirdId = '33333333-3333-4333-8333-333333333333';

test('回答編集は選択中候補と本文を同期し、古い本文と空文字を拒否する', () => {
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: '依頼', timestamp: '2026-12-06T00:00:00Z',
      active_candidate_id: 'first', response_candidates: [{ id: 'first', response_text: '回答' }] },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: '回答', timestamp: '2026-12-06T00:01:00Z' },
  ] };
  const updated = setConversationAnswer(conversation, 1, '回答', '修正');
  assert.equal(updated.entries[1].body, '修正');
  assert.equal(updated.entries[0].response_candidates[0].response_text, '修正');
  assert.equal(conversation.entries[1].body, '回答');
  assert.throws(() => setConversationAnswer(conversation, 1, '古い', '修正'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  assert.throws(() => setConversationAnswer(conversation, 1, '回答', '  '));
});

test('会話削除は対象と以降を削除し、変更済み対象と分岐起点の削除を拒否する', () => {
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: '依頼', timestamp: '2026-12-06T00:00:00Z' },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: '回答', timestamp: '2026-12-06T00:01:00Z' },
    { entry_id: thirdId, kind: 'user_query', body: '次', timestamp: '2026-12-06T00:02:00Z' },
  ] };
  assert.equal(deleteConversationEntry(conversation, 1, 'assistant_report', '回答').entries.length, 1);
  assert.equal(conversation.entries.length, 3);
  assert.throws(() => deleteConversationEntry(conversation, 1, 'assistant_report', '古い'), { code: 'CONVERSATION_ENTRY_CHANGED' });
  const branch = createConversationBranch(conversation, 2, 'branch-1', '2026-12-06T00:03:00Z');
  assert.throws(() => deleteConversationEntry(branch, 2, 'user_query', '次'));
});

test('取り込んだ回答候補は本文と選択IDだけを変更し、不正な選択を拒否する', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'assistant_report', imported: true, body: 'First', timestamp: '2026-12-06T00:00:00Z',
      active_candidate_id: 'first', response_candidates: [
        { id: 'first', response_text: 'First' }, { id: 'second', response_text: 'Second' },
      ] },
    { entry_id: queryId, kind: 'user_query', body: 'Next', timestamp: '2026-12-06T00:01:00Z' },
  ] };
  const updated = selectImportedConversationCandidate(conversation, 0, entryId, 'First', 'second');
  assert.equal(updated.entries[0].body, 'Second');
  assert.equal(updated.entries[0].active_candidate_id, 'second');
  assert.deepEqual(updated.entries[1], conversation.entries[1]);
  assert.equal(conversation.entries[0].body, 'First');
  const exported = JSON.parse(exportConversation({ session: { id: 'session-a', title: 'Demo' },
    conversation: updated, format: 'json' }));
  assert.equal(exported.conversation.entries[0].body, 'Second');
  assert.equal(exported.conversation.entries[0].active_candidate_id, 'second');
  assert.throws(() => selectImportedConversationCandidate(conversation, 0, entryId, 'stale', 'second'));
  assert.throws(() => selectImportedConversationCandidate(conversation, 0, entryId, 'First', 'missing'));
  const local = structuredClone(conversation);
  local.entries[0].imported = false;
  assert.throws(() => selectImportedConversationCandidate(local, 0, entryId, 'First', 'second'));
});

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
    { operation: 'response_refinement', protocol: 'koboldcpp', model_id: '', elapsed_ms: 0,
      source_candidate_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
    '2026-12-06T00:02:00Z', () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  const request = updated.entries[0];
  assert.equal(request.response_candidates.length, 2);
  assert.equal(request.active_candidate_id, 'bbbbbbbbbbbb4bbb8bbbbbbbbbbbbbbb');
  assert.equal(request.turn_status, 'completed');
  assert.deepEqual(request.response_candidates[0].generation_metadata, { task: 'workflow' });
  assert.deepEqual(request.response_candidates[1].generation_metadata, {
    operation: 'response_refinement', protocol: 'koboldcpp', model_id: '', elapsed_ms: 0,
    source_candidate_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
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

test('bounds persisted candidate elapsed time to a safe integer no longer than seven days', () => {
  const candidate = { id: 'a'.repeat(32), response_text: 'answer', generation_metadata: { elapsed_ms: 604_800_000 } };
  const conversation = { artifact_type: 'conversation', entries: [{ kind: 'user_query', body: 'request', timestamp: '2026-12-06T00:00:00Z',
    response_candidates: [candidate], active_candidate_id: candidate.id }] };
  assert.equal(validateConversation(conversation).entries[0].response_candidates[0].generation_metadata.elapsed_ms, 604_800_000);
  for (const elapsed_ms of [-1, 604_800_001, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validateConversation({ ...conversation, entries: [{ ...conversation.entries[0],
      response_candidates: [{ ...candidate, generation_metadata: { elapsed_ms } }] }] }), /generation metadata/u);
  }
});

test('validates every persisted response refinement and model comparison metadata field', () => {
  const base = { artifact_type: 'conversation', entries: [{ kind: 'user_query', body: 'request',
    timestamp: '2026-12-06T00:00:00Z', response_candidates: [{ id: 'a'.repeat(32), response_text: 'answer',
      generation_metadata: { operation: 'response_refinement', protocol: 'koboldcpp', model_id: 'local-model',
        elapsed_ms: 12, source_candidate_id: 'b'.repeat(32) } }], active_candidate_id: 'a'.repeat(32) }] };
  const refined = validateConversation(base);
  assert.deepEqual(refined.entries[0].response_candidates[0].generation_metadata, base.entries[0].response_candidates[0].generation_metadata);
  const comparison = { operation: 'model_comparison', profile_id: 'local-b', profile_name: 'Local B',
    protocol: 'openai-chat-completions', model_id: '', elapsed_ms: 604_800_000, prompt_sha256: 'c'.repeat(64),
    source_candidate_id: 'b'.repeat(32) };
  assert.deepEqual(validateConversation({ ...base, entries: [{ ...base.entries[0], response_candidates: [
    { id: 'a'.repeat(32), response_text: 'answer', generation_metadata: comparison }], active_candidate_id: 'a'.repeat(32) }] })
    .entries[0].response_candidates[0].generation_metadata, comparison);
  const invalidRefinement = [
    { protocol: 'remote-api' }, { model_id: 42 }, { model_id: 'm'.repeat(513) },
    { source_candidate_id: 'invalid-id' }, { elapsed_ms: -1 }, { elapsed_ms: null },
  ];
  for (const override of invalidRefinement) {
    const metadata = { ...base.entries[0].response_candidates[0].generation_metadata, ...override };
    assert.throws(() => validateConversation({ ...base, entries: [{ ...base.entries[0], response_candidates: [
      { id: 'a'.repeat(32), response_text: 'answer', generation_metadata: metadata }], active_candidate_id: 'a'.repeat(32) }] }), /generation metadata/u);
  }
  const invalidComparison = [
    { profile_id: '' }, { profile_id: 'p'.repeat(129) }, { profile_name: '' }, { profile_name: 'n'.repeat(257) },
    { protocol: 'unsupported' }, { model_id: null }, { model_id: 'm'.repeat(513) },
    { elapsed_ms: 604_800_001 }, { prompt_sha256: 'bad' }, { source_candidate_id: 'invalid-id' },
  ];
  for (const override of invalidComparison) {
    const metadata = { ...comparison, ...override };
    assert.throws(() => validateConversation({ ...base, entries: [{ ...base.entries[0], response_candidates: [
      { id: 'a'.repeat(32), response_text: 'answer', generation_metadata: metadata }], active_candidate_id: 'a'.repeat(32) }] }), /generation metadata/u);
  }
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

test('分岐の親と分岐元IDが実際の依頼に一致しない会話を拒否する', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'Request', timestamp: '2026-12-06T00:00:00Z' },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: 'Answer', timestamp: '2026-12-06T00:01:00Z' },
  ] };
  const branch = createConversationBranch(conversation, 0, 'branch', '2026-12-06T00:02:00Z');
  for (const change of [{ fork_entry_id: queryId }, { fork_entry_index: 1 }, { parent_branch_id: 'branch' },
    { branch_id: 123 }, { created_at: 'invalid' }]) {
    assert.throws(() => validateConversation({ ...branch, ...change }), { code: 'CONVERSATION_INVALID' });
  }
  assert.throws(() => validateConversation({ ...conversation, entries: [conversation.entries[0], conversation.entries[0]] }),
    { code: 'CONVERSATION_INVALID' });
  assert.throws(() => validateConversation({ ...conversation, entries: [{ ...conversation.entries[0], parent_entry_id: queryId }] }),
    { code: 'CONVERSATION_INVALID' });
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

test('retains extensible entry kinds and unknown properties through persisted JSON round trips', () => {
  const conversation = {
    artifact_type: 'conversation',
    provider_extension: { version: 3, labels: ['alpha', 'beta'] },
    entries: [{ entry_id: entryId, kind: 'plugin.audit-event', body: 'Imported event', timestamp: '2026-12-06T00:00:00Z',
      provider_extension: { severity: 'notice', source: { id: 'connector-a' } }, future_flag: true }],
  };

  const firstValidation = validateConversation(conversation);
  const persistedAndReloaded = JSON.parse(JSON.stringify(firstValidation));

  assert.deepEqual(validateConversation(persistedAndReloaded), {
    schema_version: 1,
    artifact_type: 'conversation',
    provider_extension: { version: 3, labels: ['alpha', 'beta'] },
    entries: [{ entry_id: entryId, kind: 'plugin.audit-event', body: 'Imported event', timestamp: '2026-12-06T00:00:00Z',
      provider_extension: { severity: 'notice', source: { id: 'connector-a' } }, future_flag: true }],
  });
  assert.deepEqual(conversation.provider_extension.labels, ['alpha', 'beta']);
});

test('migrates versionless conversations and rejects unsupported versions or malformed entry collections', () => {
  const versionless = { artifact_type: 'conversation', entries: [] };
  assert.deepEqual(validateConversation(versionless), { schema_version: 1, artifact_type: 'conversation', entries: [] });
  assert.throws(() => validateConversation({ ...versionless, schema_version: 2 }), { code: 'CONVERSATION_INVALID' });
  assert.throws(() => validateConversation({ ...versionless, entries: {} }), { code: 'CONVERSATION_INVALID' });
  assert.throws(() => validateConversation({ artifact_type: 'conversation', entries: [null] }), { code: 'CONVERSATION_INVALID' });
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
  assert.throws(() => createRequestConversation(null, null, '2026-12-06T00:00:00Z'), /string/i);
  assert.throws(() => createRequestConversation(null, 'bad\u0001input', '2026-12-06T00:00:00Z'), /control/i);
  assert.throws(() => createRequestConversation(null, 'valid', 'not a timestamp'), /timestamp/i);
});

test('空の依頼は回答生成用の識別子を持ち、本文を空のまま保存する', () => {
  const conversation = createRequestConversation(null, '', '2026-12-06T00:00:00Z', { createId: () => entryId });
  assert.equal(conversation.entries[0].body, '');
  assert.equal(conversation.entries[0].turn_status, 'running');
});

test('再生成では選択中を含むすべての回答候補を保持する', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: '依頼', timestamp: '2026-12-06T00:00:00Z',
      response_candidates: [{ id: 'other' }, { id: 'selected' }], active_candidate_id: 'selected' },
    { entry_id: queryId, kind: 'assistant_report', body: '回答', timestamp: '2026-12-06T00:00:00Z', parent_entry_id: entryId },
  ] };
  const updated = createRequestConversation(conversation, '依頼', '2026-12-06T00:01:00Z',
    { replaceLatest: true, replaceCandidateId: 'selected' });
  assert.deepEqual(updated.entries[0].response_candidates, [{ id: 'other' }, { id: 'selected' }]);
  assert.equal(updated.entries[0].active_candidate_id, 'selected');
  assert.equal(conversation.entries[0].active_candidate_id, 'selected');
});

test('旧回答の再生成では既存候補を移し、snapshotのない候補を安全に切り替える', () => {
  const timestamp = '2026-12-06T00:00:00Z';
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: '依頼', timestamp, turn_status: 'completed' },
    { entry_id: queryId, kind: 'assistant_report', parent_entry_id: entryId, body: '二番', timestamp,
      response_candidates: [{ id: 'one', response_text: '一番' }, { id: 'two', response_text: '二番' }], active_candidate_id: 'two' },
  ] };
  const running = createRequestConversation(conversation, '依頼', timestamp, { replaceLatest: true, preserveLegacyAnswer: true });
  assert.deepEqual(running.entries[0].response_candidates, conversation.entries[1].response_candidates);
  assert.equal(running.entries[0].active_candidate_id, 'two');
  const selected = selectUncapturedConversationCandidate(conversationWithCandidates(conversation), 0, entryId, 'one');
  assert.equal(selected.entries[1].body, '一番');
  assert.equal(selected.entries[0].active_candidate_id, 'one');
  assert.throws(() => selectUncapturedConversationCandidate(conversationWithCandidates(conversation), 0, entryId, 'missing'));
});

test('親IDのない旧回答も依頼の範囲内で候補を切り替える', () => {
  const timestamp = '2026-12-06T00:00:00Z';
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: '依頼', timestamp, turn_status: 'completed',
      response_candidates: [{ id: 'one', response_text: '一番' }, { id: 'two', response_text: '二番' }], active_candidate_id: 'two' },
    { entry_id: queryId, kind: 'assistant_report', body: '二番', timestamp },
  ] };
  const selected = selectUncapturedConversationCandidate(conversation, 0, entryId, 'one');
  assert.equal(selected.entries[0].active_candidate_id, 'one');
  assert.equal(selected.entries[1].body, '一番');
  assert.equal(conversation.entries[1].body, '二番');
  const mismatched = structuredClone(conversation);
  mismatched.entries.unshift({ entry_id: 'other', kind: 'user_query', body: '別の依頼', timestamp });
  mismatched.entries[2].parent_entry_id = 'other';
  assert.throws(() => selectUncapturedConversationCandidate(mismatched, 1, entryId, 'one'));
});

function conversationWithCandidates(conversation) {
  const copy = structuredClone(conversation);
  copy.entries[0].response_candidates = copy.entries[1].response_candidates;
  copy.entries[0].active_candidate_id = copy.entries[1].active_candidate_id;
  return copy;
}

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

test('edits a user query only when the saved body still matches and preserves the rest of the turn', () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: 'Original request', timestamp: '2026-12-06T00:00:00Z',
      turn_status: 'completed', included_in_context: false, attachments: ['image.png'],
      response_candidates: [{ id: 'candidate-a', response_text: 'Answer' }] },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: 'Report', timestamp: '2026-12-06T00:01:00Z' },
  ] };
  const updated = setConversationUserQuery(conversation, 0, 'Original request', 'Corrected request');
  assert.equal(updated.entries[0].body, 'Corrected request');
  assert.equal(updated.entries[0].timestamp, conversation.entries[0].timestamp);
  assert.equal(updated.entries[0].turn_status, 'completed');
  assert.equal(updated.entries[0].included_in_context, false);
  assert.deepEqual(updated.entries[0].attachments, ['image.png']);
  assert.deepEqual(updated.entries[0].response_candidates, conversation.entries[0].response_candidates);
  assert.equal(updated.entries[1].body, 'Report');
  assert.equal(conversation.entries[0].body, 'Original request');
  assert.throws(() => setConversationUserQuery(conversation, 0, 'Changed elsewhere', 'Corrected request'),
    { code: 'CONVERSATION_ENTRY_CHANGED' });
  assert.throws(() => setConversationUserQuery(conversation, 1, 'Report', 'Corrected request'), /not a user query/i);
  assert.throws(() => setConversationUserQuery(conversation, 0, 'Original request', ' \n '), /empty/i);
  assert.throws(() => setConversationUserQuery(conversation, 0, 'Original request', 'bad\u0001text'), /control/i);
});

test('復旧理由は許可された分類だけ保存し再実行時に消去する', () => {
  const conversation = { artifact_type: 'conversation', entries: [{ kind: 'user_query', body: 'request',
    timestamp: '2026-01-01T00:00:00Z', turn_status: 'running' }] };
  const failed = setConversationTurnStatus(conversation, 0, 'failed', { expectedStatus: 'running', recoveryReason: 'validation' });
  assert.equal(failed.entries[0].recovery_reason, 'validation');
  assert.equal(setConversationTurnStatus(failed, 0, 'running').entries[0].recovery_reason, undefined);
  assert.throws(() => setConversationTurnStatus(conversation, 0, 'failed', { recoveryReason: 'private error text' }), /reason/i);
});

test('復旧記録は制限された形式だけ保存し再実行時に消去する', () => {
  const conversation = { artifact_type: 'conversation', entries: [{ kind: 'user_query', body: 'request',
    timestamp: '2026-01-01T00:00:00Z', turn_status: 'running' }] };
  const evidence = { operations: [{ path: 'a.md', action: 'modify' }], omitted: 0, verification: 'unconfirmed' };
  const failed = setConversationTurnStatus(conversation, 0, 'failed', { recoveryEvidence: evidence });
  assert.deepEqual(failed.entries[0].recovery_evidence, evidence);
  assert.equal(setConversationTurnStatus(failed, 0, 'running').entries[0].recovery_evidence, undefined);
  assert.throws(() => setConversationTurnStatus(conversation, 0, 'failed', {
    recoveryEvidence: { ...evidence, operations: [{ path: '../private', action: 'modify' }] },
  }), /evidence/u);
});

test('最後の回答候補の削除は切替後の対象候補だけを除去する', () => {
  const conversation = { artifact_type: 'conversation', entries: [
    { entry_id: entryId, kind: 'user_query', body: '依頼', timestamp: '2026-12-06T00:00:00Z',
      turn_status: 'completed', active_candidate_id: 'second', response_candidates: [
        { id: 'first', response_text: '最初' }, { id: 'second', response_text: '二番目' },
        { id: 'third', response_text: '三番目' },
      ] },
    { entry_id: queryId, parent_entry_id: entryId, kind: 'assistant_report', body: '二番目', timestamp: '2026-12-06T00:01:00Z' },
  ] };
  assert.throws(() => deleteInactiveConversationCandidate(conversation, 1, '二番目', 'second'));
  const switched = structuredClone(conversation);
  switched.entries[0].active_candidate_id = 'first';
  switched.entries[1].body = '最初';
  const updated = deleteInactiveConversationCandidate(switched, 1, '二番目', 'second');
  assert.deepEqual(updated.entries[0].response_candidates.map(candidate => candidate.id), ['first', 'third']);
  assert.equal(updated.entries[1].body, '最初');
  assert.equal(switched.entries[0].response_candidates.length, 3);
  assert.throws(() => deleteInactiveConversationCandidate(switched, 1, '変更済み', 'second'));
});
