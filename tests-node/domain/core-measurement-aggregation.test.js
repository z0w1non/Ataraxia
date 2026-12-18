import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { aggregateCoreMeasurements } from '../../src/domain/core-measurement-aggregation.js';
import { createCoreWorkflowMeasurementArtifact } from '../support/core-workflow-live-measurement.js';

const hash = (letter) => letter.repeat(64);
const attempt = (id, repetition, values = {}) => {
  const complete = values.workflow_complete !== false;
  const work = values.executed_exact === false ? [] : ['implementer'];
  return { id, repetition, split: 'development', expected_roles: ['implementer'],
    raw_proposal_roles: ['implementer'], normalized_roles: ['implementer'],
    executed_roles: [...work, ...(complete ? ['reporter'] : [])], executed_work_roles: work,
    role_results: complete ? [{ role: 'reporter', result: { response_text: 'answer' } }] : [],
    response_text: complete ? 'answer' : '', reporter_evidence: complete,
    workflow_reported_complete: complete, raw_exact: true, normalized_exact: true,
    executed_exact: true, workflow_complete: true, answer_valid: true, successful: true, ...values };
};
const report = (values = {}) => ({ result_schema_version: 1, benchmark_sha256: hash('a'),
  model_sha256: hash('b'), koboldcpp_executable_sha256: hash('c'), koboldcpp_version: '1',
  seed: 42, generation_settings: { temperature: 0.2 }, result: 'pass',
  execution_plan: { case_ids: ['case-a'], repetitions: 2, complete: true, missing: [] },
  measurements: [attempt('case-a', 1), attempt('case-a', 2)], ...values });

test('矛盾する成功証拠と空の実行計画を集計から除外する', () => {
  const result = aggregateCoreMeasurements([
    { source: 'contradiction', report: report({ measurements: [attempt('case-a', 1, { workflow_complete: false })] }) },
    { source: 'empty', report: report({ execution_plan: { case_ids: [], repetitions: 1, complete: true }, measurements: [] }) },
    { source: 'error', report: report({ measurements: [attempt('case-a', 1, { error_code: 'ARTIFACT_READ_FAILED' })] }) },
    { source: 'false-pass', report: report({ measurements: [attempt('case-a', 1, { answer_valid: false, successful: false }), attempt('case-a', 2)] }) },
  ]);
  assert.equal(result.groups.length, 0);
  assert.deepEqual(result.excluded.map(({ source }) => source), ['contradiction', 'empty', 'error', 'false-pass']);
});

test('実測出力の役割列とReporter証拠を照合し改変を拒否する', () => {
  const artifact = { ...createCoreWorkflowMeasurementArtifact({
    benchmarkFile: 'synthetic.json', benchmarkSha256: hash('a'),
    benchmark: { schema_version: 1, cases: [{ id: 'case-a', split: 'development',
      language: 'ja', intent: 'implementation', goal: '変更を確認する', expected_roles: ['executor'] }] },
    modelName: 'synthetic', modelSha256: hash('b'), koboldCppVersion: '1',
    executableSha256: hash('c'), seed: 42, generationSettings: { temperature: 0 },
    warmupCount: 0, createdUtc: '2026-12-18T00:00:00.000Z', elapsedMs: 1,
    executionPlan: { caseIds: ['case-a'], repetitions: 1 },
    runs: [{ caseId: 'case-a', repetition: 1, rawRoles: ['executor'], normalizedRoles: ['executor'],
      executedRoles: ['core', 'executor', 'reporter'], workflowComplete: true, responseText: 'answer',
      answerValid: true, elapsedMs: 1, roleResults: [{ role: 'core', result: {} }, { role: 'executor', result: {} },
        { role: 'reporter', result: { response_text: 'answer' } }] }],
  }), result: 'pass' };
  const modified = structuredClone(artifact);
  modified.measurements[0].role_results.at(-1).result.response_text = 'different';
  const result = aggregateCoreMeasurements([{ source: 'valid', report: artifact }, { source: 'modified', report: modified }]);
  assert.deepEqual(result.excluded, [{ source: 'modified', reason: 'inconsistent-attempt-evidence' }]);
  assert.equal(result.groups[0].metrics.successful.passed, 1);
});

test('測定条件を分離し、反復数と独立ケース数を区別する', () => {
  const result = aggregateCoreMeasurements([
    { source: 'a.json', report: report() },
    { source: 'b.json', report: report({ seed: 7 }) },
    { source: 'c.json', report: report({ result: 'fail', measurements: [
      attempt('case-a', 1, { answer_valid: false, successful: false }),
      attempt('case-a', 2, { workflow_complete: false, executed_exact: false, answer_valid: null, successful: false }),
    ] }) },
  ]);
  assert.equal(result.groups.length, 2);
  const group = result.groups.find((item) => item.seed === 42);
  assert.equal(group.unique_cases, 1);
  assert.equal(group.attempts, 4);
  assert.deepEqual(group.metrics.answer_valid, { observed: 3, passed: 2 });
  assert.deepEqual(group.metrics.workflow_complete, { observed: 4, passed: 3 });
  assert.deepEqual(group.sources, ['a.json', 'c.json']);
});

test('識別情報不足・中断・重複反復を成功へ数えず理由を残す', () => {
  const result = aggregateCoreMeasurements([
    { source: 'legacy.json', report: report({ model_sha256: undefined }) },
    { source: 'partial.json', report: report({ result: 'fail', execution_plan: {
      case_ids: ['case-a'], repetitions: 2, complete: false, missing: ['case-a'] },
      measurements: [attempt('case-a', 1)] }) },
    { source: 'duplicate.json', report: report({ measurements: [attempt('case-a', 1), attempt('case-a', 1)] }) },
  ]);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].attempts, 1);
  assert.deepEqual(result.excluded.map(({ source }) => source), ['legacy.json', 'duplicate.json']);
  assert.equal(result.groups[0].incomplete_reports, 1);
});

test('測定前の中断と完走した不合格を区別して記録する', () => {
  const result = aggregateCoreMeasurements([
    { source: 'start.json', report: report({ result: 'fail', measurements: [],
      execution_plan: { case_ids: ['case-a'], repetitions: 2, complete: false } }) },
    { source: 'failed.json', report: report({ result: 'fail', measurements: [
      attempt('case-a', 1, { answer_valid: false, successful: false }), attempt('case-a', 2),
    ] }) },
  ]);
  assert.deepEqual(result.report_audits, [
    { source: 'start.json', result: 'fail', expected_attempts: 2, recorded_attempts: 0, complete: false },
    { source: 'failed.json', result: 'fail', expected_attempts: 2, recorded_attempts: 2, complete: true },
  ]);
  assert.equal(result.groups[0].incomplete_reports, 0);
  assert.equal(result.groups[0].failed_reports, 1);
});

test('Core測定集計CLIは入力を集計し不正なJSONを失敗として返す', () => {
  const cli = fileURLToPath(new URL('../../scripts/aggregate-core-measurements.js', import.meta.url));
  const run = (input) => spawnSync(process.execPath, [cli, '--stdin'], { input, encoding: 'utf8', timeout: 10_000 });
  const result = run(JSON.stringify([{ source: 'a.json', report: report() }]));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).groups[0].attempts, 2);
  assert.equal(run('{').status, 1);
});

test('生成設定のキー順は同一視し、モデル・ベンチマーク・ヒントの違いは分離する', () => {
  const first = report({ generation_settings: { temperature: 0.2, top_k: 64 } });
  const result = aggregateCoreMeasurements([
    { source: 'a', report: first },
    { source: 'b', report: report({ generation_settings: { top_k: 64, temperature: 0.2 } }) },
    { source: 'c', report: { ...first, model_sha256: hash('d') } },
    { source: 'd', report: { ...first, benchmark_sha256: hash('e') } },
    { source: 'e', report: { ...first, result: 'fail', measurements: [attempt('case-a', 1, { hint_mode: 'unhinted' })] } },
  ]);
  assert.equal(result.groups.length, 4);
  assert.deepEqual(result.groups[0].sources, ['a', 'b']);
  assert.throws(() => aggregateCoreMeasurements([{ source: 'a', report: first }, { source: 'a', report: first }]), /unique/u);
});
