import { normalizeCoreWorkflowSelection } from '../src/domain/core-workflow-summary.js';

// 各責務の採否と順序を位置で表し、解釈契約はそのまま保持する。
export function createPositionPlanSchema(base, catalog, maximum) {
  const schema = structuredClone(base);
  const ids = catalog.map(role => role.id);
  if (new Set(ids).size !== ids.length || !Number.isSafeInteger(maximum) || maximum < 1) throw new TypeError('Invalid role catalog.');
  schema.properties.workflow.properties.roles = { type: 'object', additionalProperties: false, required: ids,
    properties: Object.fromEntries(ids.map(id => [id, { type: 'integer', minimum: 0, maximum }])) };
  return schema;
}

export function expandPositionPlan(value, catalog) {
  const positions = value?.workflow?.roles;
  if (!positions || typeof positions !== 'object' || Array.isArray(positions)) throw new TypeError('Role positions are required.');
  const selected = catalog.map(role => ({ role, position: positions[role.id] }));
  const positive = selected.filter(item => item.position > 0);
  if (selected.some(item => !Number.isSafeInteger(item.position) || item.position < 0)
      || new Set(positive.map(item => item.position)).size !== positive.length) {
    throw Object.assign(new TypeError('Use distinct positive positions for selected roles and zero for unused roles.'), { code: 'WORKFLOW_INVALID' });
  }
  const roles = positive.sort((a, b) => a.position - b.position).map(({ role }) => ({ role: role.id, display_name: role.display_name || role.id }));
  return normalizeCoreWorkflowSelection({ ...value, workflow: { ...value.workflow, roles } });
}
