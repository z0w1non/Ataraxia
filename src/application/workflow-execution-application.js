import {
  getWorkflowStage,
  installDesignedWorkflow,
  nextWorkflowState,
} from '../domain/workflow-model.js';
import { assertCoreWorkflowMatchesRequest, getExpectedCoreWorkflowRoles } from '../domain/core-workflow-intent.js';
import { createExecutorOutputSchema } from '../domain/executor-output-schema.js';
import { enterReporterContinuation } from '../domain/reporter-continuation.js';
import { createPromptInspectionTokenCounter } from './prompt-inspection-application.js';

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

async function compressAccumulatedContext({ config, task, state, roles, executeRole, countTokens, saveState, saveContext }) {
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
      latest_stage: state.history.at(-1)?.phase ?? '',
      results: structuredClone(state.results),
      target_tokens: targetTokens,
      user_output_language: config.user_output_language ?? 'Japanese',
      internal_language: 'English',
    },
    config: structuredClone(config),
  });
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

function getPhaseInput(task, state, phase, roleId) {
  const completed = state.history.filter((entry) => entry.status !== 'running' && entry.status !== 'failed');
  const latest = completed.at(-1) ?? null;
  let phaseData = latest?.result ?? null;
  if (latest && (Array.isArray(latest.files_changed) || Array.isArray(latest.commands_run))) {
    phaseData = {
      result: latest.result,
      commands_run: latest.commands_run ?? [],
      files_changed: latest.files_changed ?? [],
    };
  }
  return {
    goal: task.goal,
    context: task.context ?? '',
    constraints: Array.isArray(task.constraints) ? structuredClone(task.constraints) : [],
    cycle: state.cycle,
    phase,
    phase_data: phaseData,
    ...(roleId === 'executor' ? {
      required_artifact_headings: [],
      required_artifact_paths: [],
      required_artifact_max_lines: 0,
    } : {}),
    latest_stage: latest?.phase ?? '',
    results: structuredClone(state.results),
    workspace_root: '.',
    workspace_files: [],
    workspace_media: [],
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
  const { executeRole, saveTask, saveState, commitStageResult, maxWorkflowRoles, getMaxWorkflowRoles, createRequestId, now, countTokens } = dependencies;
  const activeSessions = new Set();

  return async function executeWorkflow({ projectName = '', sessionId, task, state: priorState, request, config = {}, referenceAttachments,
    conversationMessages = [], workflowRunId, continueReporter = false, resume = false, maxSteps, onPromptInspectionEvent } = {}) {
    if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) throw new TypeError('Workflow session ID is invalid.');
    if (task === null || typeof task !== 'object' || Array.isArray(task)
        || !Array.isArray(task.roles) || !task.workflow || !Array.isArray(task.workflow.stages)) {
      throw new TypeError('Workflow execution requires a valid task definition.');
    }
    if (typeof request !== 'string' || !request.trim()) throw new TypeError('Workflow request must contain text.');
    if (typeof continueReporter !== 'boolean') throw new TypeError('Reporter continuation flag must be boolean.');
    if (typeof resume !== 'boolean') throw new TypeError('Workflow resume flag must be boolean.');
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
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
      if (!continueReporter) currentTask.goal = request;
      if (resume && currentTask.goal !== request) {
        throw Object.assign(new Error('A resumed workflow must use the request persisted in its task.'), { code: 'WORKFLOW_RESUME_REQUEST_MISMATCH' });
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
        writeDiagnostic(dependencies.writeDiagnostic, 'workflow-role-started', workflowRunId,
          { role: stage.role, phase: stage.id });
        try {
          const inspectTokens = onPromptInspectionEvent && typeof countTokens === 'function'
            ? createPromptInspectionTokenCounter({ countTokens, onPromptInspectionEvent }) : countTokens;
          await compressAccumulatedContext({ config, task: currentTask, state: currentState,
            roles: currentTask.roles, executeRole,
            countTokens: inspectTokens ? (countConfig, value) => inspectTokens(countConfig, value,
              { phase: stage.id, role: stage.role }) : undefined,
            saveState, saveContext });
          const baseInput = getPhaseInput(currentTask, currentState, stage.id, stage.role);
          const allowedCommands = stage.role === 'executor'
            ? (typeof dependencies.getAllowedCommands === 'function'
              ? await dependencies.getAllowedCommands(structuredClone(currentTask)) : [])
            : [];
          if (stage.role === 'executor') baseInput.allowed_commands = structuredClone(allowedCommands);
          const input = typeof dependencies.prepareRoleInput === 'function'
            ? await dependencies.prepareRoleInput({ projectName, sessionId, task: structuredClone(currentTask),
              state: structuredClone(currentState), stage: structuredClone(stage), input: baseInput,
              ...(referenceAttachments === undefined ? {} : { referenceAttachments: structuredClone(referenceAttachments) }) })
            : baseInput;
          const validateExecutorOutput = stage.role === 'executor'
            ? async (candidate) => dependencies.validateStageResult({ projectName, sessionId,
              task: structuredClone(currentTask), stage: structuredClone(stage), result: structuredClone(candidate),
              state: structuredClone(currentState) })
            : undefined;
          let result = await executeRole({ role: structuredClone(role), availableRoles: structuredClone(currentTask.roles), input,
            conversationMessages: structuredClone(conversationMessages), config: structuredClone(config),
            phase: stage.id, ...(onPromptInspectionEvent ? { onPromptInspectionEvent } : {}),
            ...(validateExecutorOutput ? { validateResult: validateExecutorOutput } : {}),
            ...(stage.role === 'executor' ? { outputSchema: createExecutorOutputSchema(role.output_schema, allowedCommands) } : {}),
            ...(stage.role === 'core' ? { outputSchema: coreOutputSchema(role.output_schema, effectiveMaxWorkflowRoles) } : {}) });
          let stageCommit = { files_changed: [], commands_run: [] };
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
            stageCommit = await commitStageResult({ task: structuredClone(currentTask), stage: structuredClone(stage),
              result: structuredClone(result), state: structuredClone(currentState), validation });
            if (!stageCommit || !Array.isArray(stageCommit.files_changed) || !Array.isArray(stageCommit.commands_run)) {
              throw new TypeError('Executor commit adapter returned an invalid result.');
            }
          }
          entry.status = 'complete';
          entry.result = structuredClone(result);
          entry.files_changed = structuredClone(stageCommit.files_changed);
          entry.commands_run = structuredClone(stageCommit.commands_run);
          const completedStage = getWorkflowStage(currentTask.workflow, stage.id);
          currentState = nextWorkflowState(currentState, currentTask.workflow, completedStage, result);
          currentState.history[currentState.history.length - 1] = entry;
          await saveState(structuredClone(currentState), saveContext);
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

function coreOutputSchema(source, maximum) {
  const schema = structuredClone(source);
  const roles = schema?.properties?.workflow?.properties?.roles;
  if (!roles || roles.type !== 'array') throw new TypeError('Core output schema must define workflow.roles as an array.');
  roles.maxItems = maximum;
  return schema;
}
