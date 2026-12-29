import test from 'node:test';
import assert from 'node:assert/strict';
import { bindCoreRoleSelectionSchema } from '../../scripts/core-catalog-schema-experiment.js';

test('Coreの選択スキーマは利用可能なIDに限定し元の契約を変更しない', () => {
  const schema = { properties: { workflow: { properties: { roles: { type: 'array', items: {
    properties: { role: { type: 'string' }, display_name: { type: 'string' } }, required: ['role', 'display_name'],
  } } } } } };
  const bound = bindCoreRoleSelectionSchema(schema, [{ id: 'custom' }, { id: 'reviewer' }]);
  assert.deepEqual(bound.properties.workflow.properties.roles.items.properties.role.enum, ['custom', 'reviewer']);
  assert.equal(schema.properties.workflow.properties.roles.items.properties.role.enum, undefined);
  assert.equal(bindCoreRoleSelectionSchema(schema, []).properties.workflow.properties.roles.maxItems, 0);
  assert.throws(() => bindCoreRoleSelectionSchema(schema, [{ id: 'x' }, { id: 'x' }]));
  assert.throws(() => bindCoreRoleSelectionSchema({}, []));
});
