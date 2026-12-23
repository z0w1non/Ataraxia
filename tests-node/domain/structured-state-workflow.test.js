import test from 'node:test';
import assert from 'node:assert/strict';
import { createStructuredStateReportSchema, readStructuredStateProposal } from '../../src/domain/structured-state-workflow.js';

const schema = { type: 'object', properties: { response_text: { type: 'string' } }, required: ['response_text'], additionalProperties: false };
const snapshot = { project: 'p', session: 's', revision: 3, definitions: [{ id: 'progress', name: '進捗',
  description: '', schema: { type: 'integer', minimum: 0, maximum: 100 }, initial_value: 0 }], values: { progress: 5 } };

test('選択時だけ最終出力に変更欄を追加し元の契約を変更しない', () => {
  const result = createStructuredStateReportSchema(schema, snapshot);
  assert.equal(result.properties.structured_state_changes.type, 'string');
  assert.equal(schema.properties.structured_state_changes, undefined);
  assert.deepEqual(createStructuredStateReportSchema(schema, null), schema);
});

test('提案は選択された項目に限り、空の変更と不正な JSON を区別する', () => {
  assert.deepEqual(readStructuredStateProposal(snapshot, '{"progress":8}', 'run'), {
    project: 'p', session: 's', revision: 3, definitions: snapshot.definitions, changes: { progress: 8 }, run_id: 'run',
  });
  assert.equal(readStructuredStateProposal(snapshot, '{}', 'run'), null);
  assert.throws(() => readStructuredStateProposal(snapshot, '{"other":1}', 'run'));
  assert.throws(() => readStructuredStateProposal(snapshot, 'bad', 'run'));
  assert.throws(() => readStructuredStateProposal(snapshot, '{"progress":101}', 'run'));
});
