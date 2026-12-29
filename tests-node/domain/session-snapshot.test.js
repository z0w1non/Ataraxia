import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSessionTurnSnapshotManifest as createManifest,
  validateSessionTurnSnapshotManifest as validateManifest,
  matchesSessionTurnSnapshotReference } from '../../src/domain/session-snapshot.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

const digest = hashUtf8Sha256;
const createSessionTurnSnapshotManifest = (input) => createManifest({ ...input, hashText: hashUtf8Sha256 });
const validateSessionTurnSnapshotManifest = (manifest, queryBody) => validateManifest(manifest, queryBody, { hashText: hashUtf8Sha256 });
test('snapshot参照は取得結果のmanifestに格納されたrevisionと照合する', () => {
  const snapshot = { manifest_name: 'snapshot-completed-20261215-0123456789abcdef0123456789abcdef.json',
    manifest: { snapshot_revision: 3 } };
  assert.equal(matchesSessionTurnSnapshotReference(snapshot, snapshot.manifest_name, 3), true);
  assert.equal(matchesSessionTurnSnapshotReference(snapshot, snapshot.manifest_name, 2), false);
  assert.equal(matchesSessionTurnSnapshotReference({ manifest_name: snapshot.manifest_name }, snapshot.manifest_name, 3), false);
  assert.equal(matchesSessionTurnSnapshotReference(null, snapshot.manifest_name, 3), false);
});
const base = () => ({
  sessionId: 'session-1', stage: 'base', queryBody: 'request', queryEntryIndex: 2,
  snapshotRevision: 1, capturedAt: '2026-12-06T10:00:00.000Z', taskSha256: 'a'.repeat(64),
  stateSha256: null, conversationSha256: null, checkpointName: '',
  sessionMetadata: { common_prompt: 'Session prompt', prompt_components: [{ id: 'p', content: 'one' }], active_agent_profile_id: 'agent-a', agent_profile_snapshot: { instructions: 'keep' } },
  projectMetadata: { common_prompt: 'Project prompt', prompt_components: [{ id: 'project-p', content: 'two' }], default_agent_profile_id: 'project-agent', default_agent_profile_snapshot: { instructions: 'project' } },
  generationMetadata: null, responseCandidateId: '', responseText: '', roleText: '',
  workspaceFiles: [{ relative_path: 'a.txt', sha256: digest('one'), byte_length: 3 }],
});

test('creates a stable base snapshot manifest with copied prompt/profile contracts and sorted files', () => {
  const input = base();
  input.workspaceFiles.push({ relative_path: 'nested/b.txt', sha256: digest('two'), byte_length: 3 });
  const manifest = createSessionTurnSnapshotManifest(input);
  input.sessionMetadata.prompt_components[0].content = 'mutated';

  assert.deepEqual(manifest, {
    schema_version: 1, artifact_type: 'session_turn_snapshot', snapshot_stage: 'base',
    session_id: 'session-1', query_entry_index: 2, snapshot_revision: 1,
    query_sha256: digest('request'), captured_at: '2026-12-06T10:00:00.000Z',
    task_sha256: 'a'.repeat(64), state_sha256: null, conversation_sha256: null,
    checkpoint_name: '', project_common_prompt: 'Project prompt', session_common_prompt: 'Session prompt',
    project_prompt_components: [{ id: 'project-p', content: 'two' }], session_prompt_components: [{ id: 'p', content: 'one' }],
    active_agent_profile_id: 'agent-a', agent_profile_snapshot: { instructions: 'keep' },
    active_parameter_preset_id: null, parameter_preset_snapshot: null,
    project_agent_profile_id: 'project-agent', project_agent_profile_snapshot: { instructions: 'project' },
    generation_metadata: null, response_candidate_id: '', response_text: '', role_text: '',
    knowledge_evidence_query_sha256: null, knowledge_evidence_snapshot: [],
    workspace_files: [
      { path: 'a.txt', sha256: digest('one'), byte_length: 3 },
      { path: 'nested/b.txt', sha256: digest('two'), byte_length: 3 },
    ],
  });
});

test('retains the selected per-session parameter preset and its effective values through manifest validation', () => {
  const input = base();
  input.sessionMetadata.active_parameter_preset_id = 'user:creative';
  input.sessionMetadata.parameter_preset_snapshot = {
    id: 'user:creative', name: 'Creative',
    request_parameters: { context_size: 8192, max_tokens: 2048, temperature: 0.65, top_p: 0.9 },
  };

  const manifest = createSessionTurnSnapshotManifest(input);
  const restored = validateSessionTurnSnapshotManifest(manifest, input.queryBody);

  assert.equal(restored.active_parameter_preset_id, 'user:creative');
  assert.deepEqual(restored.parameter_preset_snapshot, input.sessionMetadata.parameter_preset_snapshot);
  assert.deepEqual(restored.parameter_preset_snapshot.request_parameters,
    { context_size: 8192, max_tokens: 2048, temperature: 0.65, top_p: 0.9 });
});

test('preserves session RAG overrides in snapshots without changing legacy manifests', () => {
  const input = base();
  assert.equal(Object.hasOwn(createSessionTurnSnapshotManifest(input), 'session_rag_settings'), false);
  input.sessionMetadata.rag_settings = { reference_enabled: false, reference_max_results: 3 };
  const manifest = createSessionTurnSnapshotManifest(input);
  assert.deepEqual(validateSessionTurnSnapshotManifest(manifest, input.queryBody).session_rag_settings,
    input.sessionMetadata.rag_settings);
});

test('requires state and candidate text for completed snapshots and a saved conversation for checkpoints', () => {
  assert.throws(() => createSessionTurnSnapshotManifest({ ...base(), stage: 'completed' }), /state blob/i);
  assert.throws(() => createSessionTurnSnapshotManifest({ ...base(), stage: 'checkpoint', checkpointName: 'Before release' }), /conversation blob/i);

  const completed = createSessionTurnSnapshotManifest({
    ...base(), stage: 'completed', stateSha256: 'b'.repeat(64), responseCandidateId: 'c'.repeat(32),
    responseText: 'final answer', roleText: 'summary', generationMetadata: { model_id: 'local-a', elapsed_ms: 12 },
  });
  assert.equal(completed.response_candidate_id, 'c'.repeat(32));
  assert.equal(completed.response_text, 'final answer');
  assert.deepEqual(completed.generation_metadata, { model_id: 'local-a', elapsed_ms: 12 });
  for (const elapsed_ms of [-1, 604_800_001, 1.2]) {
    assert.throws(() => createSessionTurnSnapshotManifest({
      ...base(), stage: 'completed', stateSha256: 'b'.repeat(64), responseCandidateId: 'c'.repeat(32),
      responseText: 'final answer', generationMetadata: { elapsed_ms },
    }), /elapsed_ms/u);
  }

  const checkpoint = createSessionTurnSnapshotManifest({ ...base(), stage: 'checkpoint', checkpointName: 'Before release', conversationSha256: 'd'.repeat(64) });
  assert.equal(checkpoint.checkpoint_name, 'Before release');
  assert.equal(checkpoint.conversation_sha256, 'd'.repeat(64));
});

test('bounds elapsed generation metadata persisted in completed snapshots', () => {
  const completedInput = {
    ...base(), stage: 'completed', stateSha256: 'b'.repeat(64), responseCandidateId: 'c'.repeat(32),
    responseText: 'final answer', generationMetadata: { elapsed_ms: 604_800_000 },
  };
  assert.equal(createSessionTurnSnapshotManifest(completedInput).generation_metadata.elapsed_ms, 604_800_000);
  for (const elapsed_ms of [-1, 604_800_001, 1.2]) {
    assert.throws(() => createSessionTurnSnapshotManifest({ ...completedInput, generationMetadata: { elapsed_ms } }), /elapsed_ms/u);
  }
});

test('rejects invalid manifest identity, stage, request, hashes, workspace paths and duplicate paths', () => {
  for (const changes of [
    { sessionId: '../session' }, { stage: 'unknown' }, { queryBody: null }, { queryEntryIndex: -1 },
    { snapshotRevision: 0 }, { capturedAt: 'not-a-date' }, { taskSha256: 'bad' },
    { workspaceFiles: [{ relative_path: '../escape', sha256: 'a'.repeat(64), byte_length: 1 }] },
    { workspaceFiles: [
      { relative_path: 'same.txt', sha256: 'a'.repeat(64), byte_length: 1 },
      { relative_path: 'SAME.TXT', sha256: 'b'.repeat(64), byte_length: 1 },
    ] },
  ]) assert.throws(() => createSessionTurnSnapshotManifest({ ...base(), ...changes }));
});

test('空の依頼もハッシュで照合できる', () => {
  const manifest = createSessionTurnSnapshotManifest({ ...base(), queryBody: '' });
  assert.deepEqual(validateSessionTurnSnapshotManifest(manifest, ''), manifest);
  assert.throws(() => validateSessionTurnSnapshotManifest(manifest, 'changed'));
});

test('enforces workspace file count and byte totals before returning a manifest', () => {
  const entries = Array.from({ length: 10_001 }, (_, index) => ({
    relative_path: `f${index}`, sha256: 'a'.repeat(64), byte_length: 0,
  }));
  assert.throws(() => createSessionTurnSnapshotManifest({ ...base(), workspaceFiles: entries }), /file limit/i);
  assert.throws(() => createSessionTurnSnapshotManifest({
    ...base(), workspaceFiles: [{ relative_path: 'large', sha256: 'b'.repeat(64), byte_length: 536_870_913 }],
  }), /size limit/i);
});

test('validates a saved manifest against its request text and rejects altered references', () => {
  const manifest = createSessionTurnSnapshotManifest(base());
  assert.deepEqual(validateSessionTurnSnapshotManifest(manifest, 'request'), manifest);
  assert.throws(() => validateSessionTurnSnapshotManifest(manifest, 'different request'), /manifest/i);
  assert.throws(() => validateSessionTurnSnapshotManifest({ ...manifest, query_sha256: 'f'.repeat(64) }, 'request'), /manifest/i);
  assert.deepEqual(validateManifest(manifest, 'edited request', { hashText: hashUtf8Sha256, allowHistoricalQuery: true }), manifest);
  assert.throws(() => validateManifest({ ...manifest, query_sha256: 'bad' }, 'edited request',
    { hashText: hashUtf8Sha256, allowHistoricalQuery: true }));
});

test('Session snapshot Domain requires SHA-256 port and has no Node crypto or Buffer dependency', () => {
  const input = base();
  assert.throws(() => createManifest(input), /SHA-256 port/u);
  assert.throws(() => createManifest({ ...input, hashText: () => 'bad' }), /invalid digest/u);
  const source = readFileSync(new URL('../../src/domain/session-snapshot.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto|\bBuffer\b/u);
});
