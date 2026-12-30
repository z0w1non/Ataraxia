import test from 'node:test';
import assert from 'node:assert/strict';
import { outcomeExtractionSchema, withExtractedOutcomes } from '../../scripts/core-staged-outcomes-experiment.js';
import { assertJsonSchema } from '../../src/domain/json-schema-validation.js';

test('抽出成果を元の依頼と共に渡し、権限を変更しない', () => {
  const input = { goal: 'Review only', context: 'Earlier context', constraints: ['No edits'] };
  const extraction = { result: 'Review', role_text: 'Review', outcomes: ['Review the notice'] };
  assertJsonSchema(extraction, outcomeExtractionSchema);
  const next = withExtractedOutcomes(input, extraction);
  assert.equal(next.goal, input.goal);
  assert.deepEqual(next.constraints, input.constraints);
  assert.match(next.context, /Earlier context[\s\S]*Review the notice/u);
  assert.throws(() => withExtractedOutcomes(input, { outcomes: [] }), TypeError);
});
