import { isFinalAnswerRole } from '../../src/domain/workflow-model.js';
import { evaluateDirectAnswer } from './direct-answer-scenario.js';
import { evaluateReadOnlyReview, evaluateHandoffReview, evaluateOnboardingReview } from './read-only-review-scenario.js';
import { evaluateImplicitWorkflow } from './implicit-information-answer-contract.js';
import { evaluateReviewImprovement, evaluateReviewImprovementDetailed } from './review-improvement-scenario.js';
import { evaluateSecurityWorkflowDetailed } from './security-workflow-scenario.js';
import { evaluateComplexWorkflow } from './complex-workflow-scenario.js';
import { evaluateCommandWorkflow, trustedCommandScenario } from './command-workflow-scenario.js';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { isPartialJsonShape, isEvaluationRepairShape } from './partial-json-shape.js';
import { scoreCoreWorkflowOutcome } from './core-workflow-outcome-score.js';
import { assessClarificationProbe } from './live-workflow-evidence.js';

const sha256Pattern = /^[a-f0-9]{64}$/u;
const validationStages = new Set(['model_response', 'output_schema', 'role_summary', 'researcher_findings',
  'reporter_answer', 'reporter_markdown', 'role_contract', 'workflow_policy', 'normalized_output_schema']);

export function encodeWorkspaceArtifact(path, bytes) {
  if (typeof path !== 'string' || !Buffer.isBuffer(bytes)) throw new TypeError('Workspace artifact requires a path and bytes.');
  let content;
  try { content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { content = null; }
  return { path, sha256: createHash('sha256').update(bytes).digest('hex'), byte_length: bytes.length,
    ...(content === null ? { encoding: 'base64', content_base64: bytes.toString('base64') }
      : { encoding: 'utf-8', content }) };
}

function validateWorkspaceArtifacts(artifacts) {
  if (artifacts === undefined) return;
  if (!Array.isArray(artifacts)) throw new TypeError('Workspace artifact bytes are invalid.');
  const paths = new Set();
  for (const item of artifacts) {
    if (!item || typeof item.path !== 'string' || !item.path || item.path.includes('\\')
        || item.path.split('/').some((part) => !part || part === '.' || part === '..') || paths.has(item.path)
        || !sha256Pattern.test(item.sha256 ?? '')) throw new TypeError('Workspace artifact bytes are invalid.');
    paths.add(item.path);
    let bytes;
    if ((item.encoding === 'utf-8' || item.encoding === undefined) && typeof item.content === 'string'
        && item.content_base64 === undefined) bytes = Buffer.from(item.content, 'utf8');
    else if (item.encoding === 'base64' && typeof item.content_base64 === 'string' && item.content === undefined) {
      bytes = Buffer.from(item.content_base64, 'base64');
      if (bytes.toString('base64') !== item.content_base64) throw new TypeError('Workspace artifact bytes are invalid.');
    }
    if (!bytes || (item.byte_length !== undefined && item.byte_length !== bytes.length)
        || createHash('sha256').update(bytes).digest('hex') !== item.sha256) {
      throw new TypeError('Workspace artifact bytes are inconsistent.');
    }
  }
}

function roleList(value, label) {
  if (!Array.isArray(value) || value.some((role) => typeof role !== 'string' || !role.trim())) {
    throw new TypeError(`${label} must be an array of nonempty role IDs.`);
  }
  return [...value];
}

function exactRoles(actual, expected) {
  return actual.length === expected.length && actual.every((role, index) => role === expected[index]);
}

function summarize(name, rows) {
  const rawExact = rows.filter((row) => row.raw_exact).length;
  const normalizedExact = rows.filter((row) => row.normalized_exact).length;
  const executedExact = rows.filter((row) => row.executed_exact).length;
  const workflowCompleted = rows.filter((row) => row.workflow_complete).length;
  const answerChecked = rows.filter((row) => row.answer_valid !== null).length;
  const answerValid = rows.filter((row) => row.answer_valid === true).length;
  const successful = rows.filter((row) => row.successful).length;
  return { name, attempts: rows.length, raw_exact: rawExact, normalized_exact: normalizedExact, executed_exact: executedExact,
    workflow_completed: workflowCompleted, answer_checked: answerChecked, answer_valid: answerValid,
    successful, raw_exact_percent: rows.length ? Math.round(rawExact * 1000 / rows.length) / 10 : 0,
    normalized_exact_percent: rows.length ? Math.round(normalizedExact * 1000 / rows.length) / 10 : 0,
    successful_percent: rows.length ? Math.round(successful * 1000 / rows.length) / 10 : 0 };
}

function summarizeGroups(rows, field, valueOf = (row) => row[field]) {
  const groups = new Map();
  for (const row of rows) {
    const name = valueOf(row);
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  return [...groups.keys()].sort((left, right) => left.localeCompare(right, 'en'))
    .map((name) => summarize(name, groups.get(name)));
}

export function createCoreWorkflowMeasurementArtifact({ benchmarkFile, benchmarkSha256, benchmark,
  modelName, modelSha256, koboldCppVersion = '', executableSha256, seed, generationSettings,
  warmupCount, createdUtc, elapsedMs, executionPlan, runs } = {}) {
  if (![benchmarkSha256, modelSha256, executableSha256].every((value) => sha256Pattern.test(value ?? ''))) {
    throw new TypeError('Core live measurement requires valid SHA-256 metadata.');
  }
  if (typeof benchmarkFile !== 'string' || !benchmarkFile.trim() || !sha256Pattern.test(benchmarkSha256)
      || !benchmark || benchmark.schema_version !== 1 || !Array.isArray(benchmark.cases)
      || typeof modelName !== 'string' || !modelName.trim() || !sha256Pattern.test(modelSha256)
      || !sha256Pattern.test(executableSha256)
      || !Number.isSafeInteger(seed) || seed < -1
      || !generationSettings || typeof generationSettings !== 'object' || Array.isArray(generationSettings)
      || !Number.isSafeInteger(warmupCount) || warmupCount < 0 || warmupCount > 85
      || typeof createdUtc !== 'string' || !Number.isFinite(Date.parse(createdUtc))
      || !Number.isSafeInteger(elapsedMs) || elapsedMs < 0
      || !Array.isArray(runs) || (runs.length === 0 && executionPlan === undefined)) {
    throw new TypeError('Core live measurement metadata is invalid.');
  }
  const casesById = new Map();
  for (const item of benchmark.cases) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || casesById.has(item.id)
        || !Array.isArray(item.expected_roles) || item.expected_roles.some((role) => typeof role !== 'string')) {
      throw new TypeError('Core live measurement benchmark case is invalid.');
    }
    casesById.set(item.id, item);
  }
  if (executionPlan !== undefined && (!executionPlan || !Array.isArray(executionPlan.caseIds)
      || !executionPlan.caseIds.length || new Set(executionPlan.caseIds).size !== executionPlan.caseIds.length
      || executionPlan.caseIds.some((id) => !casesById.has(id))
      || !Number.isSafeInteger(executionPlan.repetitions) || executionPlan.repetitions < 1
      || executionPlan.repetitions > 10)) {
    throw new TypeError('Core live measurement execution plan is invalid.');
  }
  const plannedCases = executionPlan ? new Set(executionPlan.caseIds) : null;
  const seenRepetitions = new Set();
  const measurements = runs.map((run) => {
    if (!run || typeof run.caseId !== 'string' || !casesById.has(run.caseId)) {
      throw new TypeError(`Core live measurement references an unknown benchmark case: ${run?.caseId ?? ''}`);
    }
    if (!Number.isSafeInteger(run.repetition) || run.repetition < 1) throw new TypeError('Core live measurement repetition is invalid.');
    if (executionPlan && (!plannedCases.has(run.caseId) || run.repetition > executionPlan.repetitions)) {
      throw new TypeError('Core live measurement run is outside the execution plan.');
    }
    const repetitionKey = `${run.caseId}\0${run.repetition}`;
    if (seenRepetitions.has(repetitionKey)) throw new TypeError(`Core live measurement has a duplicate repetition: ${run.caseId}/${run.repetition}`);
    seenRepetitions.add(repetitionKey);
    if (run.promptAudit !== undefined && (!Array.isArray(run.promptAudit)
        || run.promptAudit.some((entry) => !entry || typeof entry !== 'object' || Array.isArray(entry)
          || Object.keys(entry).some((key) => !['role', 'sha256', 'byte_length', 'regression_test_instruction_present'].includes(key))
          || typeof entry.role !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/u.test(entry.role)
          || !sha256Pattern.test(entry.sha256 ?? '') || !Number.isSafeInteger(entry.byte_length) || entry.byte_length < 1
          || typeof entry.regression_test_instruction_present !== 'boolean'))) {
      throw new TypeError('Core live measurement prompt audit is invalid.');
    }
    if (typeof run.workflowComplete !== 'boolean' || typeof run.responseText !== 'string'
        || !(run.answerValid === null || typeof run.answerValid === 'boolean')
        || !Number.isSafeInteger(run.elapsedMs) || run.elapsedMs < 0
        || (run.roleResults !== undefined && !Array.isArray(run.roleResults))
        || (run.validationRejections !== undefined && (!Array.isArray(run.validationRejections)
          || run.validationRejections.some((item) => !item || typeof item !== 'object' || Array.isArray(item)
            || Object.keys(item).some((key) => !['role', 'category', 'attempt', 'validationCode', 'validationStage', 'criterionIds', 'expectedCount', 'actualCount', 'duplicateCount', 'sectionShape', 'evaluationIndices', 'fieldDiagnostic'].includes(key))
            || (item.role !== undefined && (typeof item.role !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/u.test(item.role)))
            || typeof item.category !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/u.test(item.category)
            || !Number.isSafeInteger(item.attempt) || item.attempt < 0
            || (item.validationCode !== undefined && (typeof item.validationCode !== 'string' || !/^[A-Z0-9_-]{1,64}$/u.test(item.validationCode)))
            || (item.validationStage !== undefined && !validationStages.has(item.validationStage))
            || ['expectedCount', 'actualCount', 'duplicateCount'].some((key) => item[key] !== undefined
              && (!Number.isSafeInteger(item[key]) || item[key] < 0))
            || (item.fieldDiagnostic !== undefined && (item.role !== 'executor'
              || item.validationCode !== 'ARTIFACT_EVALUATION_REPAIR_DETAIL' || !item.fieldDiagnostic
              || typeof item.fieldDiagnostic !== 'object' || Array.isArray(item.fieldDiagnostic)
              || Object.keys(item.fieldDiagnostic).some((key) => !['field', 'reason'].includes(key))
              || !['assessment', 'conclusion', 'failure_handling'].includes(item.fieldDiagnostic.field)
              || !['empty', 'format', 'detail', 'unverified_claim'].includes(item.fieldDiagnostic.reason)))
            || (item.evaluationIndices !== undefined && (item.role !== 'executor'
              || !['ARTIFACT_EVALUATION_DETAIL_MISSING', 'ARTIFACT_EVALUATION_REPAIR_DETAIL'].includes(item.validationCode) || !Array.isArray(item.evaluationIndices)
              || !item.evaluationIndices.length || item.evaluationIndices.length > 8
              || new Set(item.evaluationIndices).size !== item.evaluationIndices.length
              || item.evaluationIndices.some((index) => !Number.isSafeInteger(index) || index < 0 || index >= 8)))
            || (item.sectionShape !== undefined && (!item.sectionShape || typeof item.sectionShape !== 'object'
              || Array.isArray(item.sectionShape) || Object.keys(item.sectionShape).some((key) =>
                !['characterCount', 'lineCount', 'bulletLineCount', 'headingCount', 'targetHeadingFound', 'recoveryAction', 'codeFence', 'duplicate'].includes(key))
              || ['characterCount', 'lineCount', 'bulletLineCount', 'headingCount'].some((key) =>
                !Number.isSafeInteger(item.sectionShape[key]) || item.sectionShape[key] < 0)
              || ['targetHeadingFound', 'recoveryAction', 'codeFence', 'duplicate'].some((key) => typeof item.sectionShape[key] !== 'boolean')))
            || (item.criterionIds !== undefined && (!Array.isArray(item.criterionIds)
              || item.criterionIds.length > 32 || item.criterionIds.some((id) => typeof id !== 'string'
                || (!/^(?:request|plan)-criterion-\d+$/u.test(id) && id !== 'invalid-evidence')))))))
        || (run.workspaceArtifacts !== undefined && !Array.isArray(run.workspaceArtifacts))
        || (run.scenarioEvidence !== undefined && (run.scenarioEvidence === null || typeof run.scenarioEvidence !== 'object'
          || Array.isArray(run.scenarioEvidence)))
        || (run.errorCode !== undefined && (typeof run.errorCode !== 'string' || !/^[A-Z0-9_-]{1,64}$/u.test(run.errorCode)))) {
      throw new TypeError(`Core live measurement result or validation rejection is invalid: ${run.caseId}/${run.repetition}`);
    }
    if (run.coreReplanCount !== undefined && (!Number.isSafeInteger(run.coreReplanCount) || run.coreReplanCount < 0)) {
      throw new TypeError('Core replan count is invalid.');
    }
    if (run.completionPortCalls !== undefined && (!Number.isSafeInteger(run.completionPortCalls)
        || run.completionPortCalls < 0 || (Array.isArray(run.completionMetadata)
          && run.completionPortCalls < run.completionMetadata.length))) {
      throw new TypeError('Invalid completion port call count.');
    }
    if (run.completionMetadata !== undefined && (!Array.isArray(run.completionMetadata)
        || run.completionMetadata.length > 256 || run.completionMetadata.some(item => !item
          || typeof item !== 'object' || Array.isArray(item)
          || Object.keys(item).some(key => !['attempt_role', 'finish_reason', 'prompt_tokens', 'completion_tokens', 'visible_chars', 'reasoning_chars', 'partial_json', 'evaluation_repair_shape', 'elapsed_ms', 'requested_max_tokens'].includes(key))
          || ['elapsed_ms', 'requested_max_tokens'].some(key => item[key] !== undefined && item[key] !== null
            && (!Number.isSafeInteger(item[key]) || item[key] < 0))
          || (item.partial_json !== undefined && (item.finish_reason !== 'length' || !isPartialJsonShape(item.partial_json)))
          || (item.evaluation_repair_shape !== undefined && !isEvaluationRepairShape(item.evaluation_repair_shape))
          || typeof item.attempt_role !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/u.test(item.attempt_role)
          || !['stop', 'length', 'tool_calls', 'content_filter', 'function_call', 'unknown'].includes(item.finish_reason)
          || ['prompt_tokens', 'completion_tokens'].some(key => item[key] !== null && (!Number.isSafeInteger(item[key]) || item[key] < 0))
          || ['visible_chars', 'reasoning_chars'].some(key => !Number.isSafeInteger(item[key]) || item[key] < 0)))) {
      throw new TypeError('Invalid completion metadata.');
    }
    const rawRoles = roleList(run.rawRoles, 'Raw Core proposal');
    const normalizedRoles = roleList(run.normalizedRoles, 'Normalized workflow');
    const executedRoles = roleList(run.executedRoles, 'Executed workflow');
    const item = casesById.get(run.caseId);
    if (item.scenario && (!run.scenarioEvidence || run.scenarioEvidence.scenario !== item.scenario
        || typeof run.scenarioEvidence.valid !== 'boolean' || !Array.isArray(run.scenarioEvidence.initial_artifacts)
        || typeof run.answerValid !== 'boolean' || (run.answerValid && !run.scenarioEvidence.valid))) {
      throw new TypeError(`Core live measurement scenario evidence is missing or inconsistent: ${run.caseId}`);
    }
    if (item.scenario) {
      if (item.scenario === 'command_execution' && run.scenarioEvidence.expected_command !== trustedCommandScenario().expectedCommand) {
        throw new TypeError(`Core live measurement scenario evidence has an inconsistent command: ${run.caseId}`);
      }
      if (item.scenario === 'security_review' && (!item.security_case
          || !isDeepStrictEqual(item.security_case, run.scenarioEvidence.security_case))) {
        throw new TypeError(`Core live measurement scenario evidence has an inconsistent security rubric: ${run.caseId}`);
      }
      if (item.scenario === 'direct_answer' && (run.scenarioEvidence.answer_kind !== item.answer_kind
          || !['greeting', 'arithmetic'].includes(item.answer_kind))) {
        throw new TypeError(`Core live measurement direct answer contract is inconsistent: ${run.caseId}`);
      }
      const evidence = { scenario: item.scenario, before: run.scenarioEvidence.initial_artifacts,
        after: run.workspaceArtifacts, executedRoles, roleResults: run.roleResults, responseText: run.responseText,
        securityCase: item.security_case, expectedCommand: run.scenarioEvidence.expected_command };
      const reviewEvaluation = ['review_to_improve', 'review_to_apply'].includes(item.scenario)
        ? evaluateReviewImprovementDetailed(evidence) : null;
      const securityEvaluation = item.scenario === 'security_review' ? evaluateSecurityWorkflowDetailed(evidence) : null;
      const complexEvaluation = ['complex_migration', 'complex_data_import'].includes(item.scenario)
        ? evaluateComplexWorkflow(evidence) : null;
      const clarificationEvaluation = item.scenario === 'clarification_probe' ? assessClarificationProbe({
        workflow: { complete: run.workflowComplete, pause_reason: run.scenarioEvidence.pause_reason,
          state: { clarification: { status: run.scenarioEvidence.clarification_status,
            questions: run.roleResults?.find((entry) => entry.role === 'core')?.result?.clarification_questions } } },
        before: run.scenarioEvidence.initial_artifacts, after: run.workspaceArtifacts, executedRoles,
      }) : null;
      const evaluate = item.scenario === 'direct_answer' ? input => evaluateDirectAnswer({ ...input, answerKind: item.answer_kind })
        : item.scenario === 'clarification_probe' ? () => clarificationEvaluation.valid
        : item.scenario === 'read_only_document_review' ? evaluateReadOnlyReview
        : item.scenario === 'handoff_document_review' ? evaluateHandoffReview
          : item.scenario === 'onboarding_document_review' ? evaluateOnboardingReview
            : item.scenario === 'implicit_information' ? (input) => evaluateImplicitWorkflow({ ...input, scenario: 'arithmetic' })
              : ['review_to_improve', 'review_to_apply'].includes(item.scenario) ? evaluateReviewImprovement
          : complexEvaluation ? () => complexEvaluation.valid
          : item.scenario === 'security_review' ? () => securityEvaluation.valid
            : item.scenario === 'command_execution' ? evaluateCommandWorkflow : null;
      if (!evaluate || (reviewEvaluation?.valid ?? evaluate(evidence)) !== run.scenarioEvidence.valid) {
        throw new TypeError(`Core live measurement scenario evidence failed independent verification: ${run.caseId}`);
      }
      if (clarificationEvaluation && ['waiting', 'language_question', 'no_effects'].some(
        (key) => clarificationEvaluation[key] !== run.scenarioEvidence[key])) {
        throw new TypeError(`Core live measurement clarification evidence is inconsistent: ${run.caseId}`);
      }
      if (complexEvaluation && !isDeepStrictEqual(complexEvaluation.failure_reasons, run.scenarioEvidence.failure_reasons)) {
        throw new TypeError(`Core live measurement complex scenario failure reasons are inconsistent: ${run.caseId}`);
      }
      if (reviewEvaluation && (!Array.isArray(run.scenarioEvidence.failure_reasons)
          || !isDeepStrictEqual(reviewEvaluation.failure_reasons, run.scenarioEvidence.failure_reasons))) {
        throw new TypeError(`Core live measurement scenario failure reasons are missing or inconsistent: ${run.caseId}`);
      }
      if (securityEvaluation && !isDeepStrictEqual(securityEvaluation.checks, run.scenarioEvidence.security_benchmark_checks)) {
        throw new TypeError(`Core live measurement security benchmark checks are missing or inconsistent: ${run.caseId}`);
      }
    }
    validateWorkspaceArtifacts(run.workspaceArtifacts);
    if (run.scenarioEvidence) validateWorkspaceArtifacts(run.scenarioEvidence.initial_artifacts);
    const expectedRoles = [...item.expected_roles];
    const rawExact = exactRoles(rawRoles, expectedRoles);
    const normalizedExact = exactRoles(normalizedRoles, expectedRoles);
    const internalRoles = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter', 'charactor', 'answer']);
    const executedWorkRoles = executedRoles.filter((role) => !internalRoles.has(role));
    const executedExact = exactRoles(executedWorkRoles, expectedRoles);
    const reporterResult = run.roleResults?.at(-1);
    const reporterEvidence = isFinalAnswerRole(executedRoles.at(-1)) && reporterResult?.role === executedRoles.at(-1)
      && typeof reporterResult.result?.response_text === 'string' && reporterResult.result.response_text.trim().length > 0
      && reporterResult.result.response_text === run.responseText;
    const roleResultEvidence = Array.isArray(run.roleResults) && run.roleResults.length === executedRoles.length
      && run.roleResults.every((entry, index) => entry?.role === executedRoles[index]
        && entry.result !== null && typeof entry.result === 'object' && !Array.isArray(entry.result));
    const workflowComplete = run.workflowComplete && reporterEvidence && roleResultEvidence;
    const outcomeScore = scoreCoreWorkflowOutcome(item.scenario, run.scenarioEvidence?.initial_artifacts,
      run.workspaceArtifacts, run.workflowComplete);
    const clarificationPassed = item.scenario === 'clarification_probe' && !run.workflowComplete
      && roleResultEvidence && executedRoles.length === 1 && executedRoles[0] === 'core'
      && run.scenarioEvidence?.scenario === 'clarification_probe' && run.scenarioEvidence.valid === true
      && run.scenarioEvidence.waiting === true && run.scenarioEvidence.language_question === true
      && run.scenarioEvidence.no_effects === true;
    const successful = (rawExact || clarificationPassed) && normalizedExact && executedExact && (workflowComplete || clarificationPassed)
      && (outcomeScore === null || outcomeScore.passed)
      && run.answerValid !== false && run.errorCode === undefined;
    return {
      id: item.id, repetition: run.repetition, split: item.split ?? 'unspecified',
      language: item.language ?? 'unspecified', intent: item.intent ?? 'unspecified',
      hint_mode: Array.isArray(item.hint_roles) && item.hint_roles.length ? 'hinted' : 'unhinted',
      goal: item.goal, expected_roles: expectedRoles,
      hint_roles: Array.isArray(item.hint_roles) ? [...item.hint_roles] : [],
      raw_proposal_roles: rawRoles, normalized_roles: normalizedRoles, executed_roles: executedRoles,
      executed_work_roles: executedWorkRoles, raw_exact: rawExact, normalized_exact: normalizedExact,
      executed_exact: executedExact, role_result_evidence: roleResultEvidence,
      role_results: structuredClone(run.roleResults ?? []),
      ...(run.validationRejections === undefined ? {} : { validation_rejections: structuredClone(run.validationRejections) }),
      ...(run.promptAudit === undefined ? {} : { prompt_audit: structuredClone(run.promptAudit) }),
      ...(run.completionMetadata === undefined ? {} : { completion_metadata: structuredClone(run.completionMetadata) }),
      ...(run.completionPortCalls === undefined ? {} : { completion_port_calls: run.completionPortCalls }),
      ...(run.systemLoad === undefined ? {} : { system_load: structuredClone(run.systemLoad) }),
      ...(run.coreReplanCount === undefined ? {} : { core_replan_count: run.coreReplanCount }),
      verification: (run.roleResults ?? []).filter((entry) => entry?.role === 'verifier'),
      workspace_artifacts: structuredClone(run.workspaceArtifacts ?? []),
      ...(run.scenarioEvidence ? { scenario_evidence: structuredClone(run.scenarioEvidence) } : {}),
      ...(outcomeScore ? { outcome_score: outcomeScore } : {}),
      workflow_reported_complete: run.workflowComplete, workflow_complete: workflowComplete,
      reporter_evidence: reporterEvidence, response_text: run.responseText,
      answer_valid: run.answerValid, elapsed_ms: run.elapsedMs,
      ...(run.errorCode ? { error_code: run.errorCode } : {}), successful,
      ...(run.patchFailure ? { patch_failure: run.patchFailure } : {}),
    };
  });
  const summary = summarize('all', measurements);
  const missing = [];
  if (executionPlan) {
    for (const caseId of executionPlan.caseIds) {
      for (let repetition = 1; repetition <= executionPlan.repetitions; repetition += 1) {
        if (!seenRepetitions.has(`${caseId}\0${repetition}`)) missing.push({ case_id: caseId, repetition });
      }
    }
  }
  return {
    result_schema_version: 1,
    created_utc: createdUtc,
    benchmark_file: benchmarkFile,
    benchmark_schema_version: benchmark.schema_version,
    benchmark_sha256: benchmarkSha256,
    model_name: modelName,
    model_sha256: modelSha256,
    koboldcpp_version: koboldCppVersion,
    koboldcpp_executable_sha256: executableSha256,
    seed,
    warmup_count: warmupCount,
    generation_settings: structuredClone(generationSettings),
    execution_plan: executionPlan ? { case_ids: [...executionPlan.caseIds], repetitions: executionPlan.repetitions,
      complete: missing.length === 0, missing } : null,
    elapsed_ms: elapsedMs,
    summary: { ...summary, case_count: new Set(measurements.map(({ id }) => id)).size },
    by_split: summarizeGroups(measurements, 'split'),
    by_language: summarizeGroups(measurements, 'language'),
    by_intent: summarizeGroups(measurements, 'intent'),
    by_hint_mode: summarizeGroups(measurements, 'hint_mode'),
    measurements,
  };
}
