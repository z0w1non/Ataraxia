import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRequestInterpretation } from '../../src/domain/request-interpretation.js';

test('構造化した追加要件は宣言済みの項目と見出しだけを参照する', () => {
  const base = { modes: ['work'], generation_style: 'precise', evaluation_items: ['Flux'],
    failure_handling_items: ['Flux'], artifact: { headings: ['Décision', 'Suite'], independent_headings: ['Suite'],
      require_order: false, max_lines: 0, bullet_labels: [], bullet_count: 0, bullets_per_heading: 0,
      actions: [], unknowns_heading: '', forbidden_paths: [] } };
  assert.deepEqual(validateRequestInterpretation(base).failure_handling_items, ['Flux']);
  assert.throws(() => validateRequestInterpretation({ ...base, failure_handling_items: ['Autre'] }),
    { code: 'WORKFLOW_INVALID', message: /failure_handling_items.*evaluation_items/u });
  assert.throws(() => validateRequestInterpretation({ ...base, artifact: { ...base.artifact, independent_headings: ['Autre'] } }),
    { code: 'WORKFLOW_INVALID', message: /independent_headings.*artifact\.headings/u });
  assert.throws(() => validateRequestInterpretation({ ...base, artifact: { ...base.artifact, unknowns_heading: 'Autre' } }),
    { code: 'WORKFLOW_INVALID', message: /unknowns_heading.*artifact\.headings/u });
});
import { resolveRoleGeneration } from '../../src/domain/generation-profiles.js';

test('複合目的を保持し操作権限とは分離する', () => {
  const value = validateRequestInterpretation({ modes: ['conversation', 'roleplay'], generation_style: 'expressive' });
  assert.deepEqual(value.modes, ['conversation', 'roleplay']);
  assert.deepEqual(value.artifact.actions, []);
  assert.equal(Object.hasOwn(value, 'permission'), false);
  assert.throws(() => validateRequestInterpretation({ modes: ['unknown'], generation_style: 'balanced' }));
});

test('同一の解釈項目は正規化し矛盾する操作と範囲外パスを拒否する', () => {
  const base = { modes: ['work', 'work'], generation_style: 'precise' };
  assert.deepEqual(validateRequestInterpretation(base).modes, ['work']);
  const artifact = { headings: [], require_order: false, max_lines: 0, bullet_labels: [], bullet_count: 0,
    bullets_per_heading: 0, actions: [{ path: 'a.md', action: 'create' }, { path: 'a.md', action: 'create' }],
    unknowns_heading: '', forbidden_paths: [] };
  assert.equal(validateRequestInterpretation({ ...base, artifact }).artifact.actions.length, 1);
  assert.throws(() => validateRequestInterpretation({ ...base, artifact: { ...artifact,
    actions: [...artifact.actions, { path: 'a.md', action: 'delete' }] } }));
  assert.throws(() => validateRequestInterpretation({ ...base, artifact: { ...artifact,
    actions: [{ path: '../outside.md', action: 'create' }] } }));
});

test('用途とロールとモデルの設定を明示した優先順位で合成する', () => {
  const config = { model_id: 'local', override: { seed: 123, context_size: 4096 }, generation_profiles: {
    enabled: true, roles: { answer: { temperature: 0.4 } },
    models: { local: { parameters: { top_p: 0.9 }, roles: { answer: { temperature: 0.7 } } } },
  } };
  assert.deepEqual(resolveRoleGeneration(config, { id: 'answer' }, { generation_style: 'expressive' }).override,
    { seed: 123, context_size: 4096, temperature: 0.7, top_p: 0.9 });
  assert.equal(resolveRoleGeneration(config, { id: 'verifier' }, { generation_style: 'expressive' }).override.temperature, 0.1);
  const disabled = { ...config, generation_profiles: { enabled: false } };
  assert.equal(resolveRoleGeneration(disabled, { id: 'answer' }), disabled);
});
