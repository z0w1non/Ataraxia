import { validateRequestInterpretation } from './request-interpretation.js';
import { directAnswerPurpose, directAnswerQualityInstruction } from './direct-answer-instructions.js';

const internalRoleIds = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter', 'charactor', 'answer']);
export const isFinalAnswerRole = (id) => id === 'answer' || id === 'reporter' || id === 'charactor';

// 最終回答の契約は作業ロールの登録に依存しない。
export function withAnswerContract(task) {
  const existing = task.roles.find(role => role.id === 'answer');
  if (existing) {
    if (existing.contract === 'final-answer-v1') {
      if (existing.purpose !== directAnswerPurpose) return task;
      return { ...task, roles: task.roles.map(role => role === existing
        ? { ...role, purpose: directAnswerPurpose + directAnswerQualityInstruction } : role) };
    }
    throw invalid('Reserved answer identifier is already in use.');
  }
  const string = { type: 'string' };
  const role = { id: 'answer', contract: 'final-answer-v1', system_prompt: '', display_name: 'Answer', purpose: directAnswerPurpose + directAnswerQualityInstruction,
    input_schema: { type: 'object', required: ['goal', 'constraints', 'phase', 'latest_stage', 'results', 'user_output_language', 'internal_language'],
      properties: { goal: string, context: string, constraints: { type: 'array', items: string }, phase: string,
        latest_stage: string, results: { type: 'object' }, context_summary: { anyOf: [{ type: 'object' }, { type: 'null' }] },
        workspace_media: { type: 'array', items: { type: 'object', properties: { path: string, mime_type: string, sha256: string,
          byte_length: { type: 'integer', minimum: 1 } }, required: ['path', 'mime_type', 'sha256', 'byte_length'], additionalProperties: false } },
        user_output_language: string, internal_language: string }, additionalProperties: false },
    output_schema: { type: 'object', properties: { role_text: { type: 'string', minLength: 1, pattern: '\\S' },
      response_text: string, result: { type: 'string', minLength: 1 } }, required: ['role_text', 'response_text', 'result'], additionalProperties: false } };
  return { ...task, roles: [...task.roles, role] };
}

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
export function selectDirectReporterStage(task, finalRole = 'reporter') {
  if (!isFinalAnswerRole(finalRole)) throw invalid('Invalid final answer role.');
  const updated = structuredClone(task);
  const stages = updated.workflow.stages;
  const reporter = updated.roles.find((role) => role.id === finalRole);
  if (!reporter || typeof reporter.display_name !== 'string' || !reporter.display_name.trim()) {
    throw invalid('Direct reporting requires a Reporter role.');
  }
  const existing = stages.find((stage) => stage.id === 'DirectReport');
  if (existing && !isFinalAnswerRole(existing.role)) throw invalid('Direct report stage identifier is already in use.');
  const stage = existing?.role === finalRole ? existing : { id: 'DirectReport', role: finalRole, display_name: reporter.display_name,
    allowed_next_stages: [updated.workflow.terminal_state], default_next: updated.workflow.terminal_state,
    transitions: [{ next: updated.workflow.terminal_state }] };
  updated.workflow.stages = [stage, ...stages.filter((item) => item.id !== stage.id)];
  return updated;
}

function validateDynamicPlan(task, coreResult, maxWorkflowRoles, finalRole) {
  if (!isFinalAnswerRole(finalRole)) throw invalid('Invalid final answer role.');
  if (!Number.isSafeInteger(maxWorkflowRoles) || maxWorkflowRoles < 1) {
    throw invalid('Workflow settings must define a positive maximum role count.');
  }
  if (!Array.isArray(coreResult?.workflow?.roles)) {
    throw invalid('Core role did not provide workflow.roles.');
  }
  const roleSpecs = coreResult.workflow.roles;
  if (roleSpecs.length > maxWorkflowRoles) {
    throw invalid(`Designed workflow exceeds the configured maximum of ${maxWorkflowRoles} work roles.`);
  }
  if (!Array.isArray(task?.roles) || !Array.isArray(task?.workflow?.stages)) {
    throw invalid('Task role definitions and workflow stages are required.');
  }
  const availableRoles = new Set(task.roles
    .filter((role) => isWorkflowWorkRoleId(role?.id))
    .map((role) => role.id));
  const coreStages = task.workflow.stages.filter((stage) => stage?.id === 'Core' && stage.role === 'core');
  if (coreStages.length !== 1) throw invalid('Task must define exactly one reserved Core stage.');
  const reporters = task.roles.filter((role) => role?.id === finalRole);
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
  const selected = new Set(roleSpecs.map(spec => spec.role)), completed = new Set();
  for (const spec of roleSpecs) {
    const after = task.roles.find(role => role.id === spec.role)?.after_if_selected;
    if (after !== undefined && (!Array.isArray(after) || after.some(id => typeof id !== 'string'
        || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(id) || id === spec.role))) throw invalid('Invalid role ordering contract.');
    if (after?.some(id => selected.has(id) && !completed.has(id))) throw invalid('Workflow role order violates the task contract.');
    completed.add(spec.role);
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
  finalRole = 'reporter',
} = {}) {
  if (typeof createRequestId !== 'function') {
    throw new TypeError('A per-call workflow request ID provider is required.');
  }
  const { roleSpecs, requestNumber, terminalState } = validateDynamicPlan(task, coreResult, maxWorkflowRoles, finalRole);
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
    role: finalRole,
    display_name: task.roles.find((role) => role.id === finalRole).display_name,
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
  updatedTask.interpretation = coreResult.interpretation === undefined ? undefined
    : validateRequestInterpretation(coreResult.interpretation);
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

function validateTransitionTarget(workflow, stage, target, requireAllowlist = false) {
  if (typeof target !== 'string' || ((requireAllowlist || Array.isArray(stage?.allowed_next_stages))
      && (!Array.isArray(stage.allowed_next_stages) || !stage.allowed_next_stages.includes(target)))) {
    throw new Error(`Workflow transition from '${stage?.id ?? ''}' is unmatched.`);
  }
  const special = [workflow.terminal_state, workflow.waiting_state, workflow.replan_state];
  if (!special.includes(target) && !getWorkflowStage(workflow, target)) {
    throw new Error(`Workflow transition from '${stage?.id ?? ''}' targets an unknown stage.`);
  }
  return target;
}

function assertTransitionDefinitionShape(stage) {
  const validField = (value) => typeof value === 'string' && value.length > 0 && value.trim() === value;
  const reject = () => { throw invalid(`Workflow transition from '${stage?.id ?? ''}' has an invalid definition.`); };
  if (!stage || typeof stage !== 'object') reject();
  if (Object.hasOwn(stage, 'dynamic_transition_field') && !validField(stage.dynamic_transition_field)) reject();
  if (Object.hasOwn(stage, 'transitions')) {
    if (!Array.isArray(stage.transitions)) reject();
    for (const transition of stage.transitions) {
      if (!transition || typeof transition !== 'object' || Array.isArray(transition)
          || typeof transition.next !== 'string' || !transition.next) reject();
      const conditional = Object.hasOwn(transition, 'field');
      if (conditional !== Object.hasOwn(transition, 'equals')) reject();
      if (conditional) {
        const expected = transition.equals;
        if (!validField(transition.field) || !(expected === null || typeof expected === 'string'
            || typeof expected === 'boolean' || (typeof expected === 'number' && Number.isFinite(expected)))) reject();
      }
    }
  }
}

// 実行前に宣言済みの遷移先を確認し、不正な定義による副作用を防ぐ。
export function assertWorkflowStageTransitions(workflow, stage) {
  if (!stage) throw invalid('Workflow stage is required for transition validation.');
  assertTransitionDefinitionShape(stage);
  const dynamic = typeof stage.dynamic_transition_field === 'string';
  if (dynamic && (!Array.isArray(stage.allowed_next_stages) || !stage.allowed_next_stages.length)) {
    throw invalid(`Workflow transition from '${stage.id}' requires allowed targets.`);
  }
  const targets = [
    ...(Array.isArray(stage.allowed_next_stages) ? stage.allowed_next_stages : []),
    ...(Array.isArray(stage.transitions) ? stage.transitions.map((transition) => transition?.next) : []),
    ...(Object.hasOwn(stage, 'default_next') ? [stage.default_next] : []),
  ];
  for (const target of targets) validateTransitionTarget(workflow, stage, target, dynamic);
  if (!isFinalAnswerRole(stage.role) && !dynamic && !targets.length) {
    throw invalid(`Workflow transition from '${stage.id}' is unmatched.`);
  }
}

export function resolveWorkflowTransition(workflow, stage, result) {
  assertTransitionDefinitionShape(stage);
  if (typeof stage?.dynamic_transition_field === 'string') {
    const target = result?.[stage.dynamic_transition_field];
    return validateTransitionTarget(workflow, stage, target, true);
  }
  for (const transition of Array.isArray(stage?.transitions) ? stage.transitions : []) {
    if (!Object.hasOwn(transition, 'field') || !transition.field) {
      if (typeof transition.next === 'string') return validateTransitionTarget(workflow, stage, transition.next);
      continue;
    }
    const actual = result?.[transition.field];
    const expected = transition.equals;
    if (result && Object.hasOwn(result, transition.field) && Object.hasOwn(transition, 'equals')
        && actual === expected) {
      return validateTransitionTarget(workflow, stage, transition.next);
    }
  }
  if (typeof stage?.default_next === 'string' && stage.default_next) return validateTransitionTarget(workflow, stage, stage.default_next);
  throw new Error(`Workflow transition from '${stage?.id ?? ''}' is unmatched.`);
}

export function nextWorkflowState(state, workflow, stage, result) {
  const updated = structuredClone(state);
  updated.results ??= {};
  updated.results[stage.id] = structuredClone(result);
  if (stage.increment_cycle === true) updated.cycle = Number(updated.cycle ?? 0) + 1;
  updated.phase = isFinalAnswerRole(stage.role)
    ? workflow.terminal_state
    : resolveWorkflowTransition(workflow, stage, result);
  return updated;
}

// 検証所見が新しく、予算内の場合だけ未実行部分の再計画を許す。
export function shouldReplanAfterVerification(state, workflow, result) {
  const limit = workflow?.max_core_replans_per_query ?? 0;
  const count = state?.core_replans_this_query ?? 0;
  if (!Number.isSafeInteger(limit) || limit < 0 || !Number.isSafeInteger(count) || count < 0 || count >= limit
      || result?.verified !== false || result.replan_requested !== true || !Array.isArray(result.findings)
      || !result.findings.some((item) => typeof item === 'string' && item.trim())
      || !Array.isArray(result.evidence) || !result.evidence.some((item) => typeof item === 'string' && item.trim())) return false;
  const findings = JSON.stringify(result.findings.map((item) => String(item).trim()).sort());
  const history = Array.isArray(state?.history) ? state.history : [];
  const start = Number.isSafeInteger(state?.core_replan_history_start) && state.core_replan_history_start >= 0
    ? state.core_replan_history_start : 0;
  const previous = history.slice(start).filter((entry) => entry?.replan_trigger === true);
  if (previous.some((entry) => !Array.isArray(entry.result?.evidence)
      || !entry.result.evidence.some((item) => typeof item === 'string' && item.trim()))) return false;
  const normalizeEvidence = (item) => item.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  const observed = new Set(previous.flatMap((entry) => entry.result.evidence
    .filter((item) => typeof item === 'string' && item.trim()).map(normalizeEvidence)));
  if (previous.length && !result.evidence.some((item) => typeof item === 'string' && item.trim()
      && !observed.has(normalizeEvidence(item)))) return false;
  return !previous.some((entry) => entry?.replan_trigger === true
    && Array.isArray(entry.result?.findings)
    && JSON.stringify(entry.result.findings.map((item) => String(item).trim()).sort()) === findings);
}
