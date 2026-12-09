import test from 'node:test';
import assert from 'node:assert/strict';
import { createResponseCandidateSelectionApplication } from '../../src/application/response-candidate-selection-application.js';

const sourceId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const alternateId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const manifest = 'snapshot-completed-00000000-cccccccccccccccccccccccccccccccc.json';
const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
  { kind: 'user_query', entry_id: 'request-a', body: 'Request', turn_status: 'completed', active_candidate_id: sourceId,
    response_candidates: [{ id: sourceId, response_text: 'Original', manifest: 'snapshot-completed-00000000-dddddddddddddddddddddddddddddddd.json', snapshot_revision: 1 },
      { id: alternateId, response_text: 'Alternative', manifest, snapshot_revision: 2 }] },
] };

function setup({ current = conversation, busy = false } = {}) {
  const calls = [];
  const app = createResponseCandidateSelectionApplication({
    getConversation: async () => structuredClone(current),
    resolveSessionPath: async (projectName, sessionId) => `/projects/${projectName}/sessions/${sessionId}`,
    restoreTurnSnapshot: async (input) => { calls.push(input); return { snapshot_stage: input.stage }; },
    isSessionBusy: () => busy,
  });
  return { app, calls };
}

test('selects the requested candidate by restoring its completed snapshot', async () => {
  const { app, calls } = setup();
  const result = await app.select({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', candidateId: alternateId });
  assert.deepEqual(calls, [{ sessionPath: '/projects/Sample/sessions/session-a', queryEntryIndex: 0,
    stage: 'completed', candidateId: alternateId }]);
  assert.deepEqual(result, { status: 'selected', candidateId: alternateId, snapshot_stage: 'completed' });
});

test('rejects missing snapshot, nonlatest request and busy session before restore', async () => {
  const { app, calls } = setup();
  await assert.rejects(app.select({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'wrong-request', candidateId: alternateId }), /no longer current/u);
  const noSnapshot = structuredClone(conversation);
  delete noSnapshot.entries[0].response_candidates[1].manifest;
  const unavailable = setup({ current: noSnapshot });
  await assert.rejects(unavailable.app.select({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', candidateId: alternateId }), /snapshot/u);
  const busy = setup({ busy: true });
  await assert.rejects(busy.app.select({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 0,
    requestId: 'request-a', candidateId: alternateId }), /busy/u);
  assert.equal(calls.length, 0);
  assert.equal(unavailable.calls.length, 0);
  assert.equal(busy.calls.length, 0);
});
