import test from 'node:test';
import assert from 'node:assert/strict';
import { groundCoreRoleSchema, readGroundedCoreRoles } from '../../scripts/core-grounded-roles-experiment.js';

test('生成された引用の由来を検証し、未根拠の工程を区別する', () => {
  const schema = { properties: { workflow: { properties: { roles: { items: { required: ['role'], properties: { role: { type: 'string' } } } } } } } };
  assert.deepEqual(groundCoreRoleSchema(schema).properties.workflow.properties.roles.items.required, ['role', 'source_quote', 'contribution']);
  assert.deepEqual(schema.properties.workflow.properties.roles.items.required, ['role']);
  const result = readGroundedCoreRoles({ workflow: { roles: [
    { role: 'reviewer', source_quote: '確認してください', contribution: '内容の確認' },
    { role: 'executor', source_quote: '変更してください', contribution: '変更' },
  ] } }, ['内容を確認してください。']);
  assert.deepEqual(result.value.workflow.roles, [{ role: 'reviewer' }]);
  assert.deepEqual(result.trace.map(item => item.grounded), [true, false]);
});
