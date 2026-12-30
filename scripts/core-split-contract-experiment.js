// 工程選択と依頼解釈を別々の出力契約で生成する候補。
export const planOnlyPrompt = `Read the current goal, constraints, conversation and evidence. Select the smallest sufficient ordered sequence of work roles from available_roles by their purposes. Direct responses need no work roles. Distinguish proposing a change from applying it. For combined requests include each distinct responsibility and respect declared dependencies. Ask questions only for essential missing information and then return no roles. Return only the required JSON with readable result and role_text in the requested language. Do not perform work.`;

export const interpretationOnlySuffix = '\nReturn only the requested interpretation and readable result and role_text. Do not select roles or perform work.';

export function splitCoreSchemas(schema) {
  if (!schema?.properties?.workflow || !schema.properties.interpretation || !schema.properties.clarification_questions) {
    throw new TypeError('A complete Core schema is required.');
  }
  const subset = keys => ({ ...structuredClone(schema), required: schema.required.filter(key => keys.includes(key)),
    properties: Object.fromEntries(Object.entries(schema.properties).filter(([key]) => keys.includes(key))) });
  return { planning: subset(['result', 'role_text', 'workflow', 'clarification_questions']),
    interpretation: subset(['result', 'role_text', 'interpretation']) };
}

export function joinCoreContracts(plan, interpretation) {
  if (!Array.isArray(plan?.workflow?.roles) || !Array.isArray(plan.clarification_questions) || !interpretation?.interpretation) {
    throw new TypeError('Both Core contracts are required.');
  }
  return { ...interpretation, workflow: plan.workflow, clarification_questions: plan.clarification_questions };
}
