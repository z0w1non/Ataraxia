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

test('selects only the latest imported report without restoring task state', async () => {
  const current = structuredClone(conversation);
  current.entries.push({ kind: 'assistant_report', imported: true, entry_id: 'imported-report',
    body: 'First', active_candidate_id: 'first', response_candidates: [
      { id: 'first', response_text: 'First' }, { id: 'second', response_text: 'Second' },
    ] });
  const writes = [];
  const restores = [];
  const app = createResponseCandidateSelectionApplication({
    getConversation: async () => current,
    resolveSessionPath: async () => { throw new Error('No snapshot path should be resolved'); },
    restoreTurnSnapshot: async (value) => { restores.push(value); },
    selectImportedCandidate: async (...args) => { writes.push(args); },
  });
  assert.deepEqual(await app.select({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 1,
    requestId: 'imported-report', candidateId: 'second' }),
  { status: 'selected', candidateId: 'second', snapshot_stage: null });
  assert.deepEqual(writes, [['Sample', 'session-a', 1, 'imported-report', 'First', 'second']]);
  assert.deepEqual(restores, []);
  await assert.rejects(app.select({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 1,
    requestId: 'imported-report', candidateId: 'unknown' }), /does not exist/u);
  assert.equal(writes.length, 1);
  current.entries.push({ kind: 'user_query', entry_id: 'later' });
  await assert.rejects(app.select({ projectName: 'Sample', sessionId: 'session-a', entryIndex: 1,
    requestId: 'imported-report', candidateId: 'second' }), /no longer current/u);
  assert.equal(writes.length, 1);
});
