// 判断の説明による先入観を避け、解釈と工程を先に生成する候補。
export function createDecisionFirstSchema(base) {
  const schema = structuredClone(base);
  const { interpretation, clarification_questions, workflow, result, role_text, ...rest } = schema.properties;
  schema.properties = { interpretation, clarification_questions, workflow, result, role_text, ...rest };
  schema.required = [...new Set(['interpretation', 'clarification_questions', 'workflow', 'result', 'role_text', ...schema.required])];
  return schema;
}
