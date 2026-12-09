import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelComparisonSaveApplication } from '../../src/application/model-comparison-save-application.js';

const snapshot = (candidateId) => ({ manifest_name: 'snapshot-completed-00000000-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json',
  snapshot_revision: 2, candidate_id: candidateId });
const candidate = { profile_id: 'profile-a', profile_name: 'Model A', model_id: 'model-a',
  protocol: 'koboldcpp', response_text: 'Alternative answer', elapsed_ms: 42, prompt_sha256: 'a'.repeat(64) };

test('saves a completed candidate only after its response-specific snapshot exists and preserves the active candidate', async () => {
  const calls = [];
  const application = createModelComparisonSaveApplication({
    compare: async (_input, { finalize }) => finalize({ candidates: [candidate], failures: [], prompt_sha256: 'a'.repeat(64) }),
    createId: () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    captureSnapshot: async (input) => { calls.push(['snapshot', input]); return snapshot(input.responseCandidateId); },
    addCandidate: async (...args) => { calls.push(['candidate', ...args]); return { entries: [] }; },
  });
  const result = await application.compareAndSave({ projectName: 'Research', sessionId: 'session-a',
    entryIndex: 1, requestId: 'request-a', sourceCandidateId: 'source-a', requestText: 'Question',
    selectedProfileIds: ['profile-a', 'profile-b'] });
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].id, 'bbbbbbbbbbbb4bbb8bbbbbbbbbbbbbbb');
  assert.equal(calls[0][0], 'snapshot');
  assert.equal(calls[0][1].responseCandidateId, result.candidates[0].id);
  assert.equal(calls[0][1].responseTextOverride, 'Alternative answer');
  assert.equal(calls[1][0], 'candidate');
  assert.equal(calls[1][7], result.candidates[0].id);
  assert.deepEqual(calls[1][8], { manifest: snapshot(result.candidates[0].id).manifest_name,
    snapshot_revision: snapshot(result.candidates[0].id).snapshot_revision });
});

test('does not append a candidate when its response snapshot cannot be persisted', async () => {
  let appended = false;
  const application = createModelComparisonSaveApplication({
    compare: async (_input, { finalize }) => finalize({ candidates: [candidate], failures: [], prompt_sha256: 'a'.repeat(64) }),
    createId: () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    captureSnapshot: async () => { throw new Error('disk unavailable'); },
    addCandidate: async () => { appended = true; },
  });
  const result = await application.compareAndSave({ projectName: 'Research', sessionId: 'session-a',
    entryIndex: 1, requestId: 'request-a', sourceCandidateId: 'source-a', requestText: 'Question',
    selectedProfileIds: ['profile-a', 'profile-b'] });
  assert.equal(appended, false);
  assert.equal(result.candidates.length, 0);
  assert.equal(result.failures[0].profile_id, 'profile-a');
});

test('aborting while candidate snapshots are prepared prevents every conversation append', async () => {
  const controller = new AbortController();
  let appended = false;
  const application = createModelComparisonSaveApplication({
    compare: async (input, { finalize }) => finalize({ candidates: [candidate], failures: [], prompt_sha256: 'a'.repeat(64) }),
    createId: () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    captureSnapshot: async (input) => { controller.abort(); return snapshot(input.responseCandidateId); },
    addCandidate: async () => { appended = true; },
  });
  await assert.rejects(application.compareAndSave({ projectName: 'Research', sessionId: 'session-a',
    entryIndex: 1, requestId: 'request-a', sourceCandidateId: 'source-a', requestText: 'Question',
    selectedProfileIds: ['profile-a', 'profile-b'], signal: controller.signal }), { name: 'AbortError' });
  assert.equal(appended, false);
});
