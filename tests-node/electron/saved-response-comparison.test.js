import test from 'node:test';
import assert from 'node:assert/strict';
import { getSavedResponseComparison } from '../../src/electron/saved-response-comparison.js';

const candidate = (id, extra = {}) => ({ id, response_text: `Answer ${id}`, manifest: `${id}.json`, snapshot_revision: 1, ...extra });
const query = (extra = {}) => ({ kind: 'user_query', entry_id: 'q', turn_status: 'completed', active_candidate_id: 'a',
  response_candidates: [candidate('a'), candidate('b'), candidate('c')], ...extra });

test('saved response comparison exposes only current eligible candidates and keeps the active answer fixed', () => {
  const conversation = { entries: [query()] };
  const comparison = getSavedResponseComparison(conversation, 0);
  assert.equal(comparison.active.id, 'a');
  assert.deepEqual(comparison.alternatives.map(({ id }) => id), ['b', 'c']);
  assert.equal(getSavedResponseComparison({ entries: [query(), query({ entry_id: 'next' })] }, 0), null);
  assert.equal(getSavedResponseComparison({ entries: [query({ turn_status: 'running' })] }, 0), null);
  assert.equal(getSavedResponseComparison({ entries: [query({ response_candidates: [candidate('a'), candidate('b', { manifest: '' })] })] }, 0), null);
  assert.equal(getSavedResponseComparison({ entries: [query({ response_candidates: [candidate('a'), candidate('a')] })] }, 0), null);
  assert.equal(conversation.entries[0].active_candidate_id, 'a');
});

test('imported responses can be compared without workspace snapshots', () => {
  const entry = { kind: 'assistant_report', imported: true, entry_id: 'a1', active_candidate_id: 'a',
    response_candidates: [candidate('a', { manifest: '' }), candidate('b', { manifest: '' })] };
  assert.deepEqual(getSavedResponseComparison({ entries: [entry] }, 0).alternatives.map(({ id }) => id), ['b']);
});
