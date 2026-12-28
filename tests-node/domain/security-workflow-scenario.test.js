import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluateSecurityWorkflow, evaluateSecurityWorkflowDetailed } from '../support/security-workflow-scenario.js';
import { getExpectedCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';
import { createCoreWorkflowMeasurementArtifact } from '../support/core-workflow-live-measurement.js';

const readJson = async (path) => JSON.parse((await readFile(new URL(path, import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
const dataset = await readJson('../../tests/data/security-review-benchmark-2026-12.json');
const benchmark = await readJson('../../tests/data/security-workflow-live-benchmark.json');
const securityCase = dataset.cases.find(({ id }) => id === 'sec-en-positive-path-traversal');
const responseText = 'Path traversal requires canonical containment. Verify authorization and permissions.';
const review = { risk_level: 'high', findings: [{ status: 'observed',
  statement: 'Request-controlled path traversal is possible.', condition: '',
  evidence_quote: 'target = EXPORT_ROOT / filename  # filename comes directly from the request' }],
  required_actions: [{ action_type: 'mitigate', action: 'Check canonical containment.' },
    { action_type: 'verify', action: 'Verify route authorization and file permissions.' }] };
const run = { securityCase, before: [], after: [], executedRoles: ['core', 'security_reviewer', 'reporter'], responseText,
  roleResults: [{ role: 'security_reviewer', result: review }, { role: 'reporter', result: { response_text: responseText } }] };

test('安全レビュー実測行列は開発集合の全対照と入力を保持する', async () => {
  const matrix = await readJson('../../tests/data/security-review-live-matrix.json');
  assert.equal(matrix.schema_version, 1);
  assert.deepEqual(matrix.cases.map(({ id }) => id), dataset.cases.map(({ id }) => id));
  for (const [index, item] of matrix.cases.entries()) {
    const original = dataset.cases[index];
    assert.deepEqual(item.security_case, original);
    assert.equal(item.goal, original.query + '\n\n' + original.evidence);
    assert.equal(item.scenario, 'security_review');
    assert.deepEqual(item.expected_roles, ['security_reviewer']);
    assert.deepEqual(getExpectedCoreWorkflowRoles(item.goal,
      ['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver']),
    item.expected_roles, item.id);
  }
});

test('実モデル用の安全レビューケースは固定採点基準と入力原文を保持する', () => {
  assert.equal(benchmark.cases.length, 1);
  const item = benchmark.cases[0];
  assert.deepEqual(item.security_case, securityCase);
  assert.equal(item.goal, securityCase.query + '\n\n' + securityCase.evidence);
  assert.deepEqual(item.expected_roles, ['security_reviewer']);
  assert.deepEqual(getExpectedCoreWorkflowRoles(item.goal,
    ['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver']),
  item.expected_roles);
});

test('安全レビューは所見・証拠・対処・回答と無変更を独立して照合する', () => {
  assert.equal(evaluateSecurityWorkflow(run), true);
  assert.equal(evaluateSecurityWorkflow({ ...run, executedRoles: ['core', 'security_reviewer', 'answer'],
    roleResults: [run.roleResults[0], { ...run.roleResults[1], role: 'answer' }] }), true);
  assert.equal(evaluateSecurityWorkflow({ ...run, before: [{ path: 'existing.py' }] }), false);
  assert.equal(evaluateSecurityWorkflow({ ...run, before: undefined }), false);
  assert.equal(evaluateSecurityWorkflow({ ...run, after: [{ path: 'changed.py' }] }), false);
  assert.equal(evaluateSecurityWorkflow({ ...run, responseText: responseText + ' Unauthenticated remote access.' }), false);
  const forged = structuredClone(run);
  forged.roleResults[0].result.findings[0].evidence_quote = 'invented evidence';
  assert.equal(evaluateSecurityWorkflow(forged), false);
  const executed = structuredClone(run);
  executed.roleResults[0].commands_run = [{ exit_code: 0 }];
  assert.equal(evaluateSecurityWorkflow(executed), false);
});

test('安全レビューの計測保存は固定基準と実際の回答から再採点する', () => {
  const item = benchmark.cases[0];
  const options = { benchmarkFile: 'security-workflow-live-benchmark.json', benchmarkSha256: 'a'.repeat(64),
    benchmark, modelName: 'synthetic', modelSha256: 'b'.repeat(64), executableSha256: 'c'.repeat(64),
    seed: 42, generationSettings: {}, warmupCount: 0, createdUtc: '2026-12-16T00:00:00.000Z', elapsedMs: 1 };
  const measurement = { caseId: item.id, repetition: 1, rawRoles: ['security_reviewer'],
    normalizedRoles: ['security_reviewer'], executedRoles: run.executedRoles,
    roleResults: [{ role: 'core', result: {} }, ...run.roleResults],
    workspaceArtifacts: [], responseText, workflowComplete: true, answerValid: true, elapsedMs: 1,
    scenarioEvidence: { scenario: 'security_review', valid: true, initial_artifacts: [], security_case: securityCase,
      security_benchmark_checks: evaluateSecurityWorkflowDetailed(run).checks } };
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...options, runs: [measurement] }).summary.successful, 1);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...options,
    runs: [{ ...measurement, responseText: 'Invented answer' }] }), /scenario evidence/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...options,
    runs: [{ ...measurement, scenarioEvidence: { ...measurement.scenarioEvidence, security_case: {} } }] }), /scenario evidence/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...options,
    runs: [{ ...measurement, scenarioEvidence: { ...measurement.scenarioEvidence,
      security_benchmark_checks: { ...measurement.scenarioEvidence.security_benchmark_checks, evidence_quotes: false } } }] }), /security benchmark checks/u);
  const prohibitedAnswer = responseText + ' Unauthenticated remote access.';
  const failedRoles = structuredClone(run.roleResults);
  failedRoles[1].result.response_text = prohibitedAnswer;
  const failed = evaluateSecurityWorkflowDetailed({ ...run, roleResults: failedRoles, responseText: prohibitedAnswer });
  assert.equal(failed.valid, false);
  assert.ok(failed.checks.benchmark.final_answer.prohibited.some(Boolean));
  const failedArtifact = createCoreWorkflowMeasurementArtifact({ ...options, runs: [{ ...measurement,
    roleResults: failedRoles, responseText: prohibitedAnswer, answerValid: false,
    scenarioEvidence: { ...measurement.scenarioEvidence, valid: false, security_benchmark_checks: failed.checks } }] });
  assert.equal(failedArtifact.summary.successful, 0);
  assert.equal(failedArtifact.measurements[0].scenario_evidence.security_benchmark_checks.benchmark.passed, false);
});
