import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelComparisonApplication } from '../../src/application/model-comparison-application.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

const profiles = [
  { id: 'local-a', name: 'Local A', host: '127.0.0.1', port: 5001, protocol: 'koboldcpp', model_id: '' },
  { id: 'local-b', name: 'Local B', host: 'localhost', port: 5002, protocol: 'openai-chat-completions', model_id: 'model-b' },
  { id: 'unselected', name: 'Local C', host: '127.0.0.1', port: 5003, protocol: 'koboldcpp', model_id: '' },
];
const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
  { kind: 'user_query', entry_id: 'request-a', body: 'Request', turn_status: 'completed', active_candidate_id: 'candidate-a',
    response_candidates: [{ id: 'candidate-a', response_text: 'Verified answer' }] },
] };

function createApp({ runProfile, current = conversation } = {}) {
  return createModelComparisonApplication({
    hashText: hashUtf8Sha256,
    getConversation: async () => structuredClone(current),
    getSettings: async () => ({ connection_profiles: profiles, active_connection_profile_id: 'local-a',
      request_parameters: { max_tokens: 512 }, thinking_enabled: true }),
    runProfile, now: (() => { let time = 0; return () => ++time; })(),
  });
}

test('Model comparison Application requires the hash Port before accepting requests', () => {
  assert.throws(() => createModelComparisonApplication({ getConversation: async () => conversation,
    getSettings: async () => ({ connection_profiles: profiles }), runProfile: async () => ({}) }), /ports/u);
});

test('runs explicitly selected comparison profiles in parallel and preserves partial failures', async () => {
  const started = []; let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const app = createApp({ runProfile: async (profile, request) => {
    started.push(profile.id);
    assert.equal(request.stream, false);
    if (started.length === 2) release();
    await gate;
    if (profile.id === 'local-b') throw new Error('private transport detail');
    return { choices: [{ finish_reason: 'stop', message: { content: 'Alternative answer' } }] };
  } });
  const result = await app.compare({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', requestText: 'Request', sourceCandidateId: 'candidate-a',
    selectedProfileIds: ['local-a', 'local-b'] });
  assert.deepEqual(started, ['local-a', 'local-b']);
  assert.deepEqual(result.candidates.map((item) => item.response_text), ['Alternative answer']);
  assert.equal(result.failures.length, 1);
  assert.doesNotMatch(result.failures[0].error, /private transport detail/u);
  assert.equal(result.prompt_sha256.length, 64);
});

test('rejects a stale, nonlatest, unselected, busy, or malformed source before contacting any profile', async () => {
  let called = false;
  const runProfile = async () => { called = true; return {}; };
  const wrongSource = createApp({ runProfile });
  await assert.rejects(wrongSource.compare({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', requestText: 'Request', sourceCandidateId: 'other', selectedProfileIds: ['local-a', 'local-b'] }), /current/u);
  await assert.rejects(wrongSource.compare({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', requestText: 'Request', sourceCandidateId: 'candidate-a', selectedProfileIds: ['local-a', 'unselected', 'local-b', 'extra', 'fifth'] }), /two to four/u);
  const busy = createModelComparisonApplication({ now: () => 0, getConversation: async () => conversation,
    hashText: hashUtf8Sha256,
    getSettings: async () => ({ connection_profiles: profiles }), runProfile, isSessionBusy: () => true });
  await assert.rejects(busy.compare({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', requestText: 'Request', sourceCandidateId: 'candidate-a', selectedProfileIds: ['local-a', 'local-b'] }), /busy/u);
  assert.equal(called, false);
});

test('discards all generated results when the source candidate changes during parallel requests', async () => {
  let reads = 0;
  const changed = structuredClone(conversation);
  changed.entries[0].response_candidates.push({ id: 'c'.repeat(32), response_text: 'Changed answer' });
  changed.entries[0].active_candidate_id = 'c'.repeat(32);
  const app = createModelComparisonApplication({
    now: () => 0,
    hashText: hashUtf8Sha256,
    getConversation: async () => structuredClone(++reads === 1 ? conversation : changed),
    getSettings: async () => ({ connection_profiles: profiles, active_connection_profile_id: 'local-a',
      request_parameters: {}, thinking_enabled: false }),
    runProfile: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'discard this' } }] }),
  });
  await assert.rejects(app.compare({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', requestText: 'Request', sourceCandidateId: 'candidate-a',
    selectedProfileIds: ['local-a', 'local-b'] }), (error) => error.code === 'MODEL_COMPARISON_SOURCE_STALE');
  assert.equal(reads, 2);
});

test('最終の会話読取り中に取消された比較は保存せず実行枠を解放する', async () => {
  const controller = new AbortController();
  const activeSessionRegistry = new Set();
  let reads = 0, finalized = false, release, reading;
  const entered = new Promise((resolve) => { reading = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const app = createModelComparisonApplication({
    now: () => 0, hashText: hashUtf8Sha256, activeSessionRegistry,
    getConversation: async () => {
      if (++reads === 2) { reading(); await gate; }
      return structuredClone(conversation);
    },
    getSettings: async () => ({ connection_profiles: profiles, active_connection_profile_id: 'local-a' }),
    runProfile: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'Answer' } }] }),
  });
  const pending = app.compare({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', requestText: 'Request', sourceCandidateId: 'candidate-a',
    selectedProfileIds: ['local-a', 'local-b'], signal: controller.signal }, {
    finalize: async () => { finalized = true; },
  });
  await entered;
  controller.abort();
  release();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(finalized, false);
  assert.equal(activeSessionRegistry.size, 0);
});

test('会話または設定の読取り中に取消された比較は後続ポートを呼ばない', async () => {
  for (const stage of ['conversation', 'settings']) {
    const controller = new AbortController();
    const calls = [];
    const registry = new Set();
    const app = createModelComparisonApplication({
      now: () => 0, hashText: hashUtf8Sha256, activeSessionRegistry: registry,
      getConversation: async () => {
        calls.push('conversation');
        if (stage === 'conversation') controller.abort();
        return structuredClone(conversation);
      },
      getSettings: async () => {
        calls.push('settings');
        if (stage === 'settings') controller.abort();
        return { connection_profiles: profiles, active_connection_profile_id: 'local-a' };
      },
      runProfile: async () => { calls.push('profile'); return {}; },
    });
    await assert.rejects(app.compare({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
      requestId: 'request-a', requestText: 'Request', sourceCandidateId: 'candidate-a',
      selectedProfileIds: ['local-a', 'local-b'], signal: controller.signal }), { name: 'AbortError' });
    assert.deepEqual(calls, stage === 'conversation' ? ['conversation'] : ['conversation', 'settings']);
    assert.equal(registry.size, 0);
  }
});
