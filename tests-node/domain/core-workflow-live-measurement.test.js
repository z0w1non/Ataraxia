import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoreWorkflowMeasurementArtifact } from '../support/core-workflow-live-measurement.js';

const benchmark = { schema_version: 1, cases: [
  { id: 'case-a', split: 'development', language: 'ja', intent: 'implicit_information',
    goal: 'なぜ金属が冷たく感じるか説明してください。', expected_roles: ['researcher'], hint_roles: ['researcher'] },
  { id: 'case-b', split: 'held_out', language: 'en', intent: 'implementation',
    goal: 'Implement and verify the change.', expected_roles: ['executor', 'verifier'] },
] };
const defaults = {
  benchmarkFile: 'synthetic-benchmark.json', benchmarkSha256: 'a'.repeat(64), benchmark,
  modelName: 'synthetic-model', modelSha256: 'b'.repeat(64), koboldCppVersion: '1.2.3',
  executableSha256: 'c'.repeat(64), seed: 42, generationSettings: { temperature: 0, max_tokens: 256 },
  warmupCount: 1, createdUtc: '2026-12-12T00:00:00.000Z', elapsedMs: 1250,
};

test('live Core measurement records raw proposal, normalized execution, saved outputs, and separate success counts', () => {
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [
    { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
      executedRoles: ['core', 'researcher', 'reporter'], workflowComplete: true,
      responseText: '同じ室温でも金属は熱を速く伝えます。', answerValid: true, elapsedMs: 500 },
    { caseId: 'case-b', repetition: 1, rawRoles: ['verifier', 'executor'], normalizedRoles: ['executor', 'verifier'],
      executedRoles: ['core'], workflowComplete: false, responseText: '', answerValid: null,
      elapsedMs: 750, errorCode: 'WORKFLOW_INVALID' },
  ] });
  assert.equal(artifact.result_schema_version, 1);
  assert.equal(artifact.summary.attempts, 2);
  assert.equal(artifact.summary.raw_exact, 1);
  assert.equal(artifact.summary.normalized_exact, 2);
  assert.equal(artifact.summary.executed_exact, 1);
  assert.equal(artifact.summary.workflow_completed, 1);
  assert.equal(artifact.summary.answer_checked, 1);
  assert.equal(artifact.summary.answer_valid, 1);
  assert.equal(artifact.summary.successful, 1);
  assert.deepEqual(artifact.measurements[1].raw_proposal_roles, ['verifier', 'executor']);
  assert.deepEqual(artifact.measurements[1].normalized_roles, ['executor', 'verifier']);
  assert.deepEqual(artifact.measurements[1].executed_roles, ['core']);
  assert.equal(artifact.measurements[1].error_code, 'WORKFLOW_INVALID');
  assert.equal(artifact.measurements[1].successful, false);
  assert.equal(artifact.measurements[0].executed_exact, true);
  assert.equal(artifact.measurements[0].goal, benchmark.cases[0].goal);
  assert.equal(artifact.measurements[0].hint_mode, 'hinted');
});

test('live Core measurement validates metadata, benchmark membership, and unique repetitions', () => {
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ caseId: 'outside', repetition: 1, rawRoles: [], normalizedRoles: [], executedRoles: [],
      workflowComplete: false, responseText: '', answerValid: null, elapsedMs: 1 }] }), /benchmark case/u);
  const validRun = { caseId: 'case-a', repetition: 1, rawRoles: [], normalizedRoles: [], executedRoles: [],
    workflowComplete: false, responseText: '', answerValid: null, elapsedMs: 1 };
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [validRun, validRun] }), /duplicate repetition/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, modelSha256: 'invalid', runs: [] }), /SHA-256/u);
});

test('live Core measurement preserves role outputs, verifier evidence, and workspace artifact bytes with hashes', () => {
  const run = { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
    executedRoles: ['core', 'researcher', 'reporter'], workflowComplete: true, responseText: '回答',
    answerValid: true, elapsedMs: 10,
    roleResults: [{ role: 'verifier', result: '合格', evidence: ['合成成果物を確認'] }],
    workspaceArtifacts: [{ path: 'result.txt', sha256: 'd'.repeat(64), content: '合成成果物' }] };
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [run] });
  assert.deepEqual(artifact.measurements[0].role_results, run.roleResults);
  assert.deepEqual(artifact.measurements[0].verification, run.roleResults);
  assert.deepEqual(artifact.measurements[0].workspace_artifacts, run.workspaceArtifacts);
});
