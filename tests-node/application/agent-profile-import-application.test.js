import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentProfileImportApplication } from '../../src/application/agent-profile-import-application.js';

const cardJson = JSON.stringify({ name: 'Reviewer', description: 'Card description', personality: 'Calm.' });
const emptyCatalog = () => ({ schema_version: 1, default_profile_id: '', profiles: [] });

test('previews card and Skills imports, persists reviewed edits only after explicit acceptance', async () => {
  let catalog = emptyCatalog(); const writes = [];
  const app = createAgentProfileImportApplication({ loadCatalog: async () => catalog,
    saveCatalog: async (value) => { writes.push(structuredClone(value)); catalog = structuredClone(value); return catalog; } });
  const preview = await app.prepareSillyTavern({ jsonText: cardJson });
  assert.equal(preview.profiles.length, 1);
  assert.ok(preview.profiles[0].instructions.includes('Calm.'));
  assert.deepEqual(writes, []);
  const reviewed = { ...preview.profiles[0], instructions: 'Reviewed card instructions.' };
  const saved = await app.saveReviewed({ fingerprint: preview.fingerprint, candidateProfiles: preview.profiles, reviewedProfiles: [reviewed] });
  assert.equal(saved.imported_count, 1);
  assert.equal(catalog.profiles[0].instructions, 'Reviewed card instructions.');
  assert.equal(writes.length, 1);
});

test('rejects stale review or forged profile IDs before persistence and empty review is a no-op', async () => {
  let catalog = emptyCatalog(); let writes = 0;
  const app = createAgentProfileImportApplication({ loadCatalog: async () => catalog,
    saveCatalog: async (value) => { writes += 1; catalog = value; return value; } });
  const preview = await app.prepareOpenWebUiSkills({ jsonText: JSON.stringify({ id: 'skill-a', name: 'A', content: 'Do work.' }) });
  catalog = { ...catalog, profiles: [{ id: 'newer', name: 'Newer', description: '', instructions: 'Later edit.' }] };
  await assert.rejects(app.saveReviewed({ fingerprint: preview.fingerprint, candidateProfiles: preview.profiles, reviewedProfiles: preview.profiles }), { code: 'AGENT_PROFILE_IMPORT_STALE' });
  assert.equal(writes, 0);
  const next = await app.prepareSillyTavern({ jsonText: cardJson });
  await assert.rejects(app.saveReviewed({ fingerprint: next.fingerprint, candidateProfiles: next.profiles, reviewedProfiles: [{ ...next.profiles[0], id: 'forged' }] }));
  assert.equal(writes, 0);
  const empty = await app.saveReviewed({ fingerprint: next.fingerprint, candidateProfiles: next.profiles, reviewedProfiles: [] });
  assert.equal(empty.status, 'empty');
  assert.equal(writes, 0);
});
