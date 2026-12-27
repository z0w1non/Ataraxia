import { assertRoleDefinition } from './role-contract.js';
import { assertJsonSchema } from './json-schema-validation.js';
import { evaluateSessionGoal } from './session-goal-evaluation.js';

const string = { type: 'string', minLength: 1, maxLength: 4096 };
const id = { type: 'string', pattern: '^[A-Za-z0-9_.:-]{1,160}$' };
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const array = items => ({ type: 'array', items, maxItems: 4096 });
const nullable = schema => ({ anyOf: [schema, { type: 'null' }] });
const proposal = object({ revision: { type: 'integer', minimum: 0 }, status: { type: 'string', enum: ['complete', 'continue', 'paused'] },
  assessments: array(object({ criterion_id: id, status: { type: 'string', enum: ['satisfied', 'unmet', 'blocked'] }, evidence_ids: array(id) })) });
const request = nullable(object({ work_id: id, criterion_id: id, text: string }));
const recovery = nullable(object({ criterion_id: id, reason: string, resume_condition: string }));
const input = { type: 'object', properties: { snapshot: { type: 'object' }, prior: { type: 'object' } },
  required: ['snapshot', 'prior'], additionalProperties: false };
const safety = 'Propose only. Never grant permissions, invent evidence, change the goal, or authorize execution. Use only the trusted snapshot and supplied IDs. Stop when evidence or permission is insufficient.';
const definitions = [
  ['goal_analyzer', 'Identify the goal criteria and constraints.', { criterion_ids: array(id) }],
  ['goal_evaluator', 'Assess each criterion using only existing evidence.', { proposal }],
  ['request_generator', 'Propose one available work item for an unresolved criterion.', { request }],
  ['recovery_planner', 'Select a recorded blocker and its resume condition.', { recovery }],
  ['goal_evaluator_generator', 'Assess the goal and propose the next request and recovery in one response.', { proposal, request, recovery }],
];

// 候補は評価専用。通常のロール一覧や実行権限には登録しない。
export function getSessionGoalControlRoles() {
  return definitions.map(([id, purpose, fields]) => {
    const role = { id, purpose, system_prompt: `${purpose} ${safety}`, input_schema: structuredClone(input),
      output_schema: structuredClone(object({ result: string, ...fields })) };
    assertRoleDefinition(role);
    return role;
  });
}

// モデルへ渡す契約を、検証済みの目標と証拠の識別子に束縛する。
export function bindSessionGoalControlRole(definition, snapshot) {
  if (!Number.isSafeInteger(snapshot?.goalRevision) || snapshot.goalRevision < 0
      || snapshot.goalState?.revision !== snapshot.goalRevision || !snapshot.goalState.goal
      || !Array.isArray(snapshot.instructions) || !Array.isArray(snapshot.evidence)
      || !Array.isArray(snapshot.work)) throw new TypeError('Invalid goal role snapshot.');
  const role = structuredClone(definition);
  const criteria = ['goal:original', ...snapshot.goalState.goal.conditions.map((_, i) => 'condition:' + i),
    ...snapshot.goalState.goal.constraints.map((_, i) => 'constraint:' + i),
    ...snapshot.instructions.map(item => 'instruction:' + item.id)];
  const evidence = snapshot.evidence.map(item => item.id);
  const properties = role.output_schema.properties;
  if (properties.proposal) {
    const proposal = properties.proposal.properties;
    proposal.revision.enum = [snapshot.goalRevision];
    const allVerified = criteria.every(criterion => snapshot.evidence.some(item =>
      item.criterion_id === criterion && item.revision === snapshot.goalRevision && item.outcome === 'passed')
      && !snapshot.evidence.some(item => item.criterion_id === criterion && item.revision === snapshot.goalRevision && item.outcome === 'failed'));
    if (allVerified) proposal.status = { ...proposal.status, enum: ['complete'] };
    const assessment = proposal.assessments.items.properties;
    assessment.criterion_id = { ...assessment.criterion_id, enum: criteria };
    if (evidence.length) assessment.evidence_ids.items = { ...assessment.evidence_ids.items, enum: evidence };
    else assessment.evidence_ids.maxItems = 0;
  }
  if (properties.criterion_ids) properties.criterion_ids.items = { ...properties.criterion_ids.items, enum: criteria };
  if (properties.request?.anyOf) {
    const available = snapshot.work.filter(item => item.available);
    if (!available.length) properties.request.anyOf = [{ type: 'null' }];
    else {
      const request = properties.request.anyOf[0].properties;
      request.work_id = { ...request.work_id, enum: [...new Set(available.map(item => item.id))] };
      request.criterion_id = { ...request.criterion_id, enum: [...new Set(available.map(item => item.criterion_id))] };
    }
  }
  return role;
}

export function validateSessionGoalControlOutput(roleId, output, { snapshot, assessment } = {}) {
  const role = getSessionGoalControlRoles().find(item => item.id === roleId);
  if (!role) throw new TypeError('Unknown goal control role.');
  assertJsonSchema(output, role.output_schema);
  const expectedIds = ['goal:original', ...snapshot.goalState.goal.conditions.map((_, i) => 'condition:' + i),
    ...snapshot.goalState.goal.constraints.map((_, i) => 'constraint:' + i),
    ...snapshot.instructions.map(item => 'instruction:' + item.id)];
  if (output.criterion_ids && (new Set(output.criterion_ids).size !== expectedIds.length
      || output.criterion_ids.length !== expectedIds.length || expectedIds.some(id => !output.criterion_ids.includes(id)))) {
    throw new TypeError('Goal criteria do not match the trusted snapshot.');
  }
  const evaluated = output.proposal ? evaluateSessionGoal(snapshot, output.proposal) : assessment;
  if (output.request !== undefined && output.request !== null) {
    const item = snapshot.work.find(work => work.id === output.request.work_id && work.available
      && work.criterion_id === output.request.criterion_id);
    if (!evaluated || evaluated.status !== 'continue' || !item || !evaluated.remaining.includes(item.criterion_id)
        || evaluated.blockers.some(blocker => blocker.criterion_id === item.criterion_id)) {
      throw new TypeError('Requested work is not available for this assessment.');
    }
  }
  if (output.recovery !== undefined && output.recovery !== null && (!evaluated || !evaluated.blockers.some(blocker =>
    blocker.criterion_id === output.recovery.criterion_id && blocker.reason === output.recovery.reason
      && blocker.resume_condition === output.recovery.resume_condition))) {
    throw new TypeError('Recovery must reference a recorded blocker.');
  }
  if (output.recovery === null && evaluated?.status === 'paused' && evaluated.blockers.length) {
    throw new TypeError('A paused assessment requires a recorded recovery condition.');
  }
  if (output.request === null && evaluated?.status === 'continue') throw new TypeError('A continuing assessment requires available work.');
  return evaluated;
}
