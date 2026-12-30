import test from 'node:test';
import assert from 'node:assert/strict';
import { joinCoreContracts, splitCoreSchemas } from '../../scripts/core-split-contract-experiment.js';

test('工程と解釈を分離し、両方を保持して再結合する', () => {
  const properties = Object.fromEntries(['result', 'role_text', 'workflow', 'interpretation', 'clarification_questions'].map(key => [key, {}]));
  const schema = { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
  const parts = splitCoreSchemas(schema);
  assert.equal(parts.planning.properties.interpretation, undefined);
  assert.equal(parts.interpretation.properties.workflow, undefined);
  const plan = { workflow: { roles: [{ role: 'planner' }] }, clarification_questions: [] };
  const interpretation = { result: 'Plan', role_text: 'Plan', interpretation: { modes: ['work'] } };
  assert.deepEqual(joinCoreContracts(plan, interpretation), { ...interpretation, ...plan });
  assert.throws(() => joinCoreContracts(plan, {}), TypeError);
});
