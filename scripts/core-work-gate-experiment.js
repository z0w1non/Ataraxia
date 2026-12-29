// 独立工程が必要かを先に判断し、直接回答では作業ロールを実行しない候補。
export const workGateInstruction = `
First decide separate_work. Set false when the final answer can directly satisfy the request using the supplied information and ordinary reasoning, translation, conversation or creative writing. Set true when the user requests distinct investigation, an independent assessment or verification, a plan as a deliverable, or an authorized workspace action that needs a work role. A topic mentioning such work does not request it. When false use an empty workflow.roles array. When true select only the catalog responsibilities needed in dependency order. Preserve the full interpretation and clarification contract.
`;

export function createWorkGateSchema(base) {
  const schema = structuredClone(base);
  const { properties, required } = schema;
  schema.properties = { separate_work: { type: 'boolean' }, ...properties };
  schema.required = ['separate_work', ...required];
  return schema;
}

export function applyWorkGate(value) {
  const { separate_work, ...result } = value;
  if (typeof separate_work !== 'boolean') throw new TypeError('Core work decision is required.');
  return separate_work ? result : { ...result, workflow: { ...result.workflow, roles: [] } };
}
