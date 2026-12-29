import test from 'node:test';
import assert from 'node:assert/strict';
import { bindCoreRoleSelectionSchema, compactCoreRoleSelection, expandCoreRoleSelection } from '../../src/domain/core-role-selection-schema.js';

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

test('生成時のロールIDからカタログの表示名を復元する', () => {
  const original = { properties: { workflow: { properties: { roles: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['role', 'display_name'],
    properties: { role: { type: 'string' }, display_name: { type: 'string' } },
  } } } } } };
  const compact = compactCoreRoleSelection(original);
  assert.deepEqual(compact.properties.workflow.properties.roles.items.required, ['role']);
  assert.equal(Object.hasOwn(compact.properties.workflow.properties.roles.items.properties, 'display_name'), false);
  assert.equal(original.properties.workflow.properties.roles.items.required.length, 2);
  assert.equal(compactCoreRoleSelection(compact), null);
  const draft = { workflow: { roles: [{ role: 'review' }, { role: 'custom' }] } };
  assert.deepEqual(expandCoreRoleSelection(draft, [{ id: 'review', display_name: 'レビュー' }, { id: 'custom' }]).workflow.roles,
    [{ role: 'review', display_name: 'レビュー' }, { role: 'custom', display_name: 'custom' }]);
  assert.throws(() => expandCoreRoleSelection(draft, [{ id: 'review' }]));
  assert.equal(Object.hasOwn(draft.workflow.roles[0], 'display_name'), false);
});
