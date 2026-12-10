import test from 'node:test';
import assert from 'node:assert/strict';
import { createKnowledgeNoteRetrievalApplication } from '../../src/application/knowledge-note-retrieval-application.js';

const catalog = { schema_version: 1, scan_depth: 2, recursive_scan_enabled: false, max_recursion_steps: 2,
  notes: [{ id: 'alpha', title: 'Alpha', content: 'Useful facts', source: 'fixture', keywords: ['request'],
    secondary_keywords: [], regex_keywords: [], secondary_regex_keywords: [], selective_logic: 'and_any', enabled: true }] };

function setup(overrides = {}) {
  const writes = [];
  const app = createKnowledgeNoteRetrievalApplication({
    getCatalog: async () => catalog,
    getConversation: async () => ({ entries: [{ kind: 'user_query', body: 'previous request' },
      { kind: 'assistant_report', body: 'must not scan' }, { kind: 'user_query', body: 'current request' }] }),
    getSessionMetadata: async () => ({}),
    saveEvidence: async (projectName, sessionId, evidence) => writes.push({ projectName, sessionId, evidence }),
    hashText: () => 'stable-hash',
    ...overrides,
  });
  return { app, writes };
}

test('retrieves project notes from current and recent included user requests and persists the evidence snapshot', async () => {
  const { app, writes } = setup();
  const evidence = await app.getEvidenceForRole({ projectName: 'Research', sessionId: 'session-a', request: 'new request' });
  assert.deepEqual(evidence.map((entry) => entry.id), ['alpha']);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].projectName, 'Research');
  assert.equal(writes[0].sessionId, 'session-a');
  assert.equal(writes[0].evidence.knowledge_evidence_snapshot[0].content, 'Useful facts');
  assert.equal(writes[0].evidence.knowledge_evidence_query_sha256, 'stable-hash');
});

test('reuses a matching saved evidence snapshot without reading or saving a new catalog result', async () => {
  const saved = { knowledge_evidence_query_sha256: 'stable-hash', knowledge_evidence_snapshot: [
    { id: 'saved', title: 'Saved', content: 'Pinned fact', source: 'snapshot', matched_keywords: ['request'],
      activation_depth: 0, triggered_by_note_ids: [] },
  ] };
  let catalogReads = 0;
  const { app, writes } = setup({ getSessionMetadata: async () => saved,
    getCatalog: async () => { catalogReads += 1; return catalog; } });
  assert.deepEqual(await app.getEvidenceForRole({ projectName: 'Research', sessionId: 'session-a', request: 'new request' }),
    saved.knowledge_evidence_snapshot);
  assert.equal(catalogReads, 1);
  assert.equal(writes.length, 0);
});

test('does not persist incomplete evidence when catalog or search fails', async () => {
  const { app, writes } = setup({ getCatalog: async () => { throw Object.assign(new Error('broken'), { code: 'CATALOG_INVALID' }); } });
  await assert.rejects(app.getEvidenceForRole({ projectName: 'Research', sessionId: 'session-a', request: 'new request' }), { code: 'CATALOG_INVALID' });
  assert.equal(writes.length, 0);
});
