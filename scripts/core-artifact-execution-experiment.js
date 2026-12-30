// 明示された作業領域の変更と選択工程の整合を評価する実験。
export function checkArtifactExecutionPlan(result, availableRoles) {
  const actions = result?.interpretation?.artifact?.actions ?? [];
  const roles = result?.workflow?.roles ?? [];
  if (!actions.length || !availableRoles.some(role => role.id === 'executor')
      || roles.some(role => role?.role === 'executor')) return;
  throw Object.assign(new Error('The interpretation declares workspace file operations. Select the available executor role to perform them, or remove operations that are not requested.'), {
    code: 'WORKFLOW_INVALID',
  });
}
