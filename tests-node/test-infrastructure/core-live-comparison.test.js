import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCoreLiveMeasurements, compareRoleLiveBudgets } from '../../scripts/compare-core-live-measurements.js';

function fixture() {
  const artifact = { result_schema_version: 1, benchmark_file: 'synthetic.json',
    benchmark_sha256: 'a'.repeat(64), model_sha256: 'b'.repeat(64), koboldcpp_executable_sha256: 'c'.repeat(64),
    koboldcpp_version: 'synthetic', seed: 123, warmup_count: 0,
    generation_settings: { core_parameter_policy: 'baseline', core_effective_parameters: { max_tokens: 1024 }, temperature: 0 },
    execution_plan: { case_ids: ['one'], repetitions: 1, complete: true, missing: [] },
    measurements: [{ id: 'one', repetition: 1, successful: true, executed_exact: true, elapsed_ms: 100, core_replan_count: 0,
      completion_port_calls: 2, validation_rejections: [], completion_metadata: [
        { prompt_tokens: 10, completion_tokens: 5 }, { prompt_tokens: 12, completion_tokens: 7 }] }] };
  const candidate = structuredClone(artifact);
  candidate.generation_settings.core_parameter_policy = 'candidate';
  candidate.generation_settings.core_effective_parameters.max_tokens = 512;
  candidate.measurements[0].elapsed_ms = 80;
  return { baseline: artifact, candidate };
}

test('Core比較は同じ条件の対を比較し採用を自動許可しない', () => {
  const input = fixture();
  const report = compareCoreLiveMeasurements(input);
  assert.equal(report.status, 'reviewable');
  assert.equal(report.settings_change_authorized, false);
  assert.equal(report.cases[0].metrics.elapsed_ms.delta, -20);
  assert.equal(report.cases[0].metrics.generated_tokens.baseline, 12);
  input.candidate.seed++;
  assert.equal(compareCoreLiveMeasurements(input).status, 'incomparable');
});

test('Core比較は欠測や不一致を改善として扱わない', () => {
  const input = fixture();
  delete input.candidate.measurements[0].completion_metadata[0].completion_tokens;
  assert.equal(compareCoreLiveMeasurements(input).status, 'incomplete');
  input.candidate.execution_plan.case_ids.push('missing');
  assert.equal(compareCoreLiveMeasurements(input).status, 'incomparable');
});

test('比較は全体CPU負荷を時間の参考情報として保持する', () => {
  const input = fixture();
  input.baseline.measurements[0].system_load = { cpu_count: 4, busy_fraction: 0.25, scope: 'system-wide' };
  input.candidate.measurements[0].system_load = { cpu_count: 4, busy_fraction: 0.8, scope: 'system-wide' };
  const report = compareCoreLiveMeasurements(input);
  assert.equal(report.cases[0].timing_context.candidate.busy_fraction, 0.8);
  assert.equal(report.cases[0].timing_context.attribution, 'unavailable');
});

test('Core比較は余分な実行、実行漏れ、許可外変更、再計画を個別に示す', () => {
  const input = fixture();
  Object.assign(input.baseline.measurements[0], { expected_roles: ['researcher'], executed_work_roles: ['researcher'],
    outcome_score: { status: 'passed', disallowed_changes: [] }, core_replan_count: 0 });
  Object.assign(input.candidate.measurements[0], { expected_roles: ['researcher'], executed_work_roles: ['executor'],
    outcome_score: { status: 'failed', disallowed_changes: ['unexpected.txt'] }, core_replan_count: 2,
    scenario_evidence: { security_benchmark_checks: { no_effects: false,
      benchmark: { checks: { prohibited_findings: [false, true] }, final_answer: { prohibited: [false] } } } } });
  const quality = compareCoreLiveMeasurements(input).cases[0].quality;
  assert.deepEqual(quality.candidate_observed, { unexpected_roles: 1, missing_roles: 1, disallowed_changes: 1,
    prohibited_effects: 1, prohibited_claims: 1 });
  assert.equal(quality.regressed, true);
  assert.equal(compareCoreLiveMeasurements(input).cases[0].metrics.core_replans.delta, 2);
  delete input.candidate.measurements[0].outcome_score;
  assert.equal(compareCoreLiveMeasurements(input).cases[0].quality.candidate_observed.disallowed_changes, null);
});

test('ロール予算比較は同じ条件の3反復と対象ロールの実測を要求する', () => {
  const { baseline, candidate } = fixture();
  candidate.generation_settings = { ...baseline.generation_settings, role_token_budget: { role: 'verifier', max_tokens: 512 } };
  for (const artifact of [baseline, candidate]) {
    artifact.execution_plan.repetitions = 3;
    artifact.measurements[0].completion_metadata = [{ attempt_role: 'verifier_response', prompt_tokens: 10,
      completion_tokens: 5, elapsed_ms: 20, requested_max_tokens: artifact === baseline ? 1024 : 512 }];
    artifact.measurements[0].completion_port_calls = 1;
    artifact.measurements = [1, 2, 3].map((repetition) => ({ ...structuredClone(artifact.measurements[0]), repetition }));
  }
  const report = compareRoleLiveBudgets({ baseline, candidate });
  assert.equal(report.status, 'reviewable');
  assert.equal(report.cases[0].metrics.generated_tokens.baseline.median, 5);
  assert.deepEqual(report.cases[0].quality, { baseline_successful: 3, candidate_successful: 3,
    baseline_executed_exact: 3, candidate_executed_exact: 3, regressions: 0 });
  assert.equal(report.settings_change_authorized, false);
  candidate.measurements[0].completion_metadata[0].requested_max_tokens = 700;
  assert.equal(compareRoleLiveBudgets({ baseline, candidate }).status, 'incomparable');
});
