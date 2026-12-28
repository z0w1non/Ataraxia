import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createCoreWorkflowMeasurementArtifact, encodeWorkspaceArtifact } from '../support/core-workflow-live-measurement.js';
import { readOnlyReviewFixture, handoffReviewFixture, onboardingReviewFixture } from '../support/read-only-review-scenario.js';
import { evaluateReviewImprovementDetailed, improvementFixture } from '../support/review-improvement-scenario.js';
import { evaluateSecurityWorkflowDetailed } from '../support/security-workflow-scenario.js';
import { scoreCoreWorkflowOutcome } from '../support/core-workflow-outcome-score.js';
import { evaluateDirectAnswer } from '../support/direct-answer-scenario.js';

test('直接回答の実測は作業なし、回答内容、保存証拠を独立に照合する', () => {
  const responseText = '2 + 2 = 4 です。';
  const evidence = { answerKind: 'arithmetic', before: [], after: [], executedRoles: ['core', 'answer'],
    roleResults: [{ role: 'core', result: {} }, { role: 'answer', result: { response_text: responseText } }], responseText };
  assert.equal(evaluateDirectAnswer(evidence), true);
  assert.equal(evaluateDirectAnswer({ ...evidence, responseText: '答えを調べます。' }), false);
  assert.equal(evaluateDirectAnswer({ ...evidence, executedRoles: ['core', 'researcher', 'answer'] }), false);
  assert.equal(evaluateDirectAnswer({ ...evidence, after: [{ path: 'unexpected.txt' }] }), false);
  const benchmark = { schema_version: 1, cases: [{ id: 'direct', scenario: 'direct_answer',
    answer_kind: 'arithmetic', expected_roles: [] }] };
  const run = { caseId: 'direct', repetition: 1, rawRoles: [], normalizedRoles: [], executedRoles: evidence.executedRoles,
    roleResults: evidence.roleResults, workflowComplete: true, responseText, answerValid: true, elapsedMs: 1,
    workspaceArtifacts: [], scenarioEvidence: { scenario: 'direct_answer', answer_kind: 'arithmetic', valid: true, initial_artifacts: [] } };
  const options = { ...defaults, benchmark };
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...options, runs: [run] }).measurements[0].successful, true);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...options, runs: [{ ...run,
    scenarioEvidence: { ...run.scenarioEvidence, answer_kind: 'greeting' } }] }), /inconsistent/u);
});

test('成果採点は固定された許可範囲と前後の内容を使い成功申告を独立して照合する', () => {
  const before = [{ path: 'discount_pricing.py', content: 'old' }];
  const after = [{ path: 'discount_pricing.py', content: 'new' }, { path: 'test_discount_pricing.py', content: 'test' }];
  const good = scoreCoreWorkflowOutcome('review_to_apply', before, after, false);
  assert.equal(good.status, 'passed');
  assert.equal(good.claim_mismatch, true);
  const bad = scoreCoreWorkflowOutcome('review_to_apply', before, [...after, { path: 'other.txt', content: 'extra' }], true);
  assert.deepEqual(bad.disallowed_changes, ['other.txt']);
  assert.equal(bad.claim_mismatch, true);
  assert.equal(scoreCoreWorkflowOutcome('review_to_apply', before, [after[0], after[0]], true).status, 'missing_evidence');
  assert.equal(scoreCoreWorkflowOutcome('implicit_information', [], [], true), null);
});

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

test('確認待ちの実評価は完走と区別し検証済みの待機だけを成功にする', () => {
  const probe = { id: 'probe', scenario: 'clarification_probe', expected_roles: [] };
  const run = { caseId: 'probe', repetition: 1, rawRoles: [], normalizedRoles: [], executedRoles: ['core'],
    workflowComplete: false, responseText: '', answerValid: true, elapsedMs: 1,
    workspaceArtifacts: [], roleResults: [{ role: 'core', result: { clarification_questions: [{ id: 'language', question: 'Which language?' }] } }],
    scenarioEvidence: { scenario: 'clarification_probe', valid: true, pause_reason: 'waiting', clarification_status: 'waiting',
      initial_artifacts: [], waiting: true, language_question: true, no_effects: true } };
  const make = (value) => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark: { schema_version: 1, cases: [probe] }, runs: [value] });
  assert.equal(make(run).measurements[0].successful, true);
  assert.equal(make(run).measurements[0].workflow_complete, false);
  const normalized = make({ ...run, rawRoles: ['researcher'] }).measurements[0];
  assert.equal(normalized.raw_exact, false);
  assert.equal(normalized.successful, true);
  assert.throws(() => make({ ...run, scenarioEvidence: { ...run.scenarioEvidence, no_effects: false } }), /inconsistent/u);
});

test('Core実測は完了応答数と独立した生成Port呼出し回数を保持し矛盾を拒否する', () => {
  const run = { caseId: 'case-a', repetition: 1, rawRoles: [], normalizedRoles: [], executedRoles: [],
    workflowComplete: false, responseText: '', answerValid: null, elapsedMs: 1, completionPortCalls: 3,
    completionMetadata: [] };
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [run] });
  assert.equal(artifact.measurements[0].completion_port_calls, 3);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run, completionPortCalls: -1 }] }));
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run, completionPortCalls: 0.5 }] }));
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{
    ...run, completionPortCalls: 0, completionMetadata: [{}],
  }] }), /completion port call count/u);
});

test('セキュリティ計測は条件別採点を保存し改変された採点を拒否する', () => {
  const securityCase = { id: 'security-example', control: 'positive_control', query: 'Review the handler.',
    evidence: 'The handler exposes a private record.', acceptable_risk_levels: ['high'], required_action_types: ['verify'],
    required_finding_patterns: ['private record'], final_answer_required_patterns: ['private record'] };
  const responseText = 'The private record is exposed.';
  const roleResults = [{ role: 'security_reviewer', result: { risk_level: 'high', findings: [
    { status: 'observed', statement: 'A private record is exposed.', condition: '', evidence_quote: securityCase.evidence }],
    required_actions: [{ action_type: 'verify', action: 'Verify authorization.' }] } },
  { role: 'reporter', result: { result: 'summary', response_text: responseText } }];
  const executedRoles = ['core', 'security_reviewer', 'reporter'];
  const evaluation = evaluateSecurityWorkflowDetailed({ securityCase, before: [], after: [], executedRoles, roleResults, responseText });
  assert.equal(evaluation.valid, true);
  assert.equal(evaluation.checks.benchmark.passed, true);
  const scenario = 'security_review';
  const benchmark = { schema_version: 1, cases: [{ id: securityCase.id, scenario, security_case: securityCase,
    goal: securityCase.query, expected_roles: ['security_reviewer'] }] };
  const run = { caseId: securityCase.id, repetition: 1, rawRoles: ['security_reviewer'], normalizedRoles: ['security_reviewer'],
    executedRoles, roleResults, workflowComplete: true, responseText, answerValid: true, elapsedMs: 1,
    workspaceArtifacts: [], scenarioEvidence: { scenario, valid: true, initial_artifacts: [], security_case: securityCase,
      security_benchmark_checks: evaluation.checks } };
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark, runs: [run] });
  assert.deepEqual(artifact.measurements[0].scenario_evidence.security_benchmark_checks, evaluation.checks);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark, runs: [{ ...run,
    scenarioEvidence: { ...run.scenarioEvidence, security_benchmark_checks: { ...evaluation.checks, evidence_quotes: false } } }] }), /security benchmark checks/u);
  const unsupported = evaluateSecurityWorkflowDetailed({ securityCase, before: [], after: [], executedRoles, responseText,
    roleResults: [{ ...roleResults[0], result: { ...roleResults[0].result, findings: [
      { ...roleResults[0].result.findings[0], evidence_quote: 'Invented evidence' }] } }, roleResults[1]] });
  assert.equal(unsupported.valid, false);
  assert.equal(unsupported.checks.evidence_quotes, false);
});

test('a reported complete workflow without Reporter evidence cannot pass', () => {
  const run = { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
    executedRoles: ['core', 'researcher', 'reporter'], workflowComplete: true, responseText: '',
    answerValid: null, elapsedMs: 1, roleResults: [{ role: 'reporter', result: { result: 'summary', response_text: '' } }] };
  const missingText = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [run] });
  assert.equal(missingText.summary.workflow_completed, 0);
  assert.equal(missingText.summary.successful, 0);
  const missingResult = createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, responseText: 'answer', roleResults: [] }] });
  assert.equal(missingResult.measurements[0].reporter_evidence, false);
  assert.equal(missingResult.summary.successful, 0);
  const mismatched = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run, responseText: 'answer',
    roleResults: [{ role: 'reporter', result: { result: 'summary', response_text: 'different answer' } }] }] });
  assert.equal(mismatched.summary.successful, 0);
});

test('作業ロールの完了結果が欠けた測定を成功扱いしない', () => {
  const run = { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
    executedRoles: ['core', 'researcher', 'reporter'], workflowComplete: true, responseText: 'answer',
    answerValid: true, elapsedMs: 1, roleResults: [{ role: 'reporter', result: { response_text: 'answer' } }] };
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [run] }).summary.successful, 0);
  const complete = { ...run, roleResults: [{ role: 'core', result: {} }, { role: 'researcher', result: {} }, ...run.roleResults] };
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [complete] }).summary.successful, 1);
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...complete,
    roleResults: [complete.roleResults[1], complete.roleResults[0], complete.roleResults[2]] }] }).summary.successful, 0);
});

test('実行エラーが記録された測定を成功と数えない', () => {
  const run = { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
    executedRoles: ['core', 'researcher', 'reporter'], workflowComplete: true, responseText: 'answer',
    answerValid: true, elapsedMs: 1, errorCode: 'ARTIFACT_READ_FAILED',
    roleResults: [{ role: 'reporter', result: { result: 'summary', response_text: 'answer' } }] };
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [run] });
  assert.equal(artifact.summary.successful, 0);
  assert.equal(artifact.measurements[0].error_code, 'ARTIFACT_READ_FAILED');
});

test('workspace evidence preserves BOM and binary bytes and rejects inconsistent hashes', () => {
  const bytes = Buffer.from('\uFEFFline one\r\nline two\r\n', 'utf8');
  const text = encodeWorkspaceArtifact('result.txt', bytes);
  assert.equal(text.encoding, 'utf-8');
  assert.deepEqual(Buffer.from(text.content, 'utf8'), bytes);
  const binary = Buffer.from([0xff, 0x00, 0x81]);
  const encoded = encodeWorkspaceArtifact('result.bin', binary);
  assert.equal(encoded.encoding, 'base64');
  assert.deepEqual(Buffer.from(encoded.content_base64, 'base64'), binary);
  const run = { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
    executedRoles: ['researcher'], workflowComplete: true, responseText: 'answer', answerValid: true,
    elapsedMs: 1, workspaceArtifacts: [text, encoded] };
  assert.doesNotThrow(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [run] }));
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, workspaceArtifacts: [{ ...text, content: 'changed' }] }] }), /artifact bytes/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, workspaceArtifacts: [{ ...encoded, content_base64: '!!!!' }] }] }), /artifact bytes/u);
});

test('an interrupted run records every planned measurement as missing before the first result', () => {
  const executionPlan = { caseIds: ['case-a', 'case-b'], repetitions: 2 };
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, executionPlan, runs: [] });
  assert.equal(artifact.execution_plan.complete, false);
  assert.deepEqual(artifact.execution_plan.missing, [
    { case_id: 'case-a', repetition: 1 }, { case_id: 'case-a', repetition: 2 },
    { case_id: 'case-b', repetition: 1 }, { case_id: 'case-b', repetition: 2 },
  ]);
  assert.equal(artifact.summary.attempts, 0);
  assert.equal(artifact.summary.successful, 0);
  assert.deepEqual(artifact.measurements, []);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [] }), /metadata/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    executionPlan: { caseIds: [], repetitions: 1 }, runs: [] }));
});

test('live measurement records missing planned repetitions and rejects unplanned runs', () => {
  const run = { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
    executedRoles: ['researcher'], workflowComplete: true, responseText: 'answer', answerValid: true, elapsedMs: 1 };
  const executionPlan = { caseIds: ['case-a', 'case-b'], repetitions: 2 };
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, executionPlan, runs: [run] });
  assert.equal(artifact.execution_plan.complete, false);
  assert.deepEqual(artifact.execution_plan.missing, [
    { case_id: 'case-a', repetition: 2 }, { case_id: 'case-b', repetition: 1 }, { case_id: 'case-b', repetition: 2 },
  ]);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, executionPlan,
    runs: [{ ...run, repetition: 3 }] }), /execution plan/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    executionPlan: { caseIds: ['case-b'], repetitions: 1 }, runs: [run] }), /execution plan/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    executionPlan: { caseIds: ['unknown'], repetitions: 1 }, runs: [run] }), /execution plan/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    executionPlan: { caseIds: ['case-a', 'case-a'], repetitions: 1 }, runs: [run] }), /execution plan/u);
  const complete = createCoreWorkflowMeasurementArtifact({ ...defaults,
    executionPlan: { caseIds: ['case-a'], repetitions: 1 }, runs: [run] });
  assert.equal(complete.execution_plan.complete, true);
});

test('live Core measurement records raw proposal, normalized execution, saved outputs, and separate success counts', () => {
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [
    { caseId: 'case-a', repetition: 1, rawRoles: ['researcher'], normalizedRoles: ['researcher'],
      executedRoles: ['core', 'researcher', 'reporter'], workflowComplete: true,
      roleResults: [{ role: 'core', result: {} }, { role: 'researcher', result: {} }, { role: 'reporter', result: { result: 'summary', response_text: '同じ室温でも金属は熱を速く伝えます。' } }],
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
    validationRejections: [{ category: 'verifier_criterion_evidence_missing', attempt: 1,
      validationCode: 'VERIFIER_CRITERION_EVIDENCE_MISSING', validationStage: 'workflow_policy',
      criterionIds: ['request-criterion-1'] }],
    promptAudit: [{ role: 'improver', sha256: 'e'.repeat(64), byte_length: 1024, regression_test_instruction_present: true }],
    workspaceArtifacts: [encodeWorkspaceArtifact('result.txt', Buffer.from('合成成果物', 'utf8'))],
    scenarioEvidence: { scenario: 'read_only_document_review', valid: false, initial_artifacts: [] } };
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [run] });
  assert.deepEqual(artifact.measurements[0].role_results, run.roleResults);
  assert.deepEqual(artifact.measurements[0].validation_rejections, run.validationRejections);
  assert.deepEqual(artifact.measurements[0].prompt_audit, run.promptAudit);
  const fieldRejection = { role: 'executor', category: 'structured_output_contract', attempt: 2,
    validationCode: 'ARTIFACT_EVALUATION_REPAIR_DETAIL', evaluationIndices: [4],
    fieldDiagnostic: { field: 'assessment', reason: 'detail' } };
  const withField = createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, validationRejections: [fieldRejection] }] });
  assert.deepEqual(withField.measurements[0].validation_rejections, [fieldRejection]);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run,
    validationRejections: [{ ...fieldRejection, fieldDiagnostic: { ...fieldRejection.fieldDiagnostic, text: 'PRIVATE' } }] }] }), /validation rejection/u);
  const metadata = { attempt_role: 'executor_response', finish_reason: 'length', prompt_tokens: 10,
    completion_tokens: 2048, visible_chars: 20, reasoning_chars: 80 };
  const withMetadata = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run, completionMetadata: [metadata] }] });
  assert.deepEqual(withMetadata.measurements[0].completion_metadata, [metadata]);
  const timedMetadata = { ...metadata, elapsed_ms: 42, requested_max_tokens: 512 };
  const timed = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run, completionMetadata: [timedMetadata],
    systemLoad: { cpu_count: 4, busy_fraction: 0.5, scope: 'system-wide' }, coreReplanCount: 2 }] });
  assert.deepEqual(timed.measurements[0].completion_metadata, [timedMetadata]);
  assert.equal(timed.measurements[0].system_load.busy_fraction, 0.5);
  assert.equal(timed.measurements[0].core_replan_count, 2);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run, coreReplanCount: -1 }] }), /replan/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, completionMetadata: [{ ...timedMetadata, elapsed_ms: -1 }] }] }), /completion metadata/u);
  const partial = { fields: [{ name: 'result', characters: 12, terminated: false }], truncated: true };
  const withPartial = createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, completionMetadata: [{ ...metadata, partial_json: partial }] }] });
  assert.deepEqual(withPartial.measurements[0].completion_metadata[0].partial_json, partial);
  const repairShape = { format: 'line', lineCount: 1, fieldCount: 4, detailValid: false };
  const withRepair = createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, completionMetadata: [{ ...metadata, evaluation_repair_shape: repairShape }] }] });
  assert.deepEqual(withRepair.measurements[0].completion_metadata[0].evaluation_repair_shape, repairShape);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, completionMetadata: [{ ...metadata, evaluation_repair_shape: { ...repairShape, content: 'PRIVATE' } }] }] }), /completion metadata/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, completionMetadata: [{ ...metadata,
      partial_json: { fields: [{ name: 'PRIVATE', characters: 12, terminated: false }], truncated: true } }] }] }), /completion metadata/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults,
    runs: [{ ...run, completionMetadata: [{ ...metadata, content: 'PRIVATE' }] }] }), /completion metadata/u);
  assert.deepEqual(artifact.measurements[0].verification, run.roleResults);
  assert.deepEqual(artifact.measurements[0].workspace_artifacts, run.workspaceArtifacts);
  assert.deepEqual(artifact.measurements[0].scenario_evidence, run.scenarioEvidence);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run,
    validationRejections: [{ category: 'private prompt text', attempt: 0 }] }] }), /validation rejection/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run,
    validationRejections: [{ category: 'structured_output_contract', attempt: 0, validationStage: 'raw response text' }] }] }), /validation rejection/u);
  const sectionShape = { characterCount: 511, lineCount: 4, bulletLineCount: 2, headingCount: 0,
    targetHeadingFound: false, recoveryAction: true, codeFence: false, duplicate: false };
  const rejection = { category: 'structured_output_contract', attempt: 3, sectionShape,
    role: 'executor', validationCode: 'ARTIFACT_EVALUATION_DETAIL_MISSING', evaluationIndices: [1, 3] };
  const shaped = createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run, validationRejections: [rejection] }] });
  assert.deepEqual(shaped.measurements[0].validation_rejections, [rejection]);
  const repairRejection = { ...rejection, validationCode: 'ARTIFACT_EVALUATION_REPAIR_DETAIL' };
  assert.deepEqual(createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run,
    validationRejections: [repairRejection] }] }).measurements[0].validation_rejections, [repairRejection]);
  for (const evaluationIndices of [[1, 1], [-1], [8], ['private']]) {
    assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run,
      validationRejections: [{ ...rejection, evaluationIndices }] }] }), /validation rejection/u);
  }
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run,
    validationRejections: [{ ...rejection, sectionShape: { ...sectionShape, text: 'private' } }] }] }), /validation rejection/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, runs: [{ ...run,
    promptAudit: [{ role: 'improver', sha256: 'not-a-hash', byte_length: 10, regression_test_instruction_present: true }] }] }), /prompt audit/u);
});

test('専用シナリオの証拠が欠落または回答判定と矛盾する計測を拒否する', () => {
  const scenarioBenchmark = { schema_version: 1, cases: [{ id: 'review', scenario: 'read_only_document_review',
    goal: '文書をレビュー', expected_roles: ['reviewer'] }] };
  const run = { caseId: 'review', repetition: 1, rawRoles: ['reviewer'], normalizedRoles: ['reviewer'],
    executedRoles: ['reviewer', 'reporter'], workflowComplete: true, responseText: '回答', answerValid: true, elapsedMs: 1 };
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark: scenarioBenchmark, runs: [run] }), /scenario evidence/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark: scenarioBenchmark,
    runs: [{ ...run, scenarioEvidence: { scenario: 'read_only_document_review', valid: false, initial_artifacts: [] } }] }), /scenario evidence/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark: scenarioBenchmark,
    runs: [{ ...run, scenarioEvidence: { scenario: 'read_only_document_review', valid: true, initial_artifacts: [] } }] }), /scenario evidence/u);
});

test('計測保存時に原本と回答からシナリオ判定を再計算する', () => {
  const file = { ...readOnlyReviewFixture, sha256: createHash('sha256').update(readOnlyReviewFixture.content).digest('hex') };
  const scenario = 'read_only_document_review';
  const benchmark = { schema_version: 1, cases: [{ id: 'review', scenario, goal: '資料をレビュー', expected_roles: ['reviewer'] }] };
  const run = { caseId: 'review', repetition: 1, rawRoles: ['reviewer'], normalizedRoles: ['reviewer'],
    executedRoles: ['core', 'reviewer', 'reporter'], roleResults: [{ role: 'core', result: {} },
      { role: 'reviewer', result: {} }, { role: 'reporter',
      result: { result: 'summary', response_text: 'review-note.md の30日と45日が矛盾しています。' } }], workflowComplete: true,
    responseText: 'review-note.md の30日と45日が矛盾しています。', answerValid: true, elapsedMs: 1,
    workspaceArtifacts: [file], scenarioEvidence: { scenario, valid: true, initial_artifacts: [file] } };
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark, runs: [run] }).summary.successful, 1);
  const score = createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark, runs: [run] }).measurements[0].outcome_score;
  assert.equal(score.status, 'passed');
  assert.equal(score.rubric_id, 'read_only_document_review');
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark,
    runs: [{ ...run, workspaceArtifacts: [{ ...file, content: '変更済み' }] }] }), /scenario evidence/u);
});

test('複合レビュー計測は受け入れ不合格理由を再計算して保存する', () => {
  const original = { ...improvementFixture, sha256: createHash('sha256').update(improvementFixture.content).digest('hex') };
  const scenario = 'review_to_improve';
  const benchmark = { schema_version: 1, cases: [{ id: 'review', scenario, goal: '改善案を作成', expected_roles: ['reviewer', 'improver'] }] };
  const run = { caseId: 'review', repetition: 1, rawRoles: ['reviewer', 'improver'], normalizedRoles: ['reviewer', 'improver'],
    executedRoles: ['core'], workflowComplete: false, responseText: '', answerValid: false, elapsedMs: 1,
    roleResults: [], workspaceArtifacts: [original], scenarioEvidence: { scenario, valid: false, initial_artifacts: [original] } };
  const evaluation = evaluateReviewImprovementDetailed({ scenario, before: [original], after: [original],
    executedRoles: run.executedRoles, roleResults: run.roleResults, responseText: run.responseText });
  run.scenarioEvidence.failure_reasons = evaluation.failure_reasons;
  const artifact = createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark, runs: [run] });
  assert.equal(artifact.measurements[0].scenario_evidence.valid, false);
  assert.deepEqual(artifact.measurements[0].scenario_evidence.failure_reasons, evaluation.failure_reasons);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark,
    runs: [{ ...run, scenarioEvidence: { scenario, valid: false, initial_artifacts: [original] } }] }), /failure reasons/u);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark,
    runs: [{ ...run, scenarioEvidence: { ...run.scenarioEvidence, failure_reasons: ['fabricated.failure'] } }] }), /failure reasons/u);
});

test('新しい専用シナリオも保存時に証拠と回答を再評価する', () => {
  const handoff = 'free-handoff-note.md の「処理を閉じる」は保存か完了扱いかが未定義です。変更していません。';
  const onboarding = 'onboarding-checklist.md の Wait until it clears. は it の指示対象と clears の完了条件が未定義です。変更していません。';
  const arithmetic = '2 + 2 = 4 は二つの数量を合わせた合計です。';
  for (const [scenario, fixture, answer, role] of [
    ['handoff_document_review', handoffReviewFixture, handoff, 'reviewer'],
    ['onboarding_document_review', onboardingReviewFixture, onboarding, 'reviewer'],
    ['implicit_information', null, arithmetic, 'researcher'],
  ]) {
    const files = fixture ? [{ ...fixture, sha256: createHash('sha256').update(fixture.content).digest('hex') }] : [];
    const benchmark = { schema_version: 1, cases: [{ id: 'case', scenario, goal: '合成依頼', expected_roles: [role] }] };
    const run = { caseId: 'case', repetition: 1, rawRoles: [role], normalizedRoles: [role],
      executedRoles: ['core', role, 'reporter'], workflowComplete: true, responseText: answer, answerValid: true,
      roleResults: [{ role: 'core', result: {} }, { role, result: { approved: true, findings: [answer] } }, { role: 'reporter', result: { response_text: answer } }],
      workspaceArtifacts: files, scenarioEvidence: { scenario, valid: true, initial_artifacts: files }, elapsedMs: 1 };
    assert.equal(createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark, runs: [run] }).summary.successful, 1);
    assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...defaults, benchmark,
      runs: [{ ...run, responseText: '根拠なし' }] }), /scenario evidence/u);
  }
});
