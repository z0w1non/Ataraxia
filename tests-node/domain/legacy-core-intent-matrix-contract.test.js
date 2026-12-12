import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertCoreWorkflowMatchesRequest, getExpectedCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';

const matrix = JSON.parse((await readFile(new URL('../../tests/data/legacy-core-intent-matrix.json', import.meta.url), 'utf8'))
  .replace(/^\uFEFF/u, ''));

test('Node Core intent decisions preserve every legacy English and Japanese matrix case', () => {
  assert.equal(matrix.schema_version, 1);
  assert.ok(matrix.cases.length >= 40);
  const seen = new Set();
  for (const item of matrix.cases) {
    assert.ok(item.id && !seen.has(item.id), `case ID must be unique: ${item.id}`);
    seen.add(item.id);
    const roles = getExpectedCoreWorkflowRoles(item.goal, matrix.available_roles);
    assert.deepEqual(roles, item.expected_roles, item.id);
    const result = { workflow: { roles: roles.map((role) => ({ role, display_name: role })) }, result: 'plan' };
    assert.equal(assertCoreWorkflowMatchesRequest(item.goal, result, matrix.available_roles), true, item.id);
  }
  assert.ok(matrix.cases.some(({ language }) => language === 'en'));
  assert.ok(matrix.cases.some(({ language }) => language === 'ja'));
});

test('Node Core workflow validation still rejects a wrong specialist role and an overbuilt simple task', () => {
  const available = matrix.available_roles;
  assert.throws(() => assertCoreWorkflowMatchesRequest('Plan a three-day travel itinerary.',
    { workflow: { roles: [{ role: 'researcher' }] } }, available), { code: 'WORKFLOW_INVALID' });
  assert.throws(() => assertCoreWorkflowMatchesRequest('Implement a bug fix in the current application.',
    { workflow: { roles: [{ role: 'executor' }, { role: 'reviewer' }] } }, available), { code: 'WORKFLOW_INVALID' });
});
