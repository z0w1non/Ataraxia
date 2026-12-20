import {
  getWorkflowStage,
  installDesignedWorkflow,
  nextWorkflowState,
  selectDirectReporterStage,
} from '../domain/workflow-model.js';
import { assertCoreWorkflowMatchesRequest, getExpectedCoreWorkflowRoles } from '../domain/core-workflow-intent.js';
import { createExecutorOutputSchema } from '../domain/executor-output-schema.js';
import { createVerifierOutputSchema } from '../domain/verifier-output-schema.js';
import { enterReporterContinuation } from '../domain/reporter-continuation.js';
import { createPromptInspectionTokenCounter } from './prompt-inspection-application.js';
import { getRequiredArtifactContract } from '../domain/workspace-artifact-contract.js';
import { getVerificationCriteria, checkVerificationEvidence, getRequestedEvaluationItems } from '../domain/verification-criteria.js';
import { getCurrentWorkspaceChanges } from '../domain/workspace-change-evidence.js';
import { assertReporterEvidence, resolveReporterLanguage, createReporterEvidenceFallback } from '../domain/reporter-evidence.js';
import { addWorkspaceCitationCatalog, getWorkspaceCitationCatalog, resolveWorkspaceCitations } from '../domain/workspace-reference-citations.js';
import { normalizeReadOnlyReviewReport, normalizeReviewImprovementReport } from '../domain/read-only-review-report.js';
import { normalizeIncompleteReporter } from '../domain/incomplete-reporter.js';
import { isModelRejectionCategory } from '../domain/model-rejection-category.js';

const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const internalRoleIds = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter']);

function validateDependencies({ executeRole, saveTask, saveState, maxWorkflowRoles, getMaxWorkflowRoles, createRequestId, now }) {
  if (typeof executeRole !== 'function') throw new TypeError('Workflow execution requires an executeRole port.');
  if (typeof saveTask !== 'function') throw new TypeError('Workflow execution requires a saveTask port.');
  if (typeof saveState !== 'function') throw new TypeError('Workflow execution requires a saveState port.');
  if ((getMaxWorkflowRoles !== undefined && typeof getMaxWorkflowRoles !== 'function')
      || (getMaxWorkflowRoles === undefined && (!Number.isSafeInteger(maxWorkflowRoles) || maxWorkflowRoles < 1))) {
    throw new RangeError('Workflow execution requires a positive maximum role count.');
  }
  if (typeof createRequestId !== 'function') throw new TypeError('Workflow execution requires a request ID provider.');
  if (typeof now !== 'function') throw new TypeError('Workflow execution requires a clock.');
}

async function compressAccumulatedContext({ config, task, state, roles, executeRole, countTokens, saveState, saveContext, signal }) {
  const settings = config.context_compression;
  if (settings?.enabled !== true) return;
  const triggerTokens = settings.trigger_tokens;
  const targetTokens = settings.target_tokens;
  const compressorId = settings.role ?? 'context_compressor';
  if (!Number.isSafeInteger(triggerTokens) || triggerTokens < 1
      || !Number.isSafeInteger(targetTokens) || targetTokens < 1
      || typeof compressorId !== 'string' || !compressorId.trim()) {
    throw new TypeError('Enabled context compression requires positive token thresholds and a role ID.');
  }
  if (typeof countTokens !== 'function') throw new TypeError('Enabled context compression requires a token counter.');
  const count = await countTokens(structuredClone(config), JSON.stringify(state.results));
  if (!Number.isSafeInteger(count) || count < 0 || count > 2_147_483_647) {
    throw new TypeError('Context token counter returned an invalid count.');
  }
  if (count <= triggerTokens) return;
  const role = roles.find((candidate) => candidate.id === compressorId);
  if (!role) throw new TypeError(`Configured context compressor role '${compressorId}' is unavailable.`);
  const result = await executeRole({
    role: structuredClone(role), availableRoles: structuredClone(roles),
    input: {
      goal: task.goal,
      context: task.context ?? '',
      constraints: Array.isArray(task.constraints) ? structuredClone(task.constraints) : [],
      latest_stage: state.history.filter((entry) => entry.status !== 'running' && entry.status !== 'failed').at(-1)?.phase ?? '',
      results: structuredClone(state.results),
      target_tokens: targetTokens,
      user_output_language: config.user_output_language ?? 'Japanese',
      internal_language: 'English',
    },
    config: structuredClone(config),
    ...(signal ? { signal } : {}),
  });
  signal?.throwIfAborted();
  state.context_summary = structuredClone(result);
  await saveState(structuredClone(state), saveContext);
}

function initialState(previousState, workflow, continueReporter = false, resume = false) {
  const base = previousState && typeof previousState === 'object' && !Array.isArray(previousState)
    ? structuredClone(previousState)
    : { cycle: 0, history: [], results: {} };
  if (!Number.isSafeInteger(base.cycle) || base.cycle < 0) throw new TypeError('Workflow cycle is invalid.');
  if (!Array.isArray(base.history)) throw new TypeError('Workflow history must be an array.');
  if (!base.results || typeof base.results !== 'object' || Array.isArray(base.results)) {
    throw new TypeError('Workflow results must be an object.');
  }
  if (resume) {
    if (continueReporter || base.phase === workflow.terminal_state
        || !workflow.stages.some((stage) => stage.id === base.phase)) {
      throw Object.assign(new Error('The workflow cannot resume from its current state.'), { code: 'WORKFLOW_RESUME_UNAVAILABLE' });
    }
    return base;
  }
  if (continueReporter) return enterReporterContinuation({ workflow }, base);
  base.phase = workflow.stages[0]?.id;
  base.core_replans_this_query = 0;
  return base;
}

function getPhaseInput(task, state, phase, roleId, workspaceMedia = []) {
  const completed = state.history.filter((entry) => entry.status !== 'running' && entry.status !== 'failed');
  const latest = completed.at(-1) ?? null;
  let phaseData = latest?.result ?? null;
  if (latest && (Array.isArray(latest.files_changed) || Array.isArray(latest.file_operations) || Array.isArray(latest.commands_run))) {
    phaseData = {
      result: latest.result,
      commands_run: latest.commands_run ?? [],
      files_changed: latest.files_changed ?? [],
      file_operations: latest.file_operations ?? [],
    };
  }
  if (roleId === 'verifier') {
    const { operations, changed } = getCurrentWorkspaceChanges(state.history);
    phaseData = { ...(phaseData ?? {}), files_changed: [...changed], file_operations: operations };
  }
  return {
    goal: task.goal,
    context: task.context ?? '',
    constraints: Array.isArray(task.constraints) ? structuredClone(task.constraints) : [],
    cycle: state.cycle,
    phase,
    phase_data: phaseData,
    ...(roleId === 'verifier' ? { required_verification_criteria: getVerificationCriteria(state.history, task) } : {}),
    ...(roleId === 'executor' ? {
      required_generation_criteria: getVerificationCriteria(state.history, task),
      required_artifact_headings: getRequiredArtifactContract(task).headings,
      required_artifact_paths: getRequiredArtifactContract(task).paths,
      required_artifact_actions: getRequiredArtifactContract(task).pathActions,
      required_artifact_max_lines: getRequiredArtifactContract(task).maxLines,
      required_artifact_bullet_labels: getRequiredArtifactContract(task).bulletLabels,
      required_artifact_bullet_count: getRequiredArtifactContract(task).bulletCount,
      required_artifact_bullets_per_heading: getRequiredArtifactContract(task).bulletsPerHeading,
    } : {}),
    latest_stage: latest?.phase ?? '',
    results: structuredClone(state.results),
    workspace_root: '.',
    workspace_files: [],
    workspace_media: structuredClone(workspaceMedia),
    available_next_stages: [],
    allowed_commands: [],
    context_summary: state.context_summary ?? null,
    ...(phase === 'Core' ? {
      available_roles: task.roles
        .filter((role) => !internalRoleIds.has(role.id))
        .map(({ id, system_prompt, purpose }) => ({ id, system_prompt, purpose })),
      required_workflow_roles: getExpectedCoreWorkflowRoles(task.goal,
        task.roles.filter((role) => !internalRoleIds.has(role.id)).map((role) => role.id)),
    } : {}),
  };
}

function timestamp(now) {
  const value = now();
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Workflow clock returned an invalid time.');
  return date.toISOString();
}

function errorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/.test(error.code) ? error.code : 'ROLE_EXECUTION_FAILED';
}

function writeDiagnostic(writer, event, workflowRunId, details) {
  if (typeof writer !== 'function' || !workflowRunId) return;
  try { writer(event, { workflow_run_id: workflowRunId, ...details }); } catch {}
}

export function createWorkflowExecutionApplication(dependencies) {
  validateDependencies(dependencies ?? {});
  const { executeRole, saveTask, saveState, commitStageResult, maxWorkflowRoles, getMaxWorkflowRoles, createRequestId, now, monotonicNow, countTokens } = dependencies;
  const activeSessions = new Set();

  return async function executeWorkflow({ projectName = '', sessionId, task, state: priorState, request, config = {}, referenceAttachments,
    mediaAttachments, conversationMessages = [], workflowRunId, continueReporter = false, resume = false, maxSteps, onPromptInspectionEvent, onWorkflowProgress, signal } = {}) {
    if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) throw new TypeError('Workflow session ID is invalid.');
    if (task === null || typeof task !== 'object' || Array.isArray(task)
        || !Array.isArray(task.roles) || !task.workflow || !Array.isArray(task.workflow.stages)) {
      throw new TypeError('Workflow execution requires a valid task definition.');
    }
    if (typeof request !== 'string' || !request.trim()) throw new TypeError('Workflow request must contain text.');
    if (mediaAttachments !== undefined && (!Array.isArray(mediaAttachments) || mediaAttachments.length > 16
        || mediaAttachments.some((path) => typeof path !== 'string' || !path.trim()))) {
      throw Object.assign(new TypeError('Workflow media attachment paths are invalid.'), { code: 'WORKSPACE_MEDIA_PATHS_INVALID' });
    }
    if (continueReporter && mediaAttachments?.length) {
      throw Object.assign(new Error('Reporter continuation does not accept media attachments.'), { code: 'REPORTER_CONTINUATION_ATTACHMENTS_FORBIDDEN' });
    }
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    if (typeof resume !== 'boolean') throw new TypeError('Workflow resume flag must be boolean.');
    if (signal !== undefined && !(signal instanceof AbortSignal)) throw new TypeError('Workflow signal must be an AbortSignal.');
    signal?.throwIfAborted();
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
    }
    if (onWorkflowProgress !== undefined && typeof onWorkflowProgress !== 'function') {
      throw new TypeError('Workflow progress observer must be a function.');
    }
    if (!Array.isArray(conversationMessages) || conversationMessages.some((message) => !message
        || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) {
      throw new TypeError('Workflow conversation messages are invalid.');
    }
    const effectiveMaxWorkflowRoles = getMaxWorkflowRoles ? await getMaxWorkflowRoles() : maxWorkflowRoles;
    if (!Number.isSafeInteger(effectiveMaxWorkflowRoles) || effectiveMaxWorkflowRoles < 1) {
      throw new RangeError('Workflow settings must define a positive maximum role count.');
    }
    const stepLimit = maxSteps ?? effectiveMaxWorkflowRoles + 2;
    if (!Number.isSafeInteger(stepLimit) || stepLimit < 1 || stepLimit > effectiveMaxWorkflowRoles + 2) {
      throw new RangeError(`Workflow maxSteps must be an integer from 1 to ${effectiveMaxWorkflowRoles + 2}.`);
    }
    if (config === null || typeof config !== 'object' || Array.isArray(config)) throw new TypeError('Workflow configuration must be an object.');
    const sessionKey = `${projectName.toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(sessionKey)) throw Object.assign(new Error('A workflow is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    activeSessions.add(sessionKey);
    writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-started', workflowRunId, {});
    try {
      const saveContext = Object.freeze({ projectName, sessionId });
      let currentTask = structuredClone(task);
      if (resume && currentTask.goal !== request) {
        throw Object.assign(new Error('A resumed workflow must use the request persisted in its task.'), { code: 'WORKFLOW_RESUME_REQUEST_MISMATCH' });
      }
      const legacyMedia = !continueReporter && mediaAttachments === undefined && currentTask.request_media_paths === undefined;
      const selectedMedia = mediaAttachments === undefined
        ? (continueReporter || currentTask.request_media_paths === undefined || currentTask.goal !== request ? [] : currentTask.request_media_paths) : mediaAttachments;
      if (!Array.isArray(selectedMedia) || selectedMedia.length > 16
          || selectedMedia.some((path) => typeof path !== 'string' || !path.trim())) {
        throw Object.assign(new TypeError('Saved workspace media paths are invalid.'), { code: 'WORKSPACE_MEDIA_PATHS_INVALID' });
      }
      if ((selectedMedia.length && typeof dependencies.prepareRoleMedia !== 'function')
          || (legacyMedia && typeof dependencies.prepareLegacyRoleMedia !== 'function')) {
        throw Object.assign(new Error('Workspace media preparation is unavailable.'), { code: 'WORKSPACE_MEDIA_READER_UNAVAILABLE' });
      }
      const preparedMediaForRequest = legacyMedia
        ? await dependencies.prepareLegacyRoleMedia({ projectName, sessionId, task: structuredClone(currentTask) })
        : selectedMedia.length && typeof dependencies.prepareRoleMedia === 'function'
        ? await dependencies.prepareRoleMedia({ projectName, sessionId, task: structuredClone(currentTask),
          paths: structuredClone(selectedMedia) }) : [];
      if (!Array.isArray(preparedMediaForRequest)) {
        throw new TypeError('Workspace media preparation returned an invalid value.');
      }
      const workspaceMediaMetadata = preparedMediaForRequest.map(({ path, mime_type, sha256, byte_length }) =>
        ({ path, mime_type, sha256, byte_length }));
      if (!continueReporter && referenceAttachments === undefined && (resume || currentTask.goal === request)
          && Array.isArray(currentTask.request_reference_paths) && currentTask.request_reference_paths.length) {
        referenceAttachments = { paths: structuredClone(currentTask.request_reference_paths),
          expectedSourceHashes: structuredClone(currentTask.request_reference_hashes ?? {}) };
      }
      if (!continueReporter) {
        if (mediaAttachments !== undefined || (!legacyMedia && currentTask.request_media_paths !== undefined)) {
          currentTask.request_media_paths = structuredClone(selectedMedia);
        }
        if (!resume && currentTask.goal !== request && referenceAttachments === undefined) {
          if (currentTask.request_reference_paths !== undefined) currentTask.request_reference_paths = [];
          if (currentTask.request_reference_hashes !== undefined) currentTask.request_reference_hashes = {};
        }
        currentTask.goal = request;
      }
      if (!resume && !continueReporter) {
        if (config.core_workflow_enabled === false) currentTask = selectDirectReporterStage(currentTask);
        else if (currentTask.workflow.stages[0]?.id === 'DirectReport') {
          const core = currentTask.workflow.stages.find((stage) => stage.id === 'Core' && stage.role === 'core');
          if (!core) throw new TypeError('Core stage is required to enable the Core workflow.');
          currentTask.workflow.stages = [core, ...currentTask.workflow.stages.filter((stage) => stage.id !== core.id)];
        }
      }
      let currentState = initialState(priorState, currentTask.workflow, continueReporter, resume);
      if (continueReporter) {
        writeDiagnostic(dependencies.writeDiagnostic, 'reporter_continuation_started', workflowRunId,
          { phase: currentState.phase, cycle: currentState.cycle });
      }
      let stepsCompletedThisCall = 0;
      await saveTask(structuredClone(currentTask), saveContext);
      await saveState(structuredClone(currentState), saveContext);

      for (let step = 0; step < stepLimit; step += 1) {
        signal?.throwIfAborted();
        if (currentState.phase === currentTask.workflow.terminal_state) break;
        const stage = getWorkflowStage(currentTask.workflow, currentState.phase);
        if (!stage) throw new Error(`Workflow stage '${currentState.phase}' is not defined.`);
        if (stage.role === 'executor'
            && (typeof dependencies.validateStageResult !== 'function' || typeof commitStageResult !== 'function')) {
          throw Object.assign(new Error('Executor stage requires workspace validation and change adapters.'), {
            code: 'EXECUTOR_ADAPTER_REQUIRED',
          });
        }
        const role = currentTask.roles.find((candidate) => candidate.id === stage.role);
        if (!role) throw new Error(`Workflow role '${stage.role}' is not defined.`);
        const entry = {
          timestamp: timestamp(now), cycle: currentState.cycle, phase: stage.id,
          role: stage.role, status: 'running', result: null,
        };
        currentState.history.push(entry);
        await saveState(structuredClone(currentState), saveContext);
        onWorkflowProgress?.({ phase: stage.id, role: stage.role, heading: stage.display_name ?? role.display_name ?? stage.role, status: 'running' });
        writeDiagnostic(dependencies.writeDiagnostic, 'workflow-role-started', workflowRunId,
          { role: stage.role, phase: stage.id });
        try {
          const inspectTokens = onPromptInspectionEvent && typeof countTokens === 'function'
            ? createPromptInspectionTokenCounter({ countTokens, onPromptInspectionEvent, now: monotonicNow }) : countTokens;
          await compressAccumulatedContext({ config, task: currentTask, state: currentState,
            roles: currentTask.roles, executeRole,
            countTokens: inspectTokens ? (countConfig, value) => inspectTokens(countConfig, value,
              { phase: stage.id, role: stage.role }) : undefined,
            saveState, saveContext, signal });
          signal?.throwIfAborted();
          // 直接回答には以前の作業結果を混ぜず、会話履歴は別の入力経路で渡す。
          const roleState = stage.id === 'DirectReport'
            ? { ...currentState, history: [], results: {} } : currentState;
          const baseInput = getPhaseInput(currentTask, roleState, stage.id, stage.role, workspaceMediaMetadata);
          const allowedCommands = stage.role === 'executor'
            ? (typeof dependencies.getAllowedCommands === 'function'
              ? await dependencies.getAllowedCommands(structuredClone(currentTask)) : [])
            : [];
          if (stage.role === 'executor') baseInput.allowed_commands = allowedCommands.map(
            ({ id, executable, arguments_regex }) => ({ id, executable, arguments_regex }));
          let input = typeof dependencies.prepareRoleInput === 'function'
            ? await dependencies.prepareRoleInput({ projectName, sessionId, task: structuredClone(currentTask),
              state: structuredClone(currentState), stage: structuredClone(stage), input: baseInput,
              ...(referenceAttachments === undefined ? {} : { referenceAttachments: structuredClone(referenceAttachments) }) })
            : baseInput;
          if (Array.isArray(input.workspace_reference_evidence)) {
            entry.workspace_reference_evidence = structuredClone(input.workspace_reference_evidence);
          }
          const citationCatalog = stage.role === 'reporter' ? getWorkspaceCitationCatalog(roleState.history) : [];
          if (citationCatalog.length) input = addWorkspaceCitationCatalog(input, citationCatalog);
          const validateExecutorOutput = stage.role === 'executor'
            ? async (candidate) => dependencies.validateStageResult({ projectName, sessionId,
              task: structuredClone(currentTask), stage: structuredClone(stage), result: structuredClone(candidate),
              state: structuredClone(currentState) })
            : undefined;
          const validateVerifierOutput = stage.role === 'verifier' ? async (candidate) => {
            if (candidate?.verified !== true) return;
            const missing = checkVerificationEvidence(getVerificationCriteria(currentState.history, currentTask),
              Array.isArray(candidate.evidence) ? candidate.evidence : []);
            if (missing.length) throw Object.assign(new Error(`Provide exactly one evidence entry beginning with [ID] for each required criterion. Correct missing, duplicate or unknown IDs: ${missing.join(', ')}.`), {
              code: 'VERIFIER_CRITERION_EVIDENCE_MISSING', criterionIds: missing,
            });
          } : undefined;
          const reporterLanguage = stage.role === 'reporter'
            ? resolveReporterLanguage(currentTask, config.user_output_language ?? 'Japanese') : undefined;
          const validateReporterOutput = stage.role === 'reporter' ? (candidate) => {
            const bounded = normalizeIncompleteReporter(candidate, currentTask, roleState, reporterLanguage);
            let report = bounded === candidate
              ? normalizeReviewImprovementReport(normalizeReadOnlyReviewReport(bounded, currentTask, roleState, input.workspace_files, reporterLanguage),
                currentTask, roleState, input.workspace_files, reporterLanguage) : bounded;
            if (typeof report?.response_text === 'string') {
              const response_text = resolveWorkspaceCitations(report.response_text, citationCatalog);
              if (response_text !== report.response_text) report = { ...report, response_text };
            }
            const validation = assertReporterEvidence(report, roleState, reporterLanguage, currentTask);
            return validation?.normalizedResult ? validation : report === candidate ? validation : { normalizedResult: report };
          } : undefined;
          signal?.throwIfAborted();
          let result = await executeRole({ role: structuredClone(role), availableRoles: structuredClone(currentTask.roles), input,
            conversationMessages: structuredClone(conversationMessages),
            config: structuredClone(reporterLanguage ? { ...config, user_output_language: reporterLanguage } : config),
            ...(signal ? { signal } : {}),
            ...(continueReporter ? { trailingUserMessage: request } : {}),
            phase: stage.id, ...(onPromptInspectionEvent ? { onPromptInspectionEvent } : {}),
            onValidationRejection: ({ category, attempt, validationCode, validationStage, criterionIds,
              expectedCount, actualCount, duplicateCount, sectionShape, evaluationIndices, fieldDiagnostic }) => {
              if (isModelRejectionCategory(category)
                  && Number.isSafeInteger(attempt) && attempt >= 0) {
                writeDiagnostic(dependencies.writeDiagnostic, 'model_validation_rejected', workflowRunId, { role: stage.role, category, attempt,
                  ...(typeof validationCode === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(validationCode) ? { validation_code: validationCode } : {}),
                  ...(typeof validationStage === 'string' && /^[a-z][a-z0-9_]{0,63}$/u.test(validationStage) ? { validation_stage: validationStage } : {}),
                  ...(Number.isSafeInteger(expectedCount) && expectedCount >= 0 ? { expected_count: expectedCount } : {}),
                  ...(Number.isSafeInteger(actualCount) && actualCount >= 0 ? { actual_count: actualCount } : {}),
                  ...(Number.isSafeInteger(duplicateCount) && duplicateCount >= 0 ? { duplicate_count: duplicateCount } : {}),
                  ...(validationCode === 'ARTIFACT_EVALUATION_REPAIR_DETAIL'
                    && ['assessment', 'conclusion', 'failure_handling'].includes(fieldDiagnostic?.field)
                    && ['empty', 'format', 'detail', 'unverified_claim'].includes(fieldDiagnostic?.reason)
                    ? { field_diagnostic: { field: fieldDiagnostic.field, reason: fieldDiagnostic.reason } } : {}),
                  ...(stage.role === 'executor' && ['ARTIFACT_EVALUATION_DETAIL_MISSING', 'ARTIFACT_EVALUATION_REPAIR_DETAIL'].includes(validationCode)
                    && Array.isArray(evaluationIndices) && evaluationIndices.length > 0 && evaluationIndices.length <= 8
                    && new Set(evaluationIndices).size === evaluationIndices.length
                    && evaluationIndices.every((index) => Number.isSafeInteger(index) && index >= 0 && index < 8)
                    ? { evaluation_indices: evaluationIndices } : {}),
                  ...(sectionShape && ['characterCount', 'lineCount', 'bulletLineCount', 'headingCount']
                    .every((key) => Number.isSafeInteger(sectionShape[key]) && sectionShape[key] >= 0)
                    && ['targetHeadingFound', 'recoveryAction', 'codeFence', 'duplicate'].every((key) => typeof sectionShape[key] === 'boolean')
                    ? { section_shape: { characterCount: sectionShape.characterCount, lineCount: sectionShape.lineCount,
                      bulletLineCount: sectionShape.bulletLineCount, headingCount: sectionShape.headingCount,
                      targetHeadingFound: sectionShape.targetHeadingFound, recoveryAction: sectionShape.recoveryAction,
                      codeFence: sectionShape.codeFence, duplicate: sectionShape.duplicate } } : {}),
                  ...(Array.isArray(criterionIds) && criterionIds.every((id) => typeof id === 'string'
                    && (/^(?:request|plan)-criterion-\d+$/u.test(id) || id === 'invalid-evidence'))
                    ? { criterion_ids: criterionIds.slice(0, 32) } : {}) });
              }
            },
            ...(validateExecutorOutput || validateVerifierOutput || validateReporterOutput
              ? { validateResult: validateExecutorOutput ?? validateVerifierOutput ?? validateReporterOutput } : {}),
            ...(stage.role === 'reporter' ? { createFallbackResult: () => createReporterEvidenceFallback(roleState, reporterLanguage) } : {}),
            ...(stage.role === 'executor' ? { outputSchema: createExecutorOutputSchema(role.output_schema, allowedCommands,
              getRequiredArtifactContract(currentTask), input.workspace_files ?? [], getRequestedEvaluationItems(currentTask)) } : {}),
            ...(stage.role === 'verifier' ? { outputSchema: createVerifierOutputSchema(role.output_schema,
              getVerificationCriteria(currentState.history, currentTask)) } : {}),
            ...(stage.role === 'core' ? { outputSchema: coreOutputSchema(role.output_schema, effectiveMaxWorkflowRoles,
              input.required_workflow_roles) } : {}),
            ...(preparedMediaForRequest.length ? { workspaceMedia: structuredClone(preparedMediaForRequest) } : {}) });
          signal?.throwIfAborted();
          if (stage.role === 'verifier' && typeof dependencies.validateVerifierResult === 'function') {
            result = await dependencies.validateVerifierResult({ projectName, sessionId,
              task: structuredClone(currentTask), stage: structuredClone(stage), state: structuredClone(currentState),
              input: structuredClone(input), result: structuredClone(result),
              language: resolveReporterLanguage(currentTask, config.user_output_language ?? 'Japanese') });
          }
          let stageCommit = { files_changed: [], file_operations: [], commands_run: [] };
          if (stage.role === 'core') {
            assertCoreWorkflowMatchesRequest(currentTask.goal, result,
              currentTask.roles.filter((candidate) => !internalRoleIds.has(candidate.id)).map((candidate) => candidate.id));
            const plannedRoles = result.workflow.roles.map((item) => item.role);
            writeDiagnostic(dependencies.writeDiagnostic, 'core_workflow_install_started', workflowRunId,
              { planned_role_count: plannedRoles.length, planned_roles: plannedRoles });
            try {
              currentTask = installDesignedWorkflow(currentTask, result, {
                maxWorkflowRoles: effectiveMaxWorkflowRoles,
                state: currentState,
                createRequestId,
              });
            } catch (error) {
              writeDiagnostic(dependencies.writeDiagnostic, 'core_workflow_install_failed', workflowRunId,
                { error_code: errorCode(error) });
              throw error;
            }
            currentState.core_request_id = currentTask.workflow.core_request_id;
            await saveTask(structuredClone(currentTask), saveContext);
            const nextStage = currentTask.workflow.stages.find((candidate) => candidate.id === stage.id);
            writeDiagnostic(dependencies.writeDiagnostic, 'core_workflow_installed', workflowRunId,
              { stage_count: currentTask.workflow.stages.length,
                stage_ids: currentTask.workflow.stages.map((candidate) => candidate.id),
                next_stage: nextStage?.default_next ?? '' });
          }
          if (stage.role === 'executor') {
            const validation = await dependencies.validateStageResult({ projectName, sessionId,
              task: structuredClone(currentTask), stage: structuredClone(stage), result: structuredClone(result),
              state: structuredClone(currentState) });
            signal?.throwIfAborted();
            stageCommit = await commitStageResult({ task: structuredClone(currentTask), stage: structuredClone(stage),
              result: structuredClone(result), state: structuredClone(currentState), validation, ...(signal ? { signal } : {}) });
            signal?.throwIfAborted();
            if (!stageCommit || !Array.isArray(stageCommit.files_changed) || !Array.isArray(stageCommit.commands_run)
                || (stageCommit.file_operations !== undefined && !Array.isArray(stageCommit.file_operations))) {
              throw new TypeError('Executor commit adapter returned an invalid result.');
            }
          }
          entry.status = 'complete';
          entry.result = structuredClone(result);
          entry.files_changed = structuredClone(stageCommit.files_changed);
          entry.file_operations = structuredClone(stageCommit.file_operations ?? []);
          entry.commands_run = structuredClone(stageCommit.commands_run);
          const completedStage = getWorkflowStage(currentTask.workflow, stage.id);
          currentState = nextWorkflowState(currentState, currentTask.workflow, completedStage, result);
          currentState.history[currentState.history.length - 1] = entry;
          await saveState(structuredClone(currentState), saveContext);
          onWorkflowProgress?.({ phase: stage.id, role: stage.role, heading: stage.display_name ?? role.display_name ?? stage.role,
            status: 'complete', body: typeof result.role_text === 'string' ? result.role_text : '' });
          stepsCompletedThisCall += 1;
          writeDiagnostic(dependencies.writeDiagnostic, 'workflow-role-completed', workflowRunId,
            { role: stage.role, phase: stage.id });
        } catch (error) {
          entry.status = 'failed';
          entry.error_code = errorCode(error);
          writeDiagnostic(dependencies.writeDiagnostic, 'workflow-role-failed', workflowRunId,
            { role: stage.role, phase: stage.id, error_code: entry.error_code });
          await saveState(structuredClone(currentState), saveContext);
          throw error;
        }
      }
      if (currentState.phase !== currentTask.workflow.terminal_state) {
        writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-paused', workflowRunId,
          { phase: currentState.phase, completed_steps: stepsCompletedThisCall });
        return { task: currentTask, state: currentState, complete: false, steps_completed: stepsCompletedThisCall };
      }
      const reporter = [...currentState.history].reverse().find((entry) => entry.role === 'reporter' && entry.status === 'complete');
      if (typeof reporter?.result?.response_text !== 'string' || !reporter.result.response_text.trim()) {
        throw Object.assign(new Error('Completed workflow has no Reporter final answer.'), { code: 'REPORTER_RESULT_MISSING' });
      }
      writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-completed', workflowRunId,
        { final_phase: currentState.phase });
      return { task: currentTask, state: currentState, complete: true, steps_completed: stepsCompletedThisCall,
        response_text: reporter.result.response_text };
    } catch (error) {
      writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-failed', workflowRunId,
        { error_code: errorCode(error) });
      throw error;
    } finally {
      activeSessions.delete(sessionKey);
    }
  };
}

function coreOutputSchema(source, maximum, requiredRoles = []) {
  const schema = structuredClone(source);
  const roles = schema?.properties?.workflow?.properties?.roles;
  if (!roles || roles.type !== 'array') throw new TypeError('Core output schema must define workflow.roles as an array.');
  if (!Array.isArray(requiredRoles) || requiredRoles.some((role) => typeof role !== 'string' || !role.trim())
      || new Set(requiredRoles).size !== requiredRoles.length) {
    throw new TypeError('Core required workflow roles must be unique nonempty IDs.');
  }
  roles.maxItems = requiredRoles.length > 0 && requiredRoles.length <= maximum ? requiredRoles.length : maximum;
  if (requiredRoles.length > 0) {
    const roleSchema = roles.items?.properties?.role;
    if (!roleSchema || roleSchema.type !== 'string') {
      throw new TypeError('Core output schema must define workflow.roles[].role as a string.');
    }
    roleSchema.enum = [...requiredRoles];
    if (requiredRoles.length <= maximum) roles.minItems = requiredRoles.length;
  }
  return schema;
}
