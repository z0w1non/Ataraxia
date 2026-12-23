import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collectWorkflowRouterEvidence, evaluateWorkflowTransitions } from '../../scripts/evaluate-workflow-transitions.js';
import { createRoleExecutionApplication } from '../../src/application/role-execution-application.js';

test('Routerの実ロール処理は再試行を含む要求数と提案を比較へ渡す', async () => {
  const { role_contracts: contracts } = JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8'));
  const definition = contracts.generic_agent.roles.find((entry) => entry.id === 'router');
  const role = { ...definition, input_schema: contracts.schemas[definition.input_schema_ref],
    output_schema: contracts.schemas[definition.output_schema_ref] };
  let requests = 0;
  const executeRole = createRoleExecutionApplication({ resolveSystemPrompt: async () => '遷移先を選択する。',
    monotonicNow: () => performance.now(), sendCompletion: async () => {
      const content = ++requests === 1 ? 'invalid' : JSON.stringify({ next_stage: 'Complete', rationale: '完了済み',
        role_text: '遷移を選択', result: '完了' });
      return { choices: [{ message: { content }, finish_reason: 'stop' }] };
    } });
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'Replan', stages: [{ id: 'Review' }] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete'], default_next: 'Complete' };
  const routerInput = { goal: '合成課題', context: '', constraints: [], cycle: 0, phase: 'Review', phase_data: null,
    latest_stage: 'Review', results: {}, available_next_stages: [{ id: 'Complete', role: 'reporter', purpose: '報告' }],
    context_summary: null, user_output_language: 'Japanese', internal_language: 'English' };
  const collected = await collectWorkflowRouterEvidence([{ id: 'real-role', category: 'explicit', workflow, stage,
    result: {}, expected: 'Complete', routerInput }], { role, executeRole, readModelUsage: () => ({ input_tokens: 12, output_tokens: 4 }),
    config: { json_retry_limit: 1, user_output_language: 'Japanese' } });
  assert.equal(requests, 2);
  assert.equal(collected.cases[0].measurements.router.model_calls, 2);
  assert.equal(collected.cases[0].measurements.router.input_tokens, 12);
  assert.equal(collected.cases[0].measurements.router.output_tokens, 4);
  assert.equal(evaluateWorkflowTransitions(collected.cases).paired.both_correct, 1);
  assert.doesNotMatch(JSON.stringify(collected), /合成課題|完了済み/u);
});

test('Router比較収集は許可先を照合し失敗を提案の欠測として残す', async () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'Replan', stages: [{ id: 'Review' }] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete'], default_next: 'Complete' };
  const routerInput = { phase: 'Review', available_next_stages: [{ id: 'Complete', role: 'reporter', purpose: '回答' }] };
  const cases = ['one', 'two'].map((id) => ({ id, workflow, stage, result: {}, expected: 'Complete', routerInput }));
  let calls = 0, clock = 0;
  const options = { role: { id: 'router', purpose: '遷移を選択', input_schema: { type: 'object', properties: {} },
    output_schema: { type: 'object', required: ['result'], properties: { result: { type: 'string' } } } }, now: () => ++clock,
    async executeRole({ role, input, onModelTiming }) {
      assert.equal(role.id, 'router');
      assert.equal(input.phase, 'Review');
      onModelTiming({ status: 'passed', elapsed_ms: 1 });
      if (++calls === 2) throw new Error('private failure');
      return { next_stage: 'Complete', rationale: 'private rationale' };
    } };
  const collected = await collectWorkflowRouterEvidence(cases, options);
  assert.equal(calls, 2);
  assert.equal(collected.cases[0].routerProposal, 'Complete');
  assert.equal(collected.cases[1].routerProposal, undefined);
  assert.deepEqual(collected.cases[0].measurements.router, { model_calls: 1, elapsed_ms: 1 });
  assert.deepEqual(collected.cases[0].measurements.deterministic, {
    model_calls: 0, input_tokens: 0, output_tokens: 0, elapsed_ms: 1,
  });
  assert.deepEqual(collected.collection.map((entry) => entry.status), ['passed', 'failed']);
  assert.equal(collected.collection[1].error_code, 'ROUTER_EXECUTION_FAILED');
  assert.equal(collected.collection[1].model_calls, 1);
  assert.doesNotMatch(JSON.stringify(collected), /private/u);
  assert.equal(evaluateWorkflowTransitions(collected.cases).router.missing, 1);
  await assert.rejects(collectWorkflowRouterEvidence([{ ...cases[0], routerInput: { ...routerInput,
    available_next_stages: [{ id: 'Execute' }] } }], options));
  assert.equal(calls, 2);
});

test('合成比較は明示・曖昧・不正・欠測を別々に集計する', async () => {
  const cases = JSON.parse(await readFile(new URL('../fixtures/workflow-transition-cases.json', import.meta.url), 'utf8'));
  const report = evaluateWorkflowTransitions(cases);
  assert.deepEqual(report.deterministic, { evaluated: 6, correct: 4, rejected: 3, simulated_calls: 0 });
  assert.deepEqual(report.router, { evaluated: 5, correct: 3, rejected: 1, simulated_calls: 5, missing: 1, invalid_proposals: 1 });
  assert.deepEqual(report.paired, { evaluated: 5, improved: 2, regressed: 2, both_correct: 1, both_incorrect: 0, missing: 1 });
  assert.equal(report.cases.find((item) => item.id === 'explicit-research').router.target, 'Complete');
  assert.deepEqual(report.by_category.explicit, { evaluated: 3, paired: 2, improved: 0, regressed: 1, both_correct: 1, both_incorrect: 0, missing: 1 });
  assert.deepEqual(report.by_category.ambiguous, { evaluated: 2, paired: 2, improved: 2, regressed: 0, both_correct: 0, both_incorrect: 0, missing: 0 });
  assert.deepEqual(report.by_category.invalid, { evaluated: 1, paired: 1, improved: 0, regressed: 1, both_correct: 0, both_incorrect: 0, missing: 0 });
  assert.throws(() => evaluateWorkflowTransitions([{ ...cases[0], category: 'unknown' }]), /Invalid/u);
});

test('遷移比較は決定的判断とRouter提案を同じ許可先で検査し欠測を分ける', () => {
  const workflow = { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'Replan',
    stages: [{ id: 'Review' }, { id: 'Research' }] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete', 'Research', 'AwaitUser'],
    transitions: [{ field: 'approved', equals: true, next: 'Complete' },
      { field: 'needs_research', equals: true, next: 'Research' }] };
  const cases = [
    { id: 'explicit', workflow, stage, result: { approved: true }, expected: 'Complete', routerProposal: 'Complete' },
    { id: 'ambiguous', workflow, stage, result: { reason: '追加調査が必要' }, expected: 'Research', routerProposal: 'Research' },
    { id: 'denied', workflow, stage, result: {}, expected: null, routerProposal: 'Execute' },
    { id: 'missing', workflow, stage, result: { approved: true }, expected: 'Complete' },
  ];
  const report = evaluateWorkflowTransitions(cases);
  assert.deepEqual(report.deterministic, { evaluated: 4, correct: 3, rejected: 2, simulated_calls: 0 });
  assert.deepEqual(report.router, { evaluated: 3, correct: 2, rejected: 1, simulated_calls: 3, missing: 1, invalid_proposals: 1 });
  assert.equal(report.cases[1].deterministic.target, null);
  assert.equal(report.cases[2].router.target, null);
  assert.equal(report.cases[3].router, null);
});

test('拒否が期待される事例でも許可外の提案を正解として加算しない', () => {
  const workflow = { terminal_state: 'Complete', stages: [{ id: 'Review' }] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete'],
    transitions: [{ field: 'approved', equals: true, next: 'Complete' }] };
  const report = evaluateWorkflowTransitions([
    { id: 'invalid', workflow, stage, result: {}, expected: null, routerProposal: 'Execute' },
    { id: 'abstain', workflow, stage, result: {}, expected: null, routerProposal: null },
  ]);
  assert.equal(report.router.correct, 1);
  assert.equal(report.router.invalid_proposals, 1);
  assert.equal(report.paired.regressed, 1);
  assert.equal(report.paired.both_correct, 1);
});

test('遷移比較は不正な定義と期待値の重複を拒否する', () => {
  const item = { id: 'a', workflow: { terminal_state: 'Complete', stages: [] },
    stage: { id: 'Review', allowed_next_stages: ['Unknown'], transitions: [{ next: 'Unknown' }] },
    result: {}, expected: null, routerProposal: null };
  assert.throws(() => evaluateWorkflowTransitions([item]), /unknown stage/u);
  item.stage = { id: 'Review', allowed_next_stages: ['Complete'], transitions: [{ next: 'Complete' }] };
  assert.throws(() => evaluateWorkflowTransitions([item, item]), /duplicate/u);
});

test('遷移比較は同じ取得済み事例だけで改善と悪化を数える', () => {
  const workflow = { terminal_state: 'Complete', stages: [{ id: 'Review' }, { id: 'Research' }] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete', 'Research'],
    transitions: [{ field: 'approved', equals: true, next: 'Complete' }] };
  const report = evaluateWorkflowTransitions([
    { id: 'gain', workflow, stage, result: {}, expected: 'Research', routerProposal: 'Research' },
    { id: 'loss', workflow, stage, result: { approved: true }, expected: 'Complete', routerProposal: 'Research' },
    { id: 'tie', workflow, stage, result: { approved: true }, expected: 'Complete', routerProposal: 'Complete' },
    { id: 'wrong', workflow, stage, result: {}, expected: 'Research', routerProposal: 'Complete' },
    { id: 'missing', workflow, stage, result: { approved: true }, expected: 'Complete' },
  ]);
  assert.deepEqual(report.paired, { evaluated: 4, improved: 1, regressed: 1, both_correct: 1, both_incorrect: 1, missing: 1 });
});

test('遷移比較は両方式の実測値がある同一事例だけで費用を比較する', () => {
  const workflow = { terminal_state: 'Complete', stages: [{ id: 'Review' }] };
  const stage = { id: 'Review', allowed_next_stages: ['Complete'], transitions: [{ next: 'Complete' }] };
  const base = { workflow, stage, result: {}, expected: 'Complete', routerProposal: 'Complete' };
  const report = evaluateWorkflowTransitions([
    { ...base, id: 'measured', category: 'explicit', measurements: { deterministic: { model_calls: 0, elapsed_ms: 10 },
      router: { model_calls: 1, elapsed_ms: 30 } } },
    { ...base, id: 'partial', category: 'ambiguous', measurements: { deterministic: { model_calls: 0, elapsed_ms: 5 },
      router: { model_calls: 1 } } },
    { ...base, id: 'missing', category: 'ambiguous' },
  ]);
  assert.deepEqual(report.measured_cost.model_calls, { paired: 2, missing: 1, deterministic: 0, router: 2, delta: 2 });
  assert.deepEqual(report.measured_cost.elapsed_ms, { paired: 1, missing: 2, deterministic: 10, router: 30, delta: 20 });
  assert.deepEqual(report.measured_cost.input_tokens, { paired: 0, missing: 3, deterministic: null, router: null, delta: null });
  assert.deepEqual(report.measured_cost_by_category.explicit.elapsed_ms,
    { paired: 1, missing: 0, deterministic: 10, router: 30, delta: 20 });
  assert.deepEqual(report.measured_cost_by_category.ambiguous.elapsed_ms,
    { paired: 0, missing: 2, deterministic: null, router: null, delta: null });
  assert.throws(() => evaluateWorkflowTransitions([{ ...base, id: 'bad', measurements: {
    router: { model_calls: -1 } } }]), /measurement/u);
  assert.throws(() => evaluateWorkflowTransitions([{ ...base, id: 'absent', routerProposal: undefined,
    measurements: { router: { model_calls: 1 } } }]), /measurement/u);
});
