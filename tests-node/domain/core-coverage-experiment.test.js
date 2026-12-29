import test from 'node:test';
import assert from 'node:assert/strict';
import { coreCoverageCases } from '../../scripts/core-coverage-cases.js';
import { needsCoverageReview, withCoverageDraft } from '../../scripts/core-coverage-review-experiment.js';
import { applyWorkGate, createWorkGateSchema } from '../../scripts/core-work-gate-experiment.js';
import { createDecisionFirstSchema } from '../../scripts/core-output-order-experiment.js';
import { createPositionPlanSchema, expandPositionPlan } from '../../scripts/core-position-plan-experiment.js';

test('工程比較の開発用と確認用の依頼を分離する', () => {
  const dev = coreCoverageCases('dev'), confirm = coreCoverageCases('confirm');
  assert.equal(dev.length, 8);
  assert.equal(confirm.length, 8);
  assert.equal(new Set([...dev, ...confirm].map(item => item.key)).size, 16);
  assert.equal(new Set([...dev, ...confirm].map(item => item.goal)).size, 16);
  assert.throws(() => coreCoverageCases('other'));
});

test('独立工程の判断は生成契約と実行列を分離する', () => {
  const schema = { type: 'object', required: ['workflow'], properties: { workflow: { type: 'object' } } };
  const gated = createWorkGateSchema(schema);
  assert.deepEqual(gated.required, ['separate_work', 'workflow']);
  assert.deepEqual(schema.required, ['workflow']);
  const draft = { separate_work: false, workflow: { roles: [{ role: 'reviewer' }] } };
  assert.deepEqual(applyWorkGate(draft), { workflow: { roles: [] } });
  assert.deepEqual(applyWorkGate({ ...draft, separate_work: true }).workflow, draft.workflow);
  assert.throws(() => applyWorkGate({ workflow: {} }));
});

test('位置指定候補は重複を拒否しカタログ順序ではなく指定位置を復元する', () => {
  const base = { type: 'object', required: ['result', 'role_text', 'clarification_questions', 'interpretation', 'workflow'],
    properties: { result: {}, role_text: {}, clarification_questions: {}, interpretation: {}, workflow: { properties: { roles: {} } } } };
  const catalog = [{ id: 'review', display_name: '確認' }, { id: 'change' }];
  const schema = createPositionPlanSchema(base, catalog, 4);
  assert.deepEqual(schema.properties.workflow.properties.roles.required, ['review', 'change']);
  assert.deepEqual(expandPositionPlan({ workflow: { roles: { review: 2, change: 1 } } }, catalog).workflow.roles,
    [{ role: 'change', display_name: 'change' }, { role: 'review', display_name: '確認' }]);
  assert.throws(() => expandPositionPlan({ workflow: { roles: { review: 1, change: 1 } } }, catalog));
  assert.deepEqual(Object.keys(createDecisionFirstSchema(base).properties).slice(0, 3), ['interpretation', 'clarification_questions', 'workflow']);
});

test('工程再点検は作業のある案を対象とし、確認待ちは実行しない', () => {
  assert.equal(needsCoverageReview({ interpretation: { modes: ['conversation'] }, workflow: { roles: [] } }), false);
  assert.equal(needsCoverageReview({ interpretation: { modes: ['work'] }, workflow: { roles: [] } }), true);
  assert.equal(needsCoverageReview({ workflow: { roles: [{ role: 'reviewer' }] } }), true);
  assert.equal(needsCoverageReview({ clarification_questions: [{}], interpretation: { modes: ['work'] } }), false);
  const input = { goal: 'original', context: 'history' };
  const result = withCoverageDraft(input, { workflow: { roles: [{ role: 'reviewer' }] } });
  assert.equal(result.goal, input.goal);
  assert.match(result.context, /history/);
  assert.match(result.context, /unverified/);
});
