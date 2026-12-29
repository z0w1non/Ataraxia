import test from 'node:test';
import assert from 'node:assert/strict';
import { bindCoreRoleSelectionSchema } from '../../src/domain/core-role-selection-schema.js';

const schema = () => ({ properties: { workflow: { properties: { roles: {
  type: 'array', items: { properties: { role: { type: 'string', enum: ['original'] } } },
} } } } });

test('Core のロール候補は実行時のカタログに限定し元スキーマを保持する', () => {
  const original = schema();
  const bound = bindCoreRoleSelectionSchema(original, [{ id: 'research' }, { id: 'review' }]);
  assert.deepEqual(bound.properties.workflow.properties.roles.items.properties.role.enum, ['research', 'review']);
  assert.deepEqual(original, schema());
  assert.equal(bindCoreRoleSelectionSchema(original, []).properties.workflow.properties.roles.maxItems, 0);
});

test('Core のロール候補は重複・空の識別子と不正なスキーマを拒否する', () => {
  assert.throws(() => bindCoreRoleSelectionSchema(schema(), [{ id: 'x' }, { id: 'x' }]));
  assert.throws(() => bindCoreRoleSelectionSchema(schema(), [{ id: '' }]));
  assert.throws(() => bindCoreRoleSelectionSchema({}, []));
});
