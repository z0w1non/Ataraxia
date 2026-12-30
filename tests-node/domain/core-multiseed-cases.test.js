import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerprintCoreSources, getInstalledCoreRoles, scoreCoreRoles, selectCoreCases, summarizeCoreTrials, parseEvaluationRoleTemperatures, withEvaluationRoleTemperatures } from '../../scripts/core-multiseed-cases.js';
import { resolveRoleGeneration } from '../../src/domain/generation-profiles.js';
import { createOutcomeInterpretationSchema, createOutcomeMapSchema, assembleOutcomeMap } from '../../scripts/core-outcome-map-experiment.js';

test('成果対応表は選択済みの責務だけを依存順に組み立てる', () => {
  const base = { type: 'object', required: ['interpretation', 'workflow', 'clarification_questions'],
    properties: { interpretation: { type: 'object', required: ['modes'], properties: { purposes: { type: 'array' } } },
      workflow: { type: 'object' }, clarification_questions: { type: 'array' } } };
  const schema = createOutcomeInterpretationSchema(base);
  assert.equal(schema.properties.workflow, undefined);
  assert.equal(schema.properties.interpretation.properties.purposes.minItems, 1);
  assert.ok(base.properties.workflow);
  const roles = [{ id: 'verify', display_name: 'Verify', after_if_selected: ['change'] }, { id: 'change', display_name: 'Change' }];
  const interpretation = { result: 'r', role_text: 'r', clarification_questions: [],
    interpretation: { modes: ['work'], purposes: ['Change', 'Verify'] } };
  const mapping = { assignments: { outcome_1: ['verify', 'change'], outcome_2: ['verify'] } };
  assert.deepEqual(createOutcomeMapSchema(interpretation.interpretation.purposes, roles).properties.assignments.required,
    ['outcome_1', 'outcome_2']);
  assert.deepEqual(assembleOutcomeMap(interpretation, mapping, roles, 3).workflow.roles.map(item => item.role), ['change', 'verify']);
  assert.throws(() => assembleOutcomeMap(interpretation, mapping, roles, 1));
  assert.throws(() => assembleOutcomeMap(interpretation, { assignments: { outcome_1: ['unknown'], outcome_2: [] } }, roles, 3));
  assert.throws(() => assembleOutcomeMap(interpretation, { assignments: { outcome_1: ['change', 'change'], outcome_2: [] } }, roles, 3));
  assert.deepEqual(assembleOutcomeMap({ ...interpretation, clarification_questions: [{ id: 'q', question: '?' }] }, undefined, roles, 3).workflow.roles, []);
  assert.deepEqual(assembleOutcomeMap({ ...interpretation, interpretation: { modes: ['conversation'], purposes: ['Talk'] } }, undefined, roles, 3).workflow.roles, []);
});
import { installDesignedWorkflow } from '../../src/domain/workflow-model.js';
import { collectRelativeModuleSpecifiers } from '../test-infrastructure/source-dependency-audit.js';
import { auditCoreMultiseed, compareCoreMultiseed } from '../../scripts/audit-core-multiseed.js';
import { analyzeCoreConsensus } from '../../scripts/analyze-core-consensus.js';
import { createRoleIdSchema, expandRoleIds } from '../../scripts/core-role-id-experiment.js';
import { adaptiveHoldout as finalHoldout } from '../../scripts/core-adaptive-final-holdout.js';
import { adaptiveValidationHoldout } from '../../scripts/core-adaptive-validation-holdout.js';
import { adaptiveChatHoldout } from '../../scripts/core-adaptive-chat-holdout.js';
import { adaptiveCriteriaHoldout } from '../../scripts/core-adaptive-criteria-holdout.js';
import { adaptiveHoldout as developmentCases } from '../../scripts/core-adaptive-holdout.js';
import { compareAdaptiveWorkflow } from '../../scripts/compare-adaptive-workflow.js';

test('評価用温度は有効なロールだけを許可し対象モデルに限定して適用する', () => {
  const roles = ['core', 'answer', 'planner'];
  assert.deepEqual(parseEvaluationRoleTemperatures(undefined, roles), {});
  assert.deepEqual(parseEvaluationRoleTemperatures('{"planner":0.2,"answer":0.7}', roles), { answer: 0.7, planner: 0.2 });
  for (const invalid of ['null', '[]', '{"core":0.2}', '{"unknown":0.2}', '{"answer":-1}', '{"answer":3}', '{"answer":"0.2"}']) {
    assert.throws(() => parseEvaluationRoleTemperatures(invalid, roles));
  }
  const original = { enabled: true, roles: { answer: { temperature: 0.1 } },
    models: { model: { parameters: { temperature: 0.4 }, roles: { answer: { top_p: 0.8 } } } } };
  const profiles = withEvaluationRoleTemperatures(original, 'model', { answer: 0.7 });
  assert.deepEqual(resolveRoleGeneration({ generation_profiles: profiles, model_id: 'model' }, { id: 'answer' }, {}).override,
    { temperature: 0.7, top_p: 0.8 });
  assert.equal(original.models.model.roles.answer.temperature, undefined);
  assert.equal(resolveRoleGeneration({ generation_profiles: profiles, model_id: 'other' }, { id: 'answer' }, {}).override.temperature, 0.1);
});

test('用途別比較は対応する完全な試行だけを集計し条件差を拒否する', () => {
  const run = profile_policy => [
    { phase: 'start', suite: 'adaptive_final', names: ['model'], cases: ['case'], seeds: [1], profile_policy },
    { phase: 'model_start', name: 'model', model_sha256: 'm', executable_sha256: 'e' },
    { phase: 'trial', model: 'model', model_sha256: 'm', case_id: 'case', seed: 1, installed: { exact: true },
      answer: 'answer', calls: 2, elapsed_ms: 100, usage: { prompt_tokens: 10, completion_tokens: 5, missing: 0 } },
    { phase: 'complete' },
  ];
  const result = compareAdaptiveWorkflow(run('adaptive'), run('configured'));
  assert.equal(result.models.model[0].exact_roles, 1);
  const incomplete = run('configured'); incomplete.splice(2, 1);
  assert.throws(() => compareAdaptiveWorkflow(run('adaptive'), incomplete));
  const changed = run('configured'); changed[0].product_sha256 = 'different';
  assert.throws(() => compareAdaptiveWorkflow(run('adaptive'), changed));
});

test('最終評価集合は開発依頼と重複せず目的と期待工程を保持する', () => {
  assert.equal(new Set(finalHoldout.map(item => item.key)).size, finalHoldout.length);
  const consumed = new Set(developmentCases.map(item => item.goal));
  assert.ok(finalHoldout.every(item => !consumed.has(item.goal) && Array.isArray(item.expected_roles)));
  assert.deepEqual(new Set(finalHoldout.map(item => item.language)), new Set(['ja', 'en']));
  const previous = new Set([...developmentCases, ...finalHoldout].map(item => item.goal));
  assert.ok(adaptiveValidationHoldout.every(item => !previous.has(item.goal) && Array.isArray(item.expected_roles)));
  assert.equal(new Set(adaptiveValidationHoldout.map(item => item.key)).size, adaptiveValidationHoldout.length);
  for (const item of adaptiveValidationHoldout) previous.add(item.goal);
  assert.ok(adaptiveChatHoldout.every(item => !previous.has(item.goal) && Array.isArray(item.expected_roles)));
  assert.equal(new Set(adaptiveChatHoldout.map(item => item.key)).size, adaptiveChatHoldout.length);
  for (const item of adaptiveChatHoldout) previous.add(item.goal);
  assert.ok(adaptiveCriteriaHoldout.every(item => !previous.has(item.goal) && Array.isArray(item.expected_roles)));
  assert.equal(new Set(adaptiveCriteriaHoldout.map(item => item.key)).size, adaptiveCriteriaHoldout.length);
});

test('Core評価は順序と過不足を区別し、欠測を安定成功に数えない', () => {
  assert.deepEqual(scoreCoreRoles(['planner', 'executor'], ['executor', 'planner']), { exact: false, missing: 0, unexpected: 0 });
  assert.deepEqual(scoreCoreRoles(['researcher'], ['executor']), { exact: false, missing: 1, unexpected: 1 });
  const row = { model_sha256: 'a', case_id: 'case', seed: 123, installed: { exact: true }, raw: { exact: false } };
  assert.equal(summarizeCoreTrials([row], [123, 456]).stable_exact, 0);
  assert.equal(summarizeCoreTrials([row, { ...row, seed: 456 }], [123, 456]).stable_exact, 1);
  assert.throws(() => summarizeCoreTrials([row, row], [123, 456]));
});

test('Core評価の代表集合は言語と分割を保持する', () => {
  const cases = ['development', 'held_out'].flatMap(split => ['ja', 'en'].map(language => ({ split, language, intent: 'information' })));
  assert.equal(selectCoreCases({ cases: [...cases, cases[0]] }, 'pilot').length, 2);
  assert.equal(selectCoreCases({ cases }, 'held_out').length, 2);
  assert.throws(() => selectCoreCases({ cases }, 'unknown'));
});

test('Core評価指紋は間接依存の変更を検出し循環を一度だけ読む', async () => {
  const files = new Map([['src/a.js', "import './b.js';"], ['src/b.js', "import './a.js'; export const n = 1;"]]);
  const snapshot = () => fingerprintCoreSources({ roots: ['src/a.js'], collectSpecifiers: collectRelativeModuleSpecifiers,
    readSource: async file => { if (!files.has(file)) throw Error('missing'); return files.get(file); } });
  const original = await snapshot();
  files.set('src/b.js', "import './a.js'; export const n = 2;");
  assert.notEqual(await snapshot(), original);
  files.set('src/b.js', "import '../outside.js';");
  await assert.rejects(snapshot(), /Untracked/u);
});

test('Core評価は保存された遷移から作業列を取得し履歴と回答を除外する', () => {
  const task = { roles: [{ id: 'researcher' }, { id: 'executor' }, { id: 'reporter', display_name: '回答' }],
    workflow: { terminal_state: 'Complete', stages: [{ id: 'Core', role: 'core' }] } };
  const installed = installDesignedWorkflow(task, { workflow: { roles: ['researcher', 'executor'].map(role => ({ role, display_name: role })) } },
    { maxWorkflowRoles: 3, createRequestId: () => 'a'.repeat(32), finalRole: 'reporter' });
  installed.workflow.stages.push({ id: 'Old', role: 'reviewer', default_next: 'Complete' });
  assert.deepEqual(getInstalledCoreRoles(installed), ['researcher', 'executor']);
  installed.workflow.stages[0].default_next = 'Core';
  assert.equal(getInstalledCoreRoles(installed), null);
  assert.equal(getInstalledCoreRoles(task), null);
});

test('Core評価監査は未開始のモデルと依頼も欠測として数える', () => {
  const start = { phase: 'start', names: ['a', 'b'], cases: ['x', 'y'], seeds: [123, 456] };
  const trial = { phase: 'trial', model: 'a', model_sha256: 'a'.repeat(64), case_id: 'x', seed: 123,
    raw: { exact: true }, installed: { exact: true } };
  const result = auditCoreMultiseed([start, trial, { phase: 'complete' }]);
  assert.equal(result.complete, false);
  assert.equal(result.missing, 7);
  assert.equal(result.stable_exact, 0);
  assert.throws(() => auditCoreMultiseed([start, { ...trial, model: 'other' }]));
});

test('Core対比較は同条件の保存結果だけを比較し欠測と退行を分ける', () => {
  const header = { phase: 'start', names: ['a'], cases: ['x', 'y'], seeds: [123, 456], suite: 'pilot',
    corpus_sha256: 'corpus', contracts_sha256: 'contracts', candidate_sha256: 'candidate', evaluator_sha256: 'evaluator', product_sha256: 'product', config_sha256: 'config', max_workflow_roles: 5 };
  const identity = { phase: 'model_start', name: 'a', model_sha256: 'a'.repeat(64), executable_sha256: 'b'.repeat(64) };
  const trial = { phase: 'trial', model: 'a', model_sha256: identity.model_sha256, case_id: 'x', seed: 123 };
  const baseline = [{ ...header, prompt_variant: 'baseline' }, identity, { ...trial, installed: { exact: false } },
    { ...trial, seed: 456, installed: { exact: true } }];
  const candidate = [{ ...header, prompt_variant: 'compact' }, identity, { ...trial, installed: { exact: true } },
    { ...trial, seed: 456, installed: { exact: false } }];
  assert.deepEqual(compareCoreMultiseed(baseline, candidate).by_model[0],
    { model: 'a', improved: 1, regressed: 1, both_exact: 0, neither_exact: 0, missing_pairs: 2 });
  assert.throws(() => compareCoreMultiseed(baseline, [{ ...candidate[0], suite: 'held_out' }, ...candidate.slice(1)]));
  assert.throws(() => compareCoreMultiseed(baseline, [{ ...candidate[0], config_sha256: 'changed' }, ...candidate.slice(1)]));
  assert.throws(() => compareCoreMultiseed(baseline, [candidate[0], { ...identity, executable_sha256: 'c'.repeat(64) }, ...candidate.slice(2)]));
  const greedy = [{ ...baseline[0], generation_policy: 'greedy' }, ...candidate.slice(1)];
  assert.equal(compareCoreMultiseed(baseline, greedy).by_model[0].improved, 1);
  assert.throws(() => compareCoreMultiseed(baseline, [{ ...greedy[0], prompt_variant: 'compact' }, ...greedy.slice(1)]));
});

test('Coreの過半数分析は欠測と三者不一致を成功に含めない', () => {
  const seeds = [123, 456, 789], cases = ['majority', 'tie', 'missing'];
  const rows = cases.flatMap((case_id, index) => seeds.map((seed, i) => ({ phase: 'trial', model: 'a',
    model_sha256: 'a'.repeat(64), case_id, seed, expected: ['executor'],
    installed_roles: index === 0 ? (i < 2 ? ['executor'] : []) : index === 1 ? [['executor'], [], ['reviewer']][i] : null,
    installed: { exact: index === 0 ? i < 2 : index === 1 && i === 0 } })));
  const ledger = [{ phase: 'start', names: ['a'], cases, seeds }, ...rows, { phase: 'complete' }];
  assert.deepEqual(analyzeCoreConsensus(ledger), { groups: 3, single_exact: 3, consensus_exact: 1, unanimous_exact: 0, no_majority: 2 });
  assert.throws(() => analyzeCoreConsensus(ledger.slice(0, -1)));
});

test('CoreのID出力候補はカタログから表示名を復元し未知IDを拒否する', () => {
  const schema = { properties: { workflow: { properties: { roles: { items: { required: ['role', 'display_name'],
    properties: { role: { type: 'string' }, display_name: { type: 'string' } } } } } } } };
  const catalog = [{ id: 'custom', display_name: '独自の役割' }];
  const projected = createRoleIdSchema(schema, catalog);
  assert.deepEqual(projected.properties.workflow.properties.roles.items.required, ['role']);
  assert.deepEqual(projected.properties.workflow.properties.roles.items.properties.role.enum, ['custom']);
  assert.ok(schema.properties.workflow.properties.roles.items.properties.display_name);
  assert.deepEqual(expandRoleIds({ workflow: { roles: [{ role: 'custom' }] } }, catalog).workflow.roles,
    [{ role: 'custom', display_name: '独自の役割' }]);
  assert.throws(() => expandRoleIds({ workflow: { roles: [{ role: 'missing' }] } }, catalog));
});
