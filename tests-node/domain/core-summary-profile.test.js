import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCoreSummaryMode } from '../../src/domain/generation-profiles.js';
import { omitCoreSummary, restoreCoreSummary } from '../../src/domain/core-role-selection-schema.js';
import { normalizeCoreWorkflowSummary } from '../../src/domain/core-workflow-summary.js';


test('明示したモデルIDの要約方針だけを適用する', () => {
  const config = { model_id: 'model-a', generation_profiles: { enabled: true, models: { 'model-a': { core_summary: 'derived' } } } };
  assert.equal(resolveCoreSummaryMode(config), 'derived');
  assert.equal(resolveCoreSummaryMode({ ...config, model_id: 'other' }), 'generated');
  assert.equal(resolveCoreSummaryMode({ ...config, model_id: 'server-alias', generation_profile_model_id: 'model-a' }), 'derived');
  assert.equal(resolveCoreSummaryMode({ ...config, generation_profiles: { ...config.generation_profiles, enabled: false } }), 'generated');
  assert.equal(resolveCoreSummaryMode({ ...config, user_output_language: 'French' }), 'generated');
  assert.equal(resolveCoreSummaryMode({ ...config, user_output_language: 'English' }), 'derived');
  assert.throws(() => resolveCoreSummaryMode({ ...config, generation_profiles: { enabled: true,
    models: { 'model-a': { core_summary: 'invalid' } } } }), TypeError);
});

test('生成契約から除いた要約を既存の正規化で復元する', () => {
  const schema = { type: 'object', required: ['result', 'role_text', 'workflow'],
    properties: { result: {}, role_text: {}, workflow: {} } };
  const wire = omitCoreSummary(schema);
  assert.deepEqual(wire.required, ['workflow']);
  assert.ok(schema.properties.result);
  const value = restoreCoreSummary({ workflow: { roles: [{ role: 'planner', display_name: '計画' }] }, clarification_questions: [] });
  const restored = normalizeCoreWorkflowSummary(value, 'Japanese');
  assert.ok(restored.result && restored.role_text);
  assert.deepEqual(restored.workflow, value.workflow);
});
