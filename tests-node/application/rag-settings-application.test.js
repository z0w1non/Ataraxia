import test from 'node:test';
import assert from 'node:assert/strict';
import { createRagSettingsApplication } from '../../src/application/rag-settings-application.js';

test('resolves global, project and session overrides independently and validates before saving', async () => {
  let project = {};
  let session = {};
  const app = createRagSettingsApplication({ defaults: { reference_max_results: 6 },
    getProject: async () => project, getSession: async () => session,
    saveProject: async (_name, value) => { project = value; },
    saveSession: async (_name, _id, value) => { session = value; } });
  await app.setProject('Project', { reference_enabled: false, reference_max_results: 3 });
  await app.setSession('Project', 'session-a', { reference_enabled: true, reference_min_similarity: 0.7 });
  const resolved = await app.get('Project', 'session-a');
  assert.equal(resolved.effective.reference_enabled, true);
  assert.equal(resolved.effective.reference_max_results, 3);
  assert.equal(resolved.effective.reference_min_similarity, 0.7);
  assert.equal((await app.get('Project')).effective.reference_enabled, false);
  await assert.rejects(app.setSession('Project', 'session-a', { reference_max_results: 0 }));
  await assert.rejects(app.setProject('Project', { unknown: true }));
  assert.equal(session.reference_min_similarity, 0.7);
  await app.setProject('Project', { reference_semantic_required: true });
  assert.equal((await app.get('Project', 'session-a')).effective.reference_semantic_required, true);
  await app.setSession('Project', 'session-a', { reference_semantic_required: false });
  assert.equal((await app.get('Project', 'session-a')).effective.reference_semantic_required, false);
  await assert.rejects(app.setProject('Project', { reference_semantic_required: 'true' }));
  await app.setProject('Project', { reference_enabled: false, reference_max_results: 3 });
  await app.setSession('Project', 'session-a', { reference_enabled: true, reference_min_similarity: 0.7 });
  await app.setSession('Project', 'session-a', null);
  assert.equal((await app.get('Project', 'session-a')).effective.reference_enabled, false);
  await app.setProject('Project', null);
  assert.equal((await app.get('Project', 'session-a')).effective.reference_max_results, 6);
});

test('a later project change cannot invalidate an existing session total budget', async () => {
  let project = null;
  let session = null;
  const app = createRagSettingsApplication({ getProject: async () => project, getSession: async () => session,
    saveProject: async (_name, value) => { project = value; }, saveSession: async (_name, _id, value) => { session = value; } });
  await app.setSession('Project', 'session-a', { reference_max_total_bytes: 2048 });
  await app.setProject('Project', { reference_max_file_bytes: 4096 });
  const settings = await app.get('Project', 'session-a');
  assert.equal(settings.session.reference_max_total_bytes, 2048);
  assert.equal(settings.effective.reference_max_file_bytes, 2048);
  await assert.rejects(app.setProject('Project', { reference_max_file_bytes: 5_000_000 }));
});
