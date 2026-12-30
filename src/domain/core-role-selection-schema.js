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

// 表示名はカタログから復元できるため、生成時はIDだけを要求する。
export function compactCoreRoleSelection(schema) {
  const entry = schema?.properties?.workflow?.properties?.roles?.items;
  if (!entry?.properties?.role || !entry.properties.display_name || !Array.isArray(entry.required)) return null;
  const compact = structuredClone(schema);
  const selected = compact.properties.workflow.properties.roles.items;
  delete selected.properties.display_name;
  selected.required = selected.required.filter(key => key !== 'display_name');
  return compact;
}

export function expandCoreRoleSelection(output, availableRoles) {
  if (!Array.isArray(output?.workflow?.roles) || !Array.isArray(availableRoles)) {
    throw new TypeError('Core role selection and catalog are required.');
  }
  const roles = output.workflow.roles.map(entry => {
    const role = availableRoles.find(candidate => candidate.id === entry?.role);
    if (!role) throw new TypeError('Unknown Core role ID.');
    return { role: role.id, display_name: role.display_name || role.id };
  });
  return { ...output, workflow: { ...output.workflow, roles } };
}

// 表示要約は選択結果から復元できるため、生成契約から除外できる。
export function omitCoreSummary(schema) {
  if (!schema?.properties?.result || !schema.properties.role_text || !Array.isArray(schema.required)) {
    throw new TypeError('Core summary schema is required.');
  }
  const compact = structuredClone(schema);
  delete compact.properties.result;
  delete compact.properties.role_text;
  compact.required = compact.required.filter(key => !['result', 'role_text'].includes(key));
  return compact;
}

export function restoreCoreSummary(value) {
  return { ...value, result: '', role_text: '' };
}
