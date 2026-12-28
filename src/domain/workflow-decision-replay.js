import { assertWorkflowStageTransitions, getWorkflowStage, installDesignedWorkflow, nextWorkflowState,
  shouldReplanAfterVerification } from './workflow-model.js';
import { diagnoseWorkflowLog } from './workflow-diagnosis.js';

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const identifier = (value) => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/u.test(value);

function compareDiagnostics(events, steps, status) {
  if (events === undefined) return { status: 'missing_evidence' };
  if (!Array.isArray(events) || !events.length || events.some((event) => !record(event)
      || typeof event.workflow_run_id !== 'string' || !event.workflow_run_id
      || typeof event.timestamp !== 'string' || !Number.isFinite(Date.parse(event.timestamp)))
      || new Set(events.map((event) => event.workflow_run_id)).size !== 1) return { status: 'mismatch' };
  try {
    const diagnosis = diagnoseWorkflowLog(events.map((event) => JSON.stringify(event)).join('\n'));
    const started = steps.map((step) => step.role);
    const completed = steps.filter((step) => step.status === 'complete').map((step) => step.role);
    const same = (left, right) => left.length === right.length && left.every((value, index) => value === right[index]);
    const terminalEvent = status === 'complete' ? 'workflow-run-completed'
      : status === 'failed' || status === 'cancelled' ? 'workflow-run-failed'
        : status === 'waiting' ? 'workflow-run-paused' : null;
    const matched = diagnosis.invalid_line_count === 0 && same(diagnosis.roles_started, started)
      && same(diagnosis.roles_completed, completed) && (!terminalEvent || events.some((event) => event.event === terminalEvent));
    return { status: matched ? 'matched' : 'mismatch', event_count: diagnosis.event_count, timings: diagnosis.timings };
  } catch { return { status: 'mismatch' }; }
}

// 合成記録の結果だけを使い、実行時と同じ遷移規則を副作用なしで照合する。
export function replayWorkflowDecisions(input) {
  let task = input?.task ? structuredClone(input.task) : undefined;
  let workflow = task?.workflow ?? input?.workflow;
  const initial = input?.initialState;
  if (input?.schema_version !== 1 || !record(workflow) || !Array.isArray(workflow.stages)
      || !['terminal_state', 'waiting_state', 'replan_state'].every((key) => identifier(workflow[key]))
      || (workflow.max_core_replans_per_query !== undefined && (!Number.isSafeInteger(workflow.max_core_replans_per_query)
        || workflow.max_core_replans_per_query < 0))
      || !Number.isSafeInteger(input.max_workflow_roles) || input.max_workflow_roles < 1
      || !record(initial) || !identifier(initial.phase) || !Array.isArray(initial.history)
      || !record(initial.results) || !Number.isSafeInteger(initial.cycle) || initial.cycle < 0
      || !Array.isArray(input.steps) || !input.steps.length
      || workflow.stages.some((stage) => !record(stage) || !identifier(stage.id) || !identifier(stage.role))
      || new Set(workflow.stages.map(({ id }) => id)).size !== workflow.stages.length) {
    return { matched: false, verified: false, status: 'missing_evidence', steps: [] };
  }
  let state = structuredClone(initial);
  const steps = [];
  let status = 'incomplete';
  const limit = Math.min(workflow.max_core_replans_per_query ?? 0, input.max_workflow_roles);
  const finish = (matched, outcome, index) => {
    const diagnostics = compareDiagnostics(input.diagnostics, steps, outcome);
    const decisionsMatched = matched && diagnostics.status !== 'mismatch';
    return { matched: decisionsMatched, verified: decisionsMatched && diagnostics.status === 'matched' && outcome !== 'incomplete',
      status: matched && diagnostics.status === 'mismatch' ? 'mismatch' : outcome,
      final_phase: state.phase, steps, diagnostics, ...(index === undefined ? {} : { stopped_at: index }) };
  };
  for (const [index, step] of input.steps.entries()) {
    if (status !== 'incomplete') return finish(false, 'mismatch', index);
    if (!record(step) || typeof step.stage_id !== 'string' || typeof step.expected_phase !== 'string'
        || typeof step.expected_replan !== 'boolean' || !['complete', 'failed', 'cancelled'].includes(step.status)
        || (step.status === 'complete' && !record(step.result))) return finish(false, 'missing_evidence', index);
    let stage = getWorkflowStage(workflow, state.phase);
    if (!stage || stage.id !== step.stage_id) return finish(false, 'mismatch', index);
    try {
      assertWorkflowStageTransitions(workflow, stage);
      if (step.status === 'complete') {
        if (stage.role === 'core' && task) {
          task = installDesignedWorkflow(task, step.result, { maxWorkflowRoles: input.max_workflow_roles,
            state, createRequestId: () => step.core_request_id,
            finalRole: task.roles?.some(role => role.id === 'answer' && role.contract === 'final-answer-v1') ? 'answer' : 'reporter' });
          workflow = task.workflow;
          state.core_request_id = workflow.core_request_id;
          stage = getWorkflowStage(workflow, stage.id);
          if (!stage) return finish(false, 'mismatch', index);
        }
        const entry = { phase: stage.id, role: stage.role, status: 'complete', result: structuredClone(step.result) };
        state.history.push(entry);
        state = nextWorkflowState(state, workflow, stage, step.result);
        const replan = stage.role === 'verifier' && shouldReplanAfterVerification(state, workflow, step.result)
          && (state.core_replans_this_query ?? 0) < limit && getWorkflowStage(workflow, 'Core')?.role === 'core';
        if (replan) {
          state.history.at(-1).replan_trigger = true;
          state.core_replans_this_query = (state.core_replans_this_query ?? 0) + 1;
          state.phase = 'Core';
        }
        if (state.phase === workflow.terminal_state) status = 'complete';
        else if (state.phase === workflow.waiting_state) status = 'waiting';
        steps.push({ stage_id: stage.id, role: stage.role, status: step.status, phase: state.phase, replan });
      } else {
        status = step.status;
        steps.push({ stage_id: stage.id, role: stage.role, status: step.status, phase: state.phase, replan: false });
      }
      const observed = steps.at(-1);
      if (observed.phase !== step.expected_phase || observed.replan !== step.expected_replan) {
        return finish(false, 'mismatch', index);
      }
    } catch {
      return finish(false, 'mismatch', index);
    }
  }
  return finish(true, status);
}
