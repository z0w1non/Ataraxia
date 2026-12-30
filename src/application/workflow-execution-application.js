import { createWorkflowRequestBudget } from '../domain/workflow-request-budget.js';
import {
  assertWorkflowStageTransitions,
  getWorkflowStage,
  installDesignedWorkflow,
  nextWorkflowState,
  resolveWorkflowTransition,
  selectDirectReporterStage,
  shouldReplanAfterVerification,
} from '../domain/workflow-model.js';
import { assertRoleDefinition } from '../domain/role-contract.js';
import { requestInterpretationSchema, validateRequestInterpretation } from '../domain/request-interpretation.js';
import { createExecutorOutputSchema } from '../domain/executor-output-schema.js';
import { createVerifierOutputSchema } from '../domain/verifier-output-schema.js';
import { isFinalAnswerRole, withAnswerContract } from '../domain/workflow-model.js';
import { enterReporterContinuation } from '../domain/reporter-continuation.js';
import { createPromptInspectionTokenCounter } from './prompt-inspection-application.js';
import { getRequiredArtifactContract } from '../domain/workspace-artifact-contract.js';
import { getVerificationCriteria, checkVerificationEvidence, getRequestedEvaluationItems } from '../domain/verification-criteria.js';
import { getCurrentWorkspaceChanges } from '../domain/workspace-change-evidence.js';
import { assertReporterEvidence, resolveReporterLanguage, createReporterEvidenceFallback } from '../domain/reporter-evidence.js';
import { addWorkspaceCitationCatalog, getWorkspaceCitationCatalog, resolveWorkspaceCitations } from '../domain/workspace-reference-citations.js';
import { normalizeIncompleteReporter } from '../domain/incomplete-reporter.js';
import { createStructuredStateReportSchema, readStructuredStateProposal } from '../domain/structured-state-workflow.js';
import { createConfigurationChangeReportSchema, readConfigurationChangeProposal } from '../domain/configuration-change-proposal.js';
import { isModelRejectionCategory } from '../domain/model-rejection-category.js';
import { getWorkflowEvidenceProvenance, withWorkflowEvidenceProvenance } from '../domain/workflow-evidence-provenance.js';
import { createPendingWorkflowClarification, resolvePendingWorkflowClarification } from './workflow-clarification-application.js';
import { MAX_WORKFLOW_CLARIFICATION_QUESTIONS } from '../domain/workflow-clarification.js';
import { createConversationSelectorRole, selectConversationContext } from './conversation-context-selection.js';

const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const internalRoleIds = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter', 'charactor', 'answer']);

function sameWorkflowBudgetLimits(saved, current) {
  const keys = ['max_model_calls', 'max_generated_tokens', 'max_elapsed_ms'];
  return saved && current && typeof saved === 'object' && typeof current === 'object'
    && Object.keys(saved).every((key) => keys.includes(key))
    && Object.keys(current).every((key) => keys.includes(key))
    && keys.every((key) => saved[key] === current[key]);
}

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

async function compressAccumulatedContext({ config, task, state, roles, executeRole, countTokens, hashText,
  resolveSystemPrompt, saveState, saveContext, signal }) {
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
  const evidenceProvenance = getWorkflowEvidenceProvenance(state.history, state.results, state.core_replan_history_start);
  const input = {
    goal: task.goal,
    context: withWorkflowEvidenceProvenance(task.context, evidenceProvenance),
    constraints: Array.isArray(task.constraints) ? structuredClone(task.constraints) : [],
    latest_stage: state.history.filter((entry) => entry.status !== 'running' && entry.status !== 'failed').at(-1)?.phase ?? '',
    results: structuredClone(state.results),
    target_tokens: targetTokens,
    user_output_language: config.user_output_language ?? 'Japanese',
    internal_language: 'English',
  };
  // ロールのプロンプトは実行時に外部の定義から解決される。
  const prompt = typeof hashText === 'function' && typeof resolveSystemPrompt === 'function'
    ? await resolveSystemPrompt(structuredClone(role)) : null;
  signal?.throwIfAborted();
  let fingerprint = typeof prompt === 'string' && prompt.trim()
    ? hashText(JSON.stringify({ version: 2, cycle: state.cycle, role, roles, input, config, prompt })) : null;
  if (typeof prompt === 'string' && prompt.trim()
      && (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/u.test(fingerprint))) {
    throw new TypeError('Context compression fingerprint is invalid.');
  }
  const saved = state.context_summary;
  if (fingerprint && saved?.source_fingerprint === fingerprint
      && typeof saved.compressed_context === 'string' && saved.compressed_context.trim()) {
    const savedTokens = await countTokens(structuredClone(config), saved.compressed_context);
    signal?.throwIfAborted();
    if (Number.isSafeInteger(savedTokens) && savedTokens > 0 && savedTokens <= targetTokens) return;
  }
  if (config.workflow_budget) {
    state.workflow_budget_pending = true;
    await saveState(structuredClone(state), saveContext);
  }
  let result;
  try {
    result = await executeRole({
    role: structuredClone(role), availableRoles: structuredClone(roles),
    input,
    config: structuredClone(config),
    ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (config.workflow_budget) {
      state.workflow_budget_pending = false;
      await saveState(structuredClone(state), saveContext);
    }
    throw error;
  }
  if (config.workflow_budget) state.workflow_budget_pending = false;
  signal?.throwIfAborted();
  if (typeof result?.compressed_context !== 'string' || !result.compressed_context.trim()) {
    throw Object.assign(new Error('Context compression returned an empty summary.'), {
      code: 'WORKFLOW_CONTEXT_SUMMARY_INVALID',
    });
  }
  const summaryTokens = await countTokens(structuredClone(config), result.compressed_context);
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(summaryTokens) || summaryTokens < 1 || summaryTokens > targetTokens) {
    throw Object.assign(new Error('Context compression returned a summary outside the token target.'), {
      code: 'WORKFLOW_CONTEXT_SUMMARY_INVALID',
    });
  }
  if (fingerprint) {
    try {
      if (await resolveSystemPrompt(structuredClone(role)) !== prompt) fingerprint = null;
    } catch { fingerprint = null; }
    signal?.throwIfAborted();
  }
  // 出典はモデルの記述から受け取らず、圧縮対象の構造から記録する。
  state.context_summary = { ...structuredClone(result), source_fingerprint: fingerprint,
    source_stages: Object.keys(state.results), source_cycle: state.cycle,
    evidence_provenance: evidenceProvenance };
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
  if (base.history.some((entry) => entry?.role === 'executor'
      && ['pending', 'committed'].includes(entry.effect_state) && entry.status !== 'complete')) {
    throw Object.assign(new Error('A previous workspace effect requires reconciliation before execution.'), {
      code: 'WORKFLOW_EFFECT_RECONCILIATION_REQUIRED',
    });
  }
  if (resume) {
    if (continueReporter || base.phase === workflow.terminal_state
        || !workflow.stages.some((stage) => stage.id === base.phase)) {
      throw Object.assign(new Error('The workflow cannot resume from its current state.'), { code: 'WORKFLOW_RESUME_UNAVAILABLE' });
    }
    base.core_replans_this_query ??= 0;
    base.core_replan_history_start ??= 0;
    if (!Number.isSafeInteger(base.core_replans_this_query) || base.core_replans_this_query < 0
        || !Number.isSafeInteger(base.core_replan_history_start) || base.core_replan_history_start < 0
        || base.core_replan_history_start > base.history.length) {
      throw new TypeError('Workflow replan history is invalid.');
    }
    return base;
  }
  if (continueReporter) return enterReporterContinuation({ workflow }, base);
  base.phase = workflow.stages[0]?.id;
  base.core_replans_this_query = 0;
  base.core_replan_history_start = base.history.length;
  base.context_summary = null;
  delete base.clarification;
  delete base.workflow_budget_usage;
  delete base.workflow_budget_pending;
  delete base.workflow_budget_limits;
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
    context: state.history.some((entry) => entry?.status === 'complete') || Object.keys(state.results).length
      ? withWorkflowEvidenceProvenance(task.context, getWorkflowEvidenceProvenance(state.history, state.results,
        state.core_replan_history_start)) : task.context ?? '',
    constraints: Array.isArray(task.constraints) ? structuredClone(task.constraints) : [],
    ...(roleId !== 'core' && task.interpretation ? { interpretation: structuredClone(task.interpretation) } : {}),
    cycle: state.cycle,
    phase,
    phase_data: phaseData,
    ...(state.clarification?.status === 'answered'
      ? { clarification_answers: structuredClone(state.clarification.answers) } : {}),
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
    context_summary: state.context_summary ? (({ source_fingerprint, ...summary }) => summary)(state.context_summary) : null,
    ...(phase === 'Core' ? {
      // 保存済みの旧Core契約が要求する項目には、強制ロールを指定せず空配列を渡す。
      ...(task.roles.find(role => role.id === 'core')?.input_schema?.required?.includes('required_workflow_roles')
        ? { required_workflow_roles: [] } : {}),
      available_roles: task.roles
        .filter((role) => !internalRoleIds.has(role.id))
        .map(({ id, system_prompt, purpose, after_if_selected, substitutes_for }) => ({ id, system_prompt, purpose,
          ...(substitutes_for?.length ? { substitutes_for } : {}),
          ...(after_if_selected?.length ? { after_if_selected } : {}) })),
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

function readClock(clock) {
  try {
    const value = typeof clock === 'function' ? clock() : null;
    return Number.isFinite(value) ? value : null;
  } catch { return null; }
}

function elapsedSince(clock, start) {
  const end = readClock(clock);
  return start === null || end === null || end < start ? null : Math.round(end - start);
}

export function createWorkflowExecutionApplication(dependencies) {
  validateDependencies(dependencies ?? {});
  const { executeRole, saveTask, saveState, commitStageResult, maxWorkflowRoles, getMaxWorkflowRoles, createRequestId, now, monotonicNow, countTokens } = dependencies;
  const activeSessions = new Set();

  return async function executeWorkflow({ projectName = '', sessionId, task, state: priorState, request, config = {}, referenceAttachments,
    mediaAttachments, conversationMessages = [], workflowRunId, permissionRequestId, continueReporter = false, resume = false,
    clarification, clarificationResponse, maxSteps, onPromptInspectionEvent, onWorkflowProgress, signal, initialBudgetUsage } = {}) {
    if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) throw new TypeError('Workflow session ID is invalid.');
    if (task === null || typeof task !== 'object' || Array.isArray(task)
        || !Array.isArray(task.roles) || !task.workflow || !Array.isArray(task.workflow.stages)) {
      throw new TypeError('Workflow execution requires a valid task definition.');
    }
    if (typeof request !== 'string') throw new TypeError('Workflow request must be a string.');
    if (mediaAttachments !== undefined && (!Array.isArray(mediaAttachments) || mediaAttachments.length > 16
        || mediaAttachments.some((path) => typeof path !== 'string' || !path.trim()))) {
      throw Object.assign(new TypeError('Workflow media attachment paths are invalid.'), { code: 'WORKSPACE_MEDIA_PATHS_INVALID' });
    }
    if (continueReporter && mediaAttachments?.length) {
      throw Object.assign(new Error('Reporter continuation does not accept media attachments.'), { code: 'REPORTER_CONTINUATION_ATTACHMENTS_FORBIDDEN' });
    }
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    if (typeof resume !== 'boolean') throw new TypeError('Workflow resume flag must be boolean.');
    if (clarification !== undefined && (resume || continueReporter)
        || clarificationResponse !== undefined && (!resume || continueReporter)) {
      throw Object.assign(new Error('Workflow clarification is not valid for this operation.'), {
        code: 'WORKFLOW_CLARIFICATION_REJECTED',
      });
    }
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
    const configuredReplans = task.workflow.max_core_replans_per_query ?? 2;
    const boundedReplans = Number.isSafeInteger(configuredReplans) && configuredReplans >= 0
      ? Math.min(configuredReplans, effectiveMaxWorkflowRoles) : 0;
    const stepLimit = maxSteps ?? (effectiveMaxWorkflowRoles + 2) * (boundedReplans + 1);
    if (!Number.isSafeInteger(stepLimit) || stepLimit < 1 || (maxSteps !== undefined && stepLimit > effectiveMaxWorkflowRoles + 2)) {
      throw new RangeError(`Workflow maxSteps must be an integer from 1 to ${effectiveMaxWorkflowRoles + 2}.`);
    }
    if (config === null || typeof config !== 'object' || Array.isArray(config)) throw new TypeError('Workflow configuration must be an object.');
    const budgetLimits = config.workflow_budget === undefined ? undefined : structuredClone(config.workflow_budget);
    const hasSavedBudget = priorState?.workflow_budget_usage !== undefined || priorState?.workflow_budget_limits !== undefined
      || priorState?.workflow_budget_pending === true;
    if (resume && (budgetLimits !== undefined || hasSavedBudget)
        && (!priorState?.workflow_budget_usage || !sameWorkflowBudgetLimits(priorState?.workflow_budget_limits, budgetLimits)
        || (budgetLimits?.max_elapsed_ms !== undefined && priorState.workflow_budget_usage.elapsed_ms === undefined)
        || priorState?.workflow_budget_pending === true
        || (Array.isArray(priorState.history) && priorState.history.at(-1)?.status === 'running'))) {
      throw Object.assign(new Error('Workflow budget limits or usage require reconciliation before resuming.'), {
        code: 'WORKFLOW_BUDGET_RECONCILIATION_REQUIRED',
      });
    }
    if (initialBudgetUsage !== undefined && (resume || continueReporter || budgetLimits === undefined)) {
      throw new TypeError('Initial workflow budget usage is invalid.');
    }
    const modelBudget = createWorkflowRequestBudget(budgetLimits, monotonicNow,
      resume ? priorState?.workflow_budget_usage : initialBudgetUsage);
    const sessionKey = `${projectName.toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(sessionKey)) throw Object.assign(new Error('A workflow is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
    activeSessions.add(sessionKey);
    writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-started', workflowRunId, {});
    const totalStart = readClock(monotonicNow);
    let runStatus = 'failed';
    // 各段階は包含時間を記録し、入力や例外本文を記録しない。
    const measure = async (stage, operation, details = {}) => {
      const start = readClock(monotonicNow);
      let status = 'failed';
      try {
        const result = await operation();
        status = 'passed';
        return result;
      } finally {
        writeDiagnostic(dependencies.writeDiagnostic, 'workflow_stage_timing', workflowRunId, {
          stage, status: signal?.aborted ? 'cancelled' : status, elapsed_ms: elapsedSince(monotonicNow, start), ...details,
        });
      }
    };
    const recordBudget = (state) => {
      if (state && typeof state === 'object') {
        if (modelBudget) {
          state.workflow_budget_usage = modelBudget.snapshot();
          state.workflow_budget_limits = structuredClone(budgetLimits);
        } else {
          delete state.workflow_budget_usage;
          delete state.workflow_budget_limits;
          delete state.workflow_budget_pending;
        }
      }
      return state;
    };
    const timedSaveState = (...args) => {
      recordBudget(args[0]);
      return measure('persistence', () => saveState(...args));
    };
    const timedSaveTask = (...args) => measure('persistence', () => saveTask(...args));
    const timedExecuteRole = (args) => measure('role_execution', () => executeRole({ ...args, ...(modelBudget ? { modelBudget } : {}),
      onModelTiming: ({ status, elapsed_ms } = {}) => {
        if (!['passed', 'failed', 'cancelled'].includes(status)) return;
        writeDiagnostic(dependencies.writeDiagnostic, 'workflow_stage_timing', workflowRunId, {
          stage: 'model_request', role: args.role.id, status,
          elapsed_ms: Number.isSafeInteger(elapsed_ms) && elapsed_ms >= 0 ? elapsed_ms : null,
        });
      },
    }),
      { role: args.role.id, ...(args.phase ? { phase: args.phase } : {}) }).catch(error => {
        if (error && typeof error === 'object' && Object.isExtensible(error)) {
          error.workflowStage = 'role_execution'; error.workflowRole = args.role.id;
        }
        throw error;
      });
    try {
      const saveContext = Object.freeze({ projectName, sessionId });
      let currentTask = withAnswerContract(structuredClone(task));
      if (resume && currentTask.goal !== request) {
        throw Object.assign(new Error('A resumed workflow must use the request persisted in its task.'), { code: 'WORKFLOW_RESUME_REQUEST_MISMATCH' });
      }
      const contextSize = config.override?.context_size;
      const responseTokens = config.override?.max_tokens ?? config.override?.max_completion_tokens;
      const originalConversationMessages = conversationMessages;
      if (conversationMessages.length && typeof countTokens === 'function'
          && Number.isSafeInteger(contextSize) && Number.isSafeInteger(responseTokens)) {
        // 履歴は検証と回答の入力にも複製されるため、利用可能枠の一部を割り当てる。
        const tokenBudget = Math.floor((contextSize - responseTokens) / 4);
        const responseParameter = config.override.max_tokens === undefined ? 'max_completion_tokens' : 'max_tokens';
        const selectorConfig = { ...structuredClone(config), context_compression: { enabled: false },
          generation_profiles: { enabled: false }, roleplay: undefined, project_common_prompt: undefined,
          session_common_prompt: undefined, agent_common_prompt: undefined, agent_profile_prompt: undefined, prompt_components: [],
          override: { ...structuredClone(config.override), [responseParameter]: Math.min(responseTokens, 512) } };
        delete selectorConfig.override[responseParameter === 'max_tokens' ? 'max_completion_tokens' : 'max_tokens'];
        conversationMessages = await selectConversationContext({ messages: conversationMessages, request, tokenBudget, signal,
          countText: value => countTokens(structuredClone(config), value, { signal }),
          selectBatch: async (items, goal) => {
            const result = await timedExecuteRole({ role: createConversationSelectorRole(items.length), availableRoles: structuredClone(currentTask.roles),
              input: { goal, context: JSON.stringify(items) }, config: selectorConfig, conversationMessages: [],
              ...(signal ? { signal } : {}) });
            return [...new Set(result.indices)];
          } });
      }
      const conversationContextReduced = conversationMessages !== originalConversationMessages;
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
        ? await dependencies.prepareLegacyRoleMedia({ projectName, sessionId, workflowRunId, permissionRequestId, task: structuredClone(currentTask) })
        : selectedMedia.length && typeof dependencies.prepareRoleMedia === 'function'
        ? await dependencies.prepareRoleMedia({ projectName, sessionId, workflowRunId, permissionRequestId, task: structuredClone(currentTask),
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
        if (config.core_workflow_enabled === false) currentTask = selectDirectReporterStage(currentTask, 'answer');
        else if (currentTask.workflow.stages[0]?.id === 'DirectReport') {
          const core = currentTask.workflow.stages.find((stage) => stage.id === 'Core' && stage.role === 'core');
          if (!core) throw new TypeError('Core stage is required to enable the Core workflow.');
          currentTask.workflow.stages = [core, ...currentTask.workflow.stages.filter((stage) => stage.id !== core.id)];
        }
      }
      let resumeState = priorState;
      if (resume && priorState?.phase === currentTask.workflow.waiting_state && priorState?.clarification) {
        resumeState = resolvePendingWorkflowClarification(priorState, currentTask.workflow, clarificationResponse);
        // 通常の再開検査には保存済みの未実行段階を渡す。
        if (resumeState.phase === currentTask.workflow.waiting_state) {
          resumeState = { ...resumeState, phase: resumeState.clarification.resume_phase };
        }
      } else if (clarificationResponse !== undefined) {
        throw Object.assign(new Error('No matching workflow clarification is waiting.'), {
          code: 'WORKFLOW_CLARIFICATION_REJECTED',
        });
      }
      let currentState = initialState(resumeState, currentTask.workflow, continueReporter, resume);
      if (clarification !== undefined) {
        currentState = createPendingWorkflowClarification(clarification, currentState, currentTask.workflow);
      } else if (resume && priorState?.phase === currentTask.workflow.waiting_state
          && ['waiting', 'cancelled'].includes(currentState.clarification?.status)) {
        currentState.phase = currentTask.workflow.waiting_state;
      }
      if (continueReporter) {
        writeDiagnostic(dependencies.writeDiagnostic, 'reporter_continuation_started', workflowRunId,
          { phase: currentState.phase, cycle: currentState.cycle });
      }
      let stepsCompletedThisCall = 0;
      await timedSaveTask(structuredClone(currentTask), saveContext);
      await timedSaveState(structuredClone(currentState), saveContext);

      if (currentState.phase === currentTask.workflow.waiting_state && currentState.clarification) {
        runStatus = 'paused';
        return { task: currentTask, state: recordBudget(currentState), complete: false, steps_completed: 0,
          pause_reason: currentState.clarification.status === 'cancelled' ? 'clarification_cancelled' : 'waiting' };
      }

      for (let step = 0; step < stepLimit; step += 1) {
        signal?.throwIfAborted();
        if (currentState.phase === currentTask.workflow.terminal_state) break;
        if ([currentTask.workflow.waiting_state, currentTask.workflow.replan_state]
          .some((phase) => typeof phase === 'string' && phase === currentState.phase)) break;
        const stage = getWorkflowStage(currentTask.workflow, currentState.phase);
        if (!stage) throw new Error(`Workflow stage '${currentState.phase}' is not defined.`);
        assertWorkflowStageTransitions(currentTask.workflow, stage);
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
          role: stage.role, status: 'running', result: null, retry_count: 0, retry_limit: config.json_retry_limit ?? 0,
        };
        const stageStart = readClock(monotonicNow);
        currentState.history.push(entry);
        await timedSaveState(structuredClone(currentState), saveContext);
        onWorkflowProgress?.({ phase: stage.id, role: stage.role, role_name: role.display_name ?? stage.role, heading: stage.display_name ?? role.display_name ?? stage.role,
          status: 'running', retry_count: entry.retry_count, retry_limit: entry.retry_limit });
        writeDiagnostic(dependencies.writeDiagnostic, 'workflow-role-started', workflowRunId,
          { role: stage.role, phase: stage.id });
        try {
          const inspectTokens = onPromptInspectionEvent && typeof countTokens === 'function'
            ? createPromptInspectionTokenCounter({ countTokens, onPromptInspectionEvent, now: monotonicNow }) : countTokens;
          if (stage.id !== 'DirectReport') await compressAccumulatedContext({ config, task: currentTask, state: currentState,
            roles: currentTask.roles, executeRole: timedExecuteRole,
            countTokens: inspectTokens ? (countConfig, value) => inspectTokens(countConfig, value,
              { phase: stage.id, role: stage.role }) : undefined,
            hashText: dependencies.hashText, resolveSystemPrompt: dependencies.resolveSystemPrompt,
            saveState: timedSaveState, saveContext, signal });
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
            ? await measure('input_preparation', () => dependencies.prepareRoleInput({ projectName, sessionId, workflowRunId, permissionRequestId, task: structuredClone(currentTask),
              state: structuredClone(roleState), stage: structuredClone(stage), input: baseInput,
              ...(signal ? { signal } : {}),
              onReferenceTiming: ({ status, elapsed_ms } = {}) => {
                if (!['passed', 'failed', 'cancelled'].includes(status)) return;
                writeDiagnostic(dependencies.writeDiagnostic, 'workflow_stage_timing', workflowRunId, {
                  stage: 'reference_retrieval', role: stage.role, phase: stage.id, status,
                  elapsed_ms: Number.isSafeInteger(elapsed_ms) && elapsed_ms >= 0 ? elapsed_ms : null,
                });
              },
              ...(referenceAttachments === undefined ? {} : { referenceAttachments: structuredClone(referenceAttachments) }) }))
            : baseInput;
          if (Array.isArray(input.workspace_reference_evidence)) {
            entry.workspace_reference_evidence = structuredClone(input.workspace_reference_evidence);
          }
          const citationCatalog = isFinalAnswerRole(stage.role) ? getWorkspaceCitationCatalog(roleState.history) : [];
          if (citationCatalog.length) input = addWorkspaceCitationCatalog(input, citationCatalog);
          const validateCoreOutput = stage.role === 'core' ? async candidate => {
            if (candidate?.interpretation !== undefined) validateRequestInterpretation(candidate.interpretation);
            const roles = candidate?.workflow?.roles;
            const questions = candidate?.clarification_questions;
            if (Array.isArray(questions) && questions.length) {
              if (!Array.isArray(roles) || roles.length) throw Object.assign(
                new Error('When clarification is required, return questions and an empty workflow.roles array.'), { code: 'WORKFLOW_INVALID' });
              return;
            }
            if (!Array.isArray(roles) || roles.length > effectiveMaxWorkflowRoles) {
              throw Object.assign(new Error('Return an array of available work roles within the configured limit.'),
                { code: 'WORKFLOW_INVALID' });
            }
            if (roles.length && Array.isArray(candidate?.interpretation?.modes)
                && !candidate.interpretation.modes.includes('work')) {
              throw Object.assign(new Error('Work roles require a distinct requested work outcome. For conversation or roleplay alone, return no work roles.'),
                { code: 'WORKFLOW_INVALID' });
            }
            const workRoles = currentTask.roles.filter(role => !internalRoleIds.has(role.id));
            if (roles.some(item => !workRoles.some(role => role.id === item?.role)
                || typeof item.display_name !== 'string' || !item.display_name.trim())) {
              throw Object.assign(new Error('Use only available work role IDs and nonempty display names.'), { code: 'WORKFLOW_INVALID' });
            }
            const selected = new Set(roles.map(item => item.role));
            const completed = new Set();
            for (const item of roles) {
              const after = workRoles.find(role => role.id === item.role)?.after_if_selected ?? [];
              if (!Array.isArray(after) || after.some(id => selected.has(id) && !completed.has(id))) {
                throw Object.assign(new Error('Follow the selected roles’ declared ordering dependencies.'), { code: 'WORKFLOW_INVALID' });
              }
              completed.add(item.role);
            }
            if (currentState.core_replans_this_query && roles.some(item => item.role === 'executor')) {
              throw Object.assign(new Error('A verification replan cannot start an Executor stage.'), { code: 'WORKFLOW_REPLAN_EFFECT_FORBIDDEN' });
            }
          } : undefined;
          const validateExecutorOutput = stage.role === 'executor'
            ? async (candidate) => dependencies.validateStageResult({ projectName, sessionId, workflowRunId, permissionRequestId,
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
            if (candidate.evidence?.some((entry) => typeof entry === 'string' && entry.includes('[[artifact-quote]]'))
                && typeof dependencies.validateVerifierResult === 'function') {
              await dependencies.validateVerifierResult({ projectName, sessionId, workflowRunId, permissionRequestId, task: structuredClone(currentTask),
                stage: structuredClone(stage), state: structuredClone(currentState), input: structuredClone(input),
                result: structuredClone(candidate), language: resolveReporterLanguage(currentTask, config.user_output_language ?? 'Japanese') });
            }
          } : undefined;
          const reporterLanguage = isFinalAnswerRole(stage.role)
            ? resolveReporterLanguage(currentTask, config.user_output_language ?? 'Japanese') : undefined;
          const validateReporterOutput = isFinalAnswerRole(stage.role) ? (candidate) => {
            if (config.configuration_setting_references?.length) {
              readConfigurationChangeProposal(candidate.configuration_changes, config.configuration_setting_references);
            }
            if (config.structured_state?.definitions?.length) {
              readStructuredStateProposal(config.structured_state, candidate.structured_state_changes, workflowRunId);
            }
            const bounded = normalizeIncompleteReporter(candidate, currentTask, roleState, reporterLanguage);
            let report = bounded;
            if (typeof report?.response_text === 'string') {
              const response_text = resolveWorkspaceCitations(report.response_text, citationCatalog);
              if (response_text !== report.response_text) report = { ...report, response_text };
            }
            const validation = assertReporterEvidence(report, roleState, reporterLanguage, currentTask);
            return validation?.normalizedResult ? validation : report === candidate ? validation : { normalizedResult: report };
          } : undefined;
          signal?.throwIfAborted();
          const executionRole = structuredClone(role);
          if (input.clarification_answers) {
            executionRole.input_schema.properties.clarification_answers = { type: 'array', items: {
              type: 'object', additionalProperties: false, required: ['id', 'value'],
              properties: { id: { type: 'string' }, value: { type: 'string' } },
            } };
          }
          let result = await timedExecuteRole({ role: executionRole, availableRoles: structuredClone(currentTask.roles), input,
            ...(isFinalAnswerRole(stage.role) ? { qualityReview: true,
              onAnswerQuality: value => { entry.answer_quality = structuredClone(value); } } : {}),
            conversationMessages: structuredClone(conversationMessages),
            ...(conversationContextReduced ? { conversationContextReduced: true } : {}),
            config: structuredClone(reporterLanguage ? { ...config, user_output_language: reporterLanguage } : config),
            ...(signal ? { signal } : {}),
            ...(continueReporter ? { trailingUserMessage: request } : {}),
            phase: stage.id, ...(onPromptInspectionEvent ? { onPromptInspectionEvent } : {}),
            ...(onWorkflowProgress ? { onContextUsage: (usage) => onWorkflowProgress({
              phase: stage.id, role: stage.role, role_name: role.display_name ?? stage.role, heading: stage.display_name ?? role.display_name ?? stage.role,
              status: 'running', context_usage: { ...usage, reference_count: referenceAttachments?.paths?.length ?? 0 },
            }) } : {}),
            ...(onWorkflowProgress ? { onStreamText: (text) => onWorkflowProgress({
              phase: stage.id, role: stage.role, role_name: role.display_name ?? stage.role, heading: stage.display_name ?? role.display_name ?? stage.role,
              status: 'running', preview: text,
              ...(entry.retry_count > 0 ? { elapsed_ms: elapsedSince(monotonicNow, stageStart),
                retry_count: entry.retry_count, retry_limit: entry.retry_limit } : {}),
            }) } : {}),
            onModelRetry: ({ attempt } = {}) => {
              if (Number.isSafeInteger(attempt) && attempt > 0) {
                entry.retry_count += 1;
                onWorkflowProgress?.({ phase: stage.id, role: stage.role, role_name: role.display_name ?? stage.role, heading: stage.display_name ?? role.display_name ?? stage.role,
                  status: 'running', preview: '', elapsed_ms: elapsedSince(monotonicNow, stageStart),
                  retry_count: entry.retry_count, retry_limit: entry.retry_limit });
                writeDiagnostic(dependencies.writeDiagnostic, 'model_retry_started', workflowRunId,
                  { role: stage.role, phase: stage.id, attempt });
              }
            },
            onValidationRejection: ({ category, attempt, validationCode, validationStage, criterionIds,
              expectedCount, actualCount, duplicateCount, sectionShape, evaluationIndices, fieldDiagnostic }) => {
              if (isModelRejectionCategory(category)) entry.retry_reason = category;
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
            ...(validateCoreOutput || validateExecutorOutput || validateVerifierOutput || validateReporterOutput
              ? { validateResult: validateCoreOutput ?? validateExecutorOutput ?? validateVerifierOutput ?? validateReporterOutput } : {}),
            ...(isFinalAnswerRole(stage.role) ? { createFallbackResult: () => createReporterEvidenceFallback(roleState, reporterLanguage) } : {}),
            ...(stage.role === 'executor' ? { outputSchema: createExecutorOutputSchema(role.output_schema, allowedCommands,
              getRequiredArtifactContract(currentTask), input.workspace_files ?? [], getRequestedEvaluationItems(currentTask)) } : {}),
            ...(stage.role === 'verifier' ? { outputSchema: createVerifierOutputSchema(role.output_schema,
              getVerificationCriteria(currentState.history, currentTask)) } : {}),
            ...(stage.role === 'core' ? { outputSchema: coreOutputSchema(role.output_schema, effectiveMaxWorkflowRoles, conversationMessages.length > 0) } : {}),
            ...(isFinalAnswerRole(stage.role) && (config.structured_state?.definitions?.length || config.configuration_setting_references?.length)
              ? { outputSchema: createConfigurationChangeReportSchema(
              createStructuredStateReportSchema(role.output_schema, config.structured_state),
              config.configuration_setting_references) } : {}),
            ...(preparedMediaForRequest.length ? { workspaceMedia: structuredClone(preparedMediaForRequest) } : {}) });
          signal?.throwIfAborted();
          let pendingCoreClarification;
          if (stage.role === 'core' && result?.clarification_questions !== undefined
              && !(Array.isArray(result.clarification_questions) && result.clarification_questions.length === 0)) {
            if (currentState.clarification?.status === 'answered'
                || !Array.isArray(result.clarification_questions) || result.clarification_questions.length > MAX_WORKFLOW_CLARIFICATION_QUESTIONS) {
              throw Object.assign(new Error('Repeated or invalid workflow clarification.'), {
                code: 'WORKFLOW_CLARIFICATION_REJECTED',
              });
            }
            pendingCoreClarification = createPendingWorkflowClarification({
              request_id: 'q-' + createRequestId(), questions: result.clarification_questions,
            }, { ...currentState, phase: stage.id }, currentTask.workflow);
          }
          if (stage.role === 'verifier' && typeof dependencies.validateVerifierResult === 'function') {
            const originallyVerified = result?.verified === true;
            result = await measure('validation', () => dependencies.validateVerifierResult({ projectName, sessionId, workflowRunId, permissionRequestId,
              task: structuredClone(currentTask), stage: structuredClone(stage), state: structuredClone(currentState),
              input: structuredClone(input), result: structuredClone(result),
              language: resolveReporterLanguage(currentTask, config.user_output_language ?? 'Japanese') }));
            if (originallyVerified && result?.verified === false) result = { ...result, replan_requested: false };
          }
          let stageCommit = { files_changed: [], file_operations: [], commands_run: [] };
          if (stage.role === 'core' && !pendingCoreClarification) {
            const isReplan = currentState.core_replans_this_query > 0;
            if (isReplan && result?.workflow?.roles?.some((item) => item.role === 'executor')) {
              throw Object.assign(new Error('A verification replan cannot start an Executor stage.'), { code: 'WORKFLOW_REPLAN_EFFECT_FORBIDDEN' });
            }
            const plannedRoles = result.workflow.roles.map((item) => item.role);
            writeDiagnostic(dependencies.writeDiagnostic, 'core_workflow_install_started', workflowRunId,
              { planned_role_count: plannedRoles.length, planned_roles: plannedRoles });
            try {
              currentTask = installDesignedWorkflow(currentTask, result, {
                maxWorkflowRoles: effectiveMaxWorkflowRoles,
                state: currentState,
                createRequestId,
                finalRole: 'answer',
              });
              for (const roleId of [...new Set([...plannedRoles, 'answer'])]) {
                assertRoleDefinition(currentTask.roles.find((candidate) => candidate.id === roleId));
              }
            } catch (error) {
              writeDiagnostic(dependencies.writeDiagnostic, 'core_workflow_install_failed', workflowRunId,
                { error_code: errorCode(error) });
              throw error;
            }
            currentState.core_request_id = currentTask.workflow.core_request_id;
            await timedSaveTask(structuredClone(currentTask), saveContext);
            const nextStage = currentTask.workflow.stages.find((candidate) => candidate.id === stage.id);
            writeDiagnostic(dependencies.writeDiagnostic, 'core_workflow_installed', workflowRunId,
              { stage_count: currentTask.workflow.stages.length,
                stage_ids: currentTask.workflow.stages.map((candidate) => candidate.id),
                next_stage: nextStage?.default_next ?? '' });
          }
          if (stage.role === 'executor') {
            // 結果が指定した遷移先を変更確定より先に検査する。
            resolveWorkflowTransition(currentTask.workflow, stage, result);
            const validation = await measure('validation', () => dependencies.validateStageResult({ projectName, sessionId, workflowRunId, permissionRequestId,
              task: structuredClone(currentTask), stage: structuredClone(stage), result: structuredClone(result),
              state: structuredClone(currentState), requireExplicitConfirmation: Boolean(config.roleplay?.character) }));
            signal?.throwIfAborted();
            if (validation?.changeReview) entry.change_review = structuredClone(validation.changeReview);
            entry.effect_state = 'pending';
            await timedSaveState(structuredClone(currentState), saveContext);
            signal?.throwIfAborted();
            stageCommit = await measure('workspace_commit', () => commitStageResult({ task: structuredClone(currentTask), stage: structuredClone(stage),
              result: structuredClone(result), state: structuredClone(currentState), validation, ...(signal ? { signal } : {}) }));
            signal?.throwIfAborted();
            if (!stageCommit || !Array.isArray(stageCommit.files_changed) || !Array.isArray(stageCommit.commands_run)
                || (stageCommit.file_operations !== undefined && !Array.isArray(stageCommit.file_operations))) {
              throw new TypeError('Executor commit adapter returned an invalid result.');
            }
            entry.effect_state = 'committed';
          }
          entry.status = 'complete';
          entry.result = structuredClone(result);
          entry.files_changed = structuredClone(stageCommit.files_changed);
          entry.file_operations = structuredClone(stageCommit.file_operations ?? []);
          entry.commands_run = structuredClone(stageCommit.commands_run);
          const completedStage = getWorkflowStage(currentTask.workflow, stage.id);
          if (pendingCoreClarification) {
            currentState = pendingCoreClarification;
            currentState.results[stage.id] = structuredClone(result);
          } else {
            currentState = nextWorkflowState(currentState, currentTask.workflow, completedStage, result);
          }
          if (stage.role === 'verifier' && shouldReplanAfterVerification(currentState, currentTask.workflow, result)
              && currentState.core_replans_this_query < boundedReplans
              && getWorkflowStage(currentTask.workflow, 'Core')?.role === 'core') {
            entry.replan_trigger = true;
            currentState.core_replans_this_query += 1;
            currentState.phase = 'Core';
          }
          currentState.history[currentState.history.length - 1] = entry;
          entry.elapsed_ms = elapsedSince(monotonicNow, stageStart);
          await timedSaveState(structuredClone(currentState), saveContext);
          onWorkflowProgress?.({ phase: stage.id, role: stage.role, role_name: role.display_name ?? stage.role, heading: stage.display_name ?? role.display_name ?? stage.role,
            status: 'complete', body: typeof result.role_text === 'string' ? result.role_text : '',
            elapsed_ms: entry.elapsed_ms, retry_count: entry.retry_count, retry_limit: entry.retry_limit, retry_reason: entry.retry_reason });
          stepsCompletedThisCall += 1;
          writeDiagnostic(dependencies.writeDiagnostic, 'workflow-role-completed', workflowRunId,
            { role: stage.role, phase: stage.id });
        } catch (error) {
          entry.status = 'failed';
          if (signal?.aborted) entry.cancelled = true;
          entry.error_code = errorCode(error);
          if (stage.role === 'executor' && error?.code === 'COMMAND_NOT_APPROVED'
              && typeof error.commandApprovalRequired === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(error.commandApprovalRequired)) {
            entry.approval_command_id = error.commandApprovalRequired;
            if (error.changeReview) entry.change_review = structuredClone(error.changeReview);
          }
          entry.elapsed_ms = elapsedSince(monotonicNow, stageStart);
          onWorkflowProgress?.({ phase: stage.id, role: stage.role, role_name: role.display_name ?? stage.role, heading: stage.display_name ?? role.display_name ?? stage.role,
            status: entry.cancelled ? 'cancelled' : 'failed', elapsed_ms: entry.elapsed_ms, retry_count: entry.retry_count, retry_limit: entry.retry_limit,
            retry_reason: entry.retry_reason, error_code: entry.error_code });
          writeDiagnostic(dependencies.writeDiagnostic, 'workflow-role-failed', workflowRunId,
            { role: stage.role, phase: stage.id, error_code: entry.error_code });
          await timedSaveState(structuredClone(currentState), saveContext);
          throw error;
        }
      }
      if (currentState.phase !== currentTask.workflow.terminal_state) {
        writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-paused', workflowRunId,
          { phase: currentState.phase, completed_steps: stepsCompletedThisCall });
        const pauseReason = currentState.phase === currentTask.workflow.waiting_state ? 'waiting'
          : currentState.phase === currentTask.workflow.replan_state ? 'replan' : undefined;
        runStatus = 'paused';
        return { task: currentTask, state: recordBudget(currentState), complete: false, steps_completed: stepsCompletedThisCall,
          ...(pauseReason ? { pause_reason: pauseReason } : {}) };
      }
      const currentHistory = currentState.history.slice(currentState.core_replan_history_start ?? 0);
      const reporter = [...currentHistory].reverse().find((entry) => isFinalAnswerRole(entry.role) && entry.status === 'complete');
      if (typeof reporter?.result?.response_text !== 'string' || !reporter.result.response_text.trim()) {
        throw Object.assign(new Error('Completed workflow has no Reporter final answer.'), { code: 'REPORTER_RESULT_MISSING' });
      }
      writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-completed', workflowRunId,
        { final_phase: currentState.phase });
      runStatus = 'passed';
      return { task: currentTask, state: recordBudget(currentState), complete: true, steps_completed: stepsCompletedThisCall,
        response_text: reporter.result.response_text,
        ...(config.configuration_setting_references?.length && reporter.result.configuration_changes !== undefined
          ? { configuration_change_proposal: readConfigurationChangeProposal(reporter.result.configuration_changes,
            config.configuration_setting_references) } : {}),
        ...(config.structured_state?.definitions?.length && reporter.result.structured_state_changes !== undefined
          ? { structured_state_proposal: readStructuredStateProposal(config.structured_state,
            reporter.result.structured_state_changes, workflowRunId) } : {}) };
    } catch (error) {
      writeDiagnostic(dependencies.writeDiagnostic, 'workflow-run-failed', workflowRunId,
        { error_code: errorCode(error) });
      throw error;
    } finally {
      writeDiagnostic(dependencies.writeDiagnostic, 'workflow_stage_timing', workflowRunId, {
        stage: 'total', status: signal?.aborted ? 'cancelled' : runStatus, elapsed_ms: elapsedSince(monotonicNow, totalStart),
      });
      activeSessions.delete(sessionKey);
    }
  };
}

function coreOutputSchema(source, maximum, includeHistoryCriteria = false) {
  const schema = structuredClone(source);
  const roles = schema?.properties?.workflow?.properties?.roles;
  if (!roles || roles.type !== 'array') throw new TypeError('Core output schema must define workflow.roles as an array.');
  schema.required = [...new Set([...(schema.required ?? []), 'clarification_questions'])];
  schema.properties.clarification_questions = { type: 'array', minItems: 0, maxItems: MAX_WORKFLOW_CLARIFICATION_QUESTIONS,
    description: 'Required user questions when essential information is missing. Use an empty array when no clarification is needed.', items: {
    type: 'object', additionalProperties: false, required: ['id', 'question'], properties: {
      id: { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_-]{0,63}$' },
      question: { type: 'string', minLength: 1, maxLength: 4096 },
    },
  } };
  // 制約付き生成では要約を先に生成し、その判断に続いて工程を出力できるようにする。
  schema.properties.interpretation = structuredClone(requestInterpretationSchema);
  schema.properties.interpretation.required = [...new Set([...schema.properties.interpretation.required, 'answer_review'])];
  if (includeHistoryCriteria) {
    const interpretation = schema.properties.interpretation;
    interpretation.required = [...new Set([...interpretation.required, 'criteria'])];
  }
  const { result, role_text, clarification_questions, interpretation, ...remaining } = schema.properties;
  schema.properties = { result, role_text, clarification_questions, interpretation, ...remaining };
  schema.required = ['result', 'role_text', 'clarification_questions', 'interpretation', ...schema.required.filter(key =>
    !['result', 'role_text', 'clarification_questions', 'interpretation'].includes(key))];
  const roleSchema = roles.items?.properties?.role;
  if (!roleSchema || roleSchema.type !== 'string') {
    throw new TypeError('Core output schema must define workflow.roles[].role as a string.');
  }
  roles.maxItems = maximum;
  // 返されたIDをカタログと照合し、選択順はモデルに委ねる。
  roleSchema.description = 'Copy the exact id of a selected role from available_roles.';
  // 質問中は役割をまだ選択できない。工程の選択はCoreに任せる。
  roles.minItems = 0;
  return schema;
}
