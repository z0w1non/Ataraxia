const internalRoleIds = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter']);

export function isWorkflowWorkRoleId(id) {
  return typeof id === 'string' && id.length > 0 && !internalRoleIds.has(id);
}
const stageIdPattern = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'WORKFLOW_INVALID' });
}

function matchesStage(stages, id) {
  return stages.filter((stage) => stage.id === id);
}

function getPropertyValue(object, name, fallback) {
  return object && Object.hasOwn(object, name) ? object[name] : fallback;
}

export function getWorkflowStage(workflow, stageId) {
  if (!Array.isArray(workflow?.stages)) return null;
  return workflow.stages.find((stage) => stage?.id === stageId) ?? null;
}

// Coreを使わない依頼は既存の報告者契約で回答する。過去の段階は履歴参照のため保持する。
export function selectDirectReporterStage(task) {
  const updated = structuredClone(task);
  const stages = updated.workflow.stages;
  const reporter = updated.roles.find((role) => role.id === 'reporter');
  if (!reporter || typeof reporter.display_name !== 'string' || !reporter.display_name.trim()) {
    throw invalid('Direct reporting requires a Reporter role.');
  }
  const existing = stages.find((stage) => stage.id === 'DirectReport');
  if (existing && existing.role !== 'reporter') throw invalid('Direct report stage identifier is already in use.');
  const stage = existing ?? { id: 'DirectReport', role: 'reporter', display_name: reporter.display_name,
    allowed_next_stages: [updated.workflow.terminal_state], default_next: updated.workflow.terminal_state,
    transitions: [{ next: updated.workflow.terminal_state }] };
  updated.workflow.stages = [stage, ...stages.filter((item) => item.id !== stage.id)];
  return updated;
}

function validateDynamicPlan(task, coreResult, maxWorkflowRoles) {
  if (!Number.isSafeInteger(maxWorkflowRoles) || maxWorkflowRoles < 1) {
    throw invalid('Workflow settings must define a positive maximum role count.');
  }
  if (!Array.isArray(coreResult?.workflow?.roles)) {
    throw invalid('Core role did not provide workflow.roles.');
  }
  const roleSpecs = coreResult.workflow.roles;
  if (roleSpecs.length < 1 || roleSpecs.length > maxWorkflowRoles) {
    throw invalid(`Designed workflow must contain between 1 and the configured maximum of ${maxWorkflowRoles} roles before Reporter is appended.`);
  }
  if (!Array.isArray(task?.roles) || !Array.isArray(task?.workflow?.stages)) {
    throw invalid('Task role definitions and workflow stages are required.');
  }
  const availableRoles = new Set(task.roles
    .filter((role) => isWorkflowWorkRoleId(role?.id))
    .map((role) => role.id));
  const coreStages = task.workflow.stages.filter((stage) => stage?.id === 'Core' && stage.role === 'core');
  if (coreStages.length !== 1) throw invalid('Task must define exactly one reserved Core stage.');
  const reporters = task.roles.filter((role) => role?.id === 'reporter');
  if (reporters.length !== 1 || typeof reporters[0].display_name !== 'string'
      || !reporters[0].display_name.trim()) {
    throw invalid('Required Reporter role definition must provide a display_name.');
  }
  for (const [index, spec] of roleSpecs.entries()) {
    if (spec === null || typeof spec !== 'object' || Array.isArray(spec)
        || typeof spec.role !== 'string' || !availableRoles.has(spec.role)) {
      throw invalid(`Core selected a role that is not available for workflow work: ${String(spec?.role ?? '')}`);
    }
    if (typeof spec.display_name !== 'string' || !spec.display_name.trim()) {
      throw invalid(`Core workflow role at index ${index} requires a display name.`);
    }
  }
  const requestCount = getPropertyValue(task.workflow, 'request_count', 0);
  if (!Number.isSafeInteger(requestCount) || requestCount < 0 || requestCount >= Number.MAX_SAFE_INTEGER) {
    throw invalid('Workflow request count is invalid.');
  }
  const terminalState = task.workflow.terminal_state;
  if (typeof terminalState !== 'string' || !stageIdPattern.test(terminalState)) {
    throw invalid('Workflow terminal state is invalid.');
  }
  return { roleSpecs, requestNumber: requestCount + 1, terminalState };
}

function preservedHistoricalStages(workflow, state) {
  const stages = workflow.stages;
  const stageById = new Map(stages.map((stage) => [stage.id, stage]));
  const keep = new Set();
  for (const history of Array.isArray(state?.history) ? state.history : []) {
    if (typeof history?.phase === 'string' && stageById.has(history.phase)) keep.add(history.phase);
  }
  if (state?.results && typeof state.results === 'object' && !Array.isArray(state.results)) {
    for (const id of Object.keys(state.results)) if (stageById.has(id)) keep.add(id);
  }
  let changed;
  do {
    changed = false;
    for (const stageId of [...keep]) {
      const stage = stageById.get(stageId);
      const targets = [
        ...(Array.isArray(stage.allowed_next_stages) ? stage.allowed_next_stages : []),
        ...(Array.isArray(stage.transitions) ? stage.transitions.map((transition) => transition?.next) : []),
      ];
      for (const target of targets) {
        if (stageById.has(target) && target !== 'Core' && target !== 'Route' && !keep.has(target)) {
          keep.add(target);
          changed = true;
        }
      }
    }
  } while (changed);
  return stages.filter((stage) => stage.id !== 'Core' && stage.id !== 'Route' && keep.has(stage.id));
}

export function installDesignedWorkflow(task, coreResult, {
  maxWorkflowRoles,
  state = null,
  createRequestId,
} = {}) {
  if (typeof createRequestId !== 'function') {
    throw new TypeError('A per-call workflow request ID provider is required.');
  }
  const { roleSpecs, requestNumber, terminalState } = validateDynamicPlan(task, coreResult, maxWorkflowRoles);
  const requestId = createRequestId();
  if (typeof requestId !== 'string' || !/^[0-9a-f]{32}$/.test(requestId)) {
    throw invalid('Workflow request ID provider must return a 128-bit lowercase hexadecimal ID.');
  }
  const prefix = `Q${requestNumber}_`;
  const roleStages = roleSpecs.map((spec, index) => {
    const id = `${prefix}Role${String(index + 1).padStart(2, '0')}`;
    if (!stageIdPattern.test(id)) throw invalid('Generated workflow role identifier exceeds the stage identifier limit.');
    return { id, role: spec.role, display_name: spec.display_name };
  });
  const reporterId = `${prefix}Report`;
  const reservedStageIds = new Set(['Core', 'Route', 'Complete', 'AwaitUser', 'ReplanCore']);
  if (!stageIdPattern.test(reporterId) || reservedStageIds.has(reporterId)
      || roleStages.some((stage) => stage.id === reporterId || reservedStageIds.has(stage.id))) {
    throw invalid('Generated workflow stage identifiers collide or exceed the stage identifier limit.');
  }
  const nextRoleSpecs = [...roleStages, {
    id: reporterId,
    role: 'reporter',
    display_name: task.roles.find((role) => role.id === 'reporter').display_name,
  }];
  const generatedStages = nextRoleSpecs.map((spec, index) => {
    const next = nextRoleSpecs[index + 1]?.id ?? terminalState;
    const stage = {
      id: spec.id,
      role: spec.role,
      display_name: spec.display_name,
      allowed_next_stages: [next],
      default_next: next,
      transitions: [{ next }],
    };
    if (spec.role === 'executor') {
      stage.changes_field = 'file_changes';
      stage.commands_field = 'commands';
    }
    if (spec.role === 'improver') stage.increment_cycle = true;
    return stage;
  });
  const coreStage = structuredClone(task.workflow.stages.find((stage) => stage.id === 'Core'));
  const initialStageId = generatedStages[0].id;
  coreStage.allowed_next_stages = [initialStageId];
  coreStage.default_next = initialStageId;
  coreStage.transitions = [{ next: initialStageId }];
  const routeStage = task.workflow.stages.find((stage) => stage.id === 'Route');
  const retainedStages = preservedHistoricalStages(task.workflow, state);
  const allStageIds = [coreStage.id, ...retainedStages.map((stage) => stage.id),
    ...generatedStages.map((stage) => stage.id), ...(routeStage ? [routeStage.id] : [])];
  if (new Set(allStageIds).size !== allStageIds.length) {
    throw invalid('Generated workflow stages collide with a retained stage identifier.');
  }
  const updatedTask = structuredClone(task);
  updatedTask.core_request_goal = task.goal;
  updatedTask.workflow = {
    terminal_state: terminalState,
    waiting_state: getPropertyValue(task.workflow, 'waiting_state', 'AwaitUser'),
    replan_state: getPropertyValue(task.workflow, 'replan_state', 'ReplanCore'),
    max_core_replans_per_query: getPropertyValue(task.workflow, 'max_core_replans_per_query', 2),
    core_configured: true,
    request_count: requestNumber,
    core_request_id: requestId,
    stages: [coreStage, ...retainedStages, ...generatedStages, ...(routeStage ? [structuredClone(routeStage)] : [])],
  };
  return updatedTask;
}

export function resolveWorkflowTransition(workflow, stage, result) {
  if (typeof stage?.dynamic_transition_field === 'string') {
    const target = result?.[stage.dynamic_transition_field];
    if (typeof target !== 'string' || !Array.isArray(stage.allowed_next_stages)
        || !stage.allowed_next_stages.includes(target)) {
      throw new Error(`Workflow transition from '${stage.id}' is unmatched.`);
    }
    const special = [workflow.terminal_state, workflow.waiting_state, workflow.replan_state];
    if (!special.includes(target) && !getWorkflowStage(workflow, target)) {
      throw new Error(`Workflow transition from '${stage.id}' targets an unknown stage.`);
    }
    return target;
  }
  for (const transition of Array.isArray(stage?.transitions) ? stage.transitions : []) {
    if (!Object.hasOwn(transition, 'field') || !transition.field) {
      if (typeof transition.next === 'string') return transition.next;
      continue;
    }
    const actual = result?.[transition.field];
    const expected = transition.equals;
    if (typeof actual === 'boolean' && typeof expected === 'boolean' ? actual === expected : String(actual) === String(expected)) {
      return transition.next;
    }
  }
  if (typeof stage?.default_next === 'string' && stage.default_next) return stage.default_next;
  throw new Error(`Workflow transition from '${stage?.id ?? ''}' is unmatched.`);
}

export function nextWorkflowState(state, workflow, stage, result) {
  const updated = structuredClone(state);
  updated.results ??= {};
  updated.results[stage.id] = structuredClone(result);
  if (stage.increment_cycle === true) updated.cycle = Number(updated.cycle ?? 0) + 1;
  updated.phase = stage.role === 'reporter'
    ? workflow.terminal_state
    : resolveWorkflowTransition(workflow, stage, result);
  return updated;
}
