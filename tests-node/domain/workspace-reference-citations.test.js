import test from 'node:test';
import assert from 'node:assert/strict';
import { hashUtf8Sha256 as hash } from '../../src/platform/node-sha256.js';
import { identifyWorkspaceReferences, getWorkspaceCitationCatalog, resolveWorkspaceCitations } from '../../src/domain/workspace-reference-citations.js';

const reference = { path: 'docs/guide.md', line_start: 2, line_end: 4, source_sha256: hash('source'),
  content_sha256: hash('excerpt'), content: 'excerpt', matched_terms: ['excerpt'], retrieval_mode: 'bm25' };

test('pins citations to source versions and resolves only evidence supplied in the current workflow', () => {
  const [identified] = identifyWorkspaceReferences([reference], hash);
  const [changed] = identifyWorkspaceReferences([{ ...reference, source_sha256: hash('changed') }], hash);
  assert.notEqual(identified.reference_id, changed.reference_id);
  const catalog = getWorkspaceCitationCatalog([{ role: 'core', status: 'complete' },
    { role: 'researcher', status: 'complete', workspace_reference_evidence: [identified] },
    { role: 'executor', status: 'failed', workspace_reference_evidence: [changed] }]);
  assert.equal(catalog.length, 1);
  assert.equal(Object.hasOwn(catalog[0], 'content'), false);
  const response = resolveWorkspaceCitations(`Finding [ref:${identified.reference_id}]`, catalog);
  assert.ok(response.includes('docs/guide.md:2-4'));
  assert.ok(response.includes(reference.source_sha256));
  assert.throws(() => resolveWorkspaceCitations(`[ref:${changed.reference_id}]`, catalog), { code: 'REPORTER_REFERENCE_MISMATCH' });
  assert.throws(() => resolveWorkspaceCitations('[ref:invalid]', catalog), { code: 'REPORTER_REFERENCE_MISMATCH' });
  assert.equal(resolveWorkspaceCitations('No citation needed.', catalog), 'No citation needed.');
});

test('discards evidence preceding a new Core run and rejects unsafe provenance', () => {
  const [identified] = identifyWorkspaceReferences([reference], hash);
  assert.deepEqual(getWorkspaceCitationCatalog([{ role: 'researcher', status: 'complete',
    workspace_reference_evidence: [identified] }, { role: 'core', status: 'complete' }]), []);
  assert.throws(() => identifyWorkspaceReferences([{ ...reference, path: '../secret' }], hash));
});
