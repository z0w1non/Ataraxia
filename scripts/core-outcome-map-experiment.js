import { normalizeCoreRoleOrder } from '../src/domain/core-workflow-summary.js';

// 依頼の解釈と、各成果に必要な責務の対応付けを別の生成契約で評価する。
export const outcomeMapInterpretationPrompt = `Interpret the current request using its relevant conversation and constraints. Return the requested interpretation and clarification questions. Record each distinct requested outcome in purposes. Preserve prohibitions and distinguish proposing an action from authorizing it. Ask only for essential missing information. Do not choose roles or perform work. Return readable result and role_text in user_output_language.`;
export const outcomeMapSelectionPrompt = `For each numbered requested outcome, select the available work roles whose distinct responsibilities are needed to deliver it. Use the original request and constraints to check the proposed outcomes. An outcome that can be answered directly needs no work role. A proposal does not authorize execution. Do not add roles for topics merely mentioned. Return an array of exact role IDs for every outcome, in dependency order. Do not perform work. Return readable result and role_text in user_output_language.`;

export function createOutcomeInterpretationSchema(base) {
  if (!base?.properties?.interpretation?.properties?.purposes || !base.properties.clarification_questions) {
    throw new TypeError('A Core interpretation schema is required.');
  }
  const schema = structuredClone(base);
  delete schema.properties.workflow;
  schema.required = schema.required.filter(key => key !== 'workflow');
  const interpretation = schema.properties.interpretation;
  interpretation.required = [...new Set([...interpretation.required, 'purposes'])];
  interpretation.properties.purposes.minItems = 1;
  interpretation.properties.purposes.maxItems = 8;
  return schema;
}

export function createOutcomeMapSchema(outcomes, roles) {
  if (!Array.isArray(outcomes) || !outcomes.length || outcomes.length > 8
      || outcomes.some(value => typeof value !== 'string' || !value.trim())
      || !Array.isArray(roles)) throw new TypeError('Invalid outcome mapping input.');
  const ids = roles.map(role => role.id);
  if (new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !id)) throw new TypeError('Invalid role catalog.');
  const keys = outcomes.map((_, index) => 'outcome_' + (index + 1));
  const string = { type: 'string', minLength: 1 };
  const selection = { type: 'array', maxItems: ids.length, items: { type: 'string', ...(ids.length ? { enum: ids } : {}) } };
  return { type: 'object', additionalProperties: false, required: ['result', 'role_text', 'assignments'],
    properties: { result: string, role_text: string, assignments: { type: 'object', additionalProperties: false,
      required: keys, properties: Object.fromEntries(keys.map(key => [key, selection])) } } };
}

export function assembleOutcomeMap(interpretation, mapping, roles, maximum) {
  if (!interpretation?.interpretation || !Array.isArray(interpretation.clarification_questions)
      || !Number.isSafeInteger(maximum) || maximum < 1) throw new TypeError('Invalid outcome plan.');
  const outcomes = interpretation.interpretation.purposes ?? [];
  const work = interpretation.interpretation.modes?.includes('work') && !interpretation.clarification_questions.length;
  const catalog = new Map(roles.map(role => [role.id, role]));
  const selected = [];
  if (work && outcomes.length) {
    if (!mapping?.assignments || Object.keys(mapping.assignments).length !== outcomes.length) throw new TypeError('Incomplete outcome map.');
    for (let index = 0; index < outcomes.length; index++) {
      const ids = mapping.assignments['outcome_' + (index + 1)];
      if (!Array.isArray(ids) || new Set(ids).size !== ids.length || ids.some(id => !catalog.has(id))) {
        throw new TypeError('Invalid outcome role selection.');
      }
      for (const id of ids) if (!selected.includes(id)) selected.push(id);
    }
  }
  if (selected.length > maximum) throw Object.assign(new Error('Outcome map exceeds the work role limit.'), { code: 'WORKFLOW_INVALID' });
  const result = { result: interpretation.result, role_text: interpretation.role_text,
    interpretation: interpretation.interpretation, clarification_questions: interpretation.clarification_questions,
    workflow: { roles: selected.map(id => ({ role: id, display_name: catalog.get(id).display_name || id })) } };
  return normalizeCoreRoleOrder(result, roles);
}
