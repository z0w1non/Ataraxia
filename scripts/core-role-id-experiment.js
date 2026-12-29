import { expandedExamplesCorePrompt } from './core-multiseed-prompt-candidate.js';

export const roleIdCorePrompt = expandedExamplesCorePrompt.replace(
  'Each role entry has role and display_name only. Copy role IDs exactly from available_roles.',
  'Each role entry has only role. Copy role IDs exactly from available_roles.');

// 表示名をモデルに再生成させず、選択したIDだけを出力する候補を作る。
export function createRoleIdSchema(schema, catalog) {
  const result = structuredClone(schema);
  const entry = result.properties.workflow.properties.roles.items;
  delete entry.properties.display_name;
  entry.required = entry.required.filter(key => key !== 'display_name');
  entry.properties.role = { ...entry.properties.role, enum: catalog.map(role => role.id) };
  return result;
}

export function expandRoleIds(value, catalog) {
  if (!Array.isArray(value?.workflow?.roles)) throw new TypeError('Core role IDs are required.');
  return { ...value, workflow: { ...value.workflow, roles: value.workflow.roles.map(({ role }) => {
    const entry = catalog.find(item => item.id === role);
    if (!entry) throw new TypeError('Unknown Core role ID.');
    return { role, display_name: entry.display_name || role };
  }) } };
}
