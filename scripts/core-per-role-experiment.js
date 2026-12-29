// 各ロールの要否を個別に判断し、Coreが最後に順序を決める評価候補。
export const assessRolePrompt = `You are Core. Decide whether the single candidate role named in the context is necessary for the user's requested outcome.
Read the goal and constraints. Compare the candidate's purpose in available_roles with the actual requested work. Set needed to true only if that role contributes a distinct requested responsibility. A direct answer can need no work roles. Do not select work merely because it might be helpful, and do not authorize changes from a discussion of changes. Prefer a specialized responsibility over redundant general investigation.
Return only the required JSON with needed, result and role_text. Describe the decision briefly in user_output_language. Do not execute the task.`;

export const orderRolesPrompt = `You are Core. The context lists work roles independently selected for the current goal. Design their execution order. Include each selected role exactly once and no other role. Respect after_if_selected and order work by dependency. Return the required JSON with result, role_text, clarification_questions and workflow.roles. Use exact catalog IDs and write user-facing text in user_output_language. Do not execute the work.`;

export const roleAssessmentSchema = {
  type: 'object', additionalProperties: false, required: ['needed', 'result', 'role_text'],
  properties: { needed: { type: 'boolean' }, result: { type: 'string', minLength: 1 }, role_text: { type: 'string', minLength: 1 } },
};

export function withCoreAssessmentContext(input, label, value) {
  return { ...input, context: [input.context ?? '', label + ': ' + JSON.stringify(value)].filter(Boolean).join('\n') };
}

export function assertAssessedOrder(result, selected) {
  const roles = result?.workflow?.roles;
  if (!Array.isArray(roles) || roles.length !== selected.length
      || new Set(roles.map(item => item?.role)).size !== selected.length
      || roles.some(item => !selected.includes(item?.role))) {
    throw Object.assign(new Error('Order each independently selected role exactly once, without adding or removing roles.'), { code: 'WORKFLOW_INVALID' });
  }
}
