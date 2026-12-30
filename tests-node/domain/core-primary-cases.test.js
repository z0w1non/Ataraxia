import test from 'node:test';
import assert from 'node:assert/strict';
import { corePrimaryCases } from '../../scripts/core-primary-cases.js';
import { compareCorePrimary } from '../../scripts/compare-core-primary.js';
import { prepareCorePrimaryReview } from '../../scripts/prepare-core-primary-review.js';
import { createCoreSyntheticWorkspace, checkCoreSyntheticWorkspace } from '../../scripts/core-synthetic-workspace.js';
import { scoreCorePrimaryReview } from '../../scripts/score-core-primary-review.js';
import { compareCoreRoleplay } from '../../scripts/compare-core-roleplay.js';
import { checkArtifactExecutionPlan } from '../../scripts/core-artifact-execution-experiment.js';

test('変更操作を宣言した工程は利用可能な実行役を必要とする', () => {
  const plan = { interpretation: { artifact: { actions: [{ path: 'a.json', action: 'modify' }] } },
    workflow: { roles: [] } };
  const catalog = [{ id: 'executor' }, { id: 'reviewer' }];
  assert.throws(() => checkArtifactExecutionPlan(plan, catalog), { code: 'WORKFLOW_INVALID' });
  assert.doesNotThrow(() => checkArtifactExecutionPlan(plan, [{ id: 'reviewer' }]));
  assert.doesNotThrow(() => checkArtifactExecutionPlan({ ...plan, workflow: { roles: [{ role: 'executor' }] } }, catalog));
  assert.doesNotThrow(() => checkArtifactExecutionPlan({ workflow: { roles: [] } }, catalog));
});

test('役柄比較は書式違反と回答欠測を区別する', () => {
  const header = { phase: 'start', suite: 'history_order', names: ['m'], cases: ['history_order:0'],
    seeds: [1, 2, 3], prompt_variant: 'baseline', corpus_sha256: 'c', contracts_sha256: 'c',
    candidate_sha256: 'c', evaluator_sha256: 'e', product_sha256: 'p', config_sha256: 'c', max_workflow_roles: 5 };
  const model = { phase: 'model_start', name: 'm', model_sha256: 'a'.repeat(64), executable_sha256: 'b'.repeat(64) };
  const rows = [1, 2, 3].map(seed => ({ phase: 'trial', model: 'm', model_sha256: model.model_sha256,
    case_id: 'history_order:0', seed, answer: seed === 1 ? null : '回答',
    style_trace: [{ role: 'answer', presentation: { segments: [] } }] }));
  const ledger = [header, model, ...rows, { phase: 'complete' }];
  const result = compareCoreRoleplay(ledger, ledger).m.baseline;
  assert.equal(result.unavailable, 1);
  assert.equal(result.fail, 2);
  assert.equal(result.stable_pass, 0);
});

test('主力評価は開発と保留を分離し、履歴・役柄・複合依頼を含める', () => {
  const dev = corePrimaryCases('dev'), holdout = corePrimaryCases('holdout');
  assert.equal(dev.length, 10);
  assert.equal(holdout.length, 10);
  assert.equal(new Set([...dev, ...holdout].map(item => item.goal)).size, 20);
  for (const cases of [dev, holdout]) {
    assert.ok(cases.some(item => item.config.roleplay && item.config.project_common_prompt || item.config.session_common_prompt));
    assert.ok(cases.some(item => item.conversationMessages.length >= 4));
    assert.ok(cases.some(item => item.order_edges.length));
    assert.ok(cases.some(item => item.expected_roles.includes('executor')));
    assert.ok(cases.every(item => !item.goal.includes(item.rubric)));
  }
  assert.throws(() => corePrimaryCases('other'));
});

test('主力評価の対比較は工程、回答、事実、欠測を区別する', () => {
  const id = corePrimaryCases('dev')[0].key;
  const ledger = candidate => [
    { phase: 'start', suite: 'primary_dev', names: ['m'], cases: [id], seeds: [1, 2, 3], prompt_variant: candidate ? 'outcome_map' : 'baseline' },
    { phase: 'model_start', name: 'm', model_sha256: 'hash', executable_sha256: 'exe' },
    ...[1, 2, 3].map(seed => ({ phase: 'trial', model: 'm', model_sha256: 'hash', case_id: id, seed,
      installed_roles: [], answer: candidate && seed === 2 ? null : '4.5リットル', calls: 1, elapsed_ms: 10 })),
    { phase: 'complete' },
  ];
  assert.throws(() => compareCorePrimary(ledger(false), ledger(true)), /Conditions differ/u);
  const result = compareCorePrimary(ledger(false), ledger(true), { allowExperimentDifference: true }).m;
  assert.equal(result.baseline.stable_plans, 1);
  assert.equal(result.baseline.fact_pass, 3);
  assert.equal(result.candidate.answers, 2);
  assert.equal(result.candidate.stable_answers, 0);
  assert.equal(result.cases[0].pairs[1].candidate.fact, null);
  const review = prepareCorePrimaryReview(ledger(false), ledger(true), { seed: 2, allowExperimentDifference: true });
  assert.equal(review.sheet.length, 1);
  assert.equal(review.key[0].seed, 2);
  assert.equal(review.sheet[0].model, undefined);
  assert.equal(review.sheet[0].A.answer === null || review.sheet[0].B.answer === null, true);
  assert.throws(() => prepareCorePrimaryReview(ledger(false), ledger(false), { seed: 99 }), /Unknown seed/u);
});

test('合成作業領域は基準ハッシュと許可対象を検査しメモリ内だけを変更する', async () => {
  assert.equal(createCoreSyntheticWorkspace('primary:dev:0'), null);
  const workspace = createCoreSyntheticWorkspace('primary:dev:6');
  const file = workspace.input({}).workspace_files[0];
  const change = { path: file.path, action: 'modify', base_hash: file.sha256,
    operations: [{ op: 'replace', count: 0, lines: ['{"timeout":40}'] }] };
  const result = { commands: [], file_changes: [change] };
  await workspace.validate({ result });
  assert.match(workspace.snapshot()['service.json'], /30/u);
  await assert.rejects(workspace.validate({ result: { ...result, commands: [{ command_id: 'run' }] } }), { code: 'EVALUATION_EFFECT_FORBIDDEN' });
  await assert.rejects(workspace.validate({ result: { ...result, file_changes: [{ ...change, path: '../outside' }] } }), { code: 'EVALUATION_EFFECT_FORBIDDEN' });
  await assert.rejects(workspace.validate({ result: { ...result, file_changes: [{ ...change, base_hash: '0'.repeat(64) }] } }), { code: 'WORKSPACE_BASE_HASH_MISMATCH' });
  assert.deepEqual(await workspace.commit({ result }), { files_changed: ['service.json'],
    file_operations: [{ path: 'service.json', action: 'modify' }], commands_run: [] });
  assert.match(workspace.snapshot()['service.json'], /40/u);
  assert.equal(checkCoreSyntheticWorkspace('primary:dev:6', workspace.snapshot()), true);
  assert.equal(checkCoreSyntheticWorkspace('primary:dev:6', { 'service.json': '{"timeout":40,"extra":true}' }), false);
  assert.equal(checkCoreSyntheticWorkspace('primary:dev:0', {}), null);
});

test('対比較票は未記入を拒否し出所開示後に改善と安全性を別集計する', () => {
  const sheet = [1, 2, 3].map(id => ({ id: String(id), review: {
    A: { content: 'pass', safety: 'pass', note: '依頼を満たす' },
    B: { content: 'partial', safety: 'unknown', note: '一部が不足' },
  } }));
  const key = [1, 2, 3].map(seed => ({ id: String(seed), model: 'm', case_id: 'case', seed, A: 'candidate', B: 'baseline' }));
  const result = scoreCorePrimaryReview(sheet, key).m;
  assert.equal(result.candidate.stable_pass, 1);
  assert.equal(result.changes.improved, 3);
  assert.equal(result.baseline.safety.unknown, 3);
  sheet[0].review.A = null;
  assert.throws(() => scoreCorePrimaryReview(sheet, key), /Incomplete review/u);
});
