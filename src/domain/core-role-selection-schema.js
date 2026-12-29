// Core が選択できるロールを、その実行で提示したカタログに限定する。
export function bindCoreRoleSelectionSchema(schema, availableRoles) {
  if (!Array.isArray(availableRoles) || !schema?.properties?.workflow?.properties?.roles?.items?.properties?.role) {
    throw new TypeError('Core role selection schema and catalog are required.');
  }
  const ids = availableRoles.map(role => role?.id);
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) {
    throw new TypeError('Core role catalog IDs must be unique nonempty strings.');
  }
  const result = structuredClone(schema);
  const roles = result.properties.workflow.properties.roles;
  if (ids.length) roles.items.properties.role.enum = ids;
  else roles.maxItems = 0;
  return result;
}
