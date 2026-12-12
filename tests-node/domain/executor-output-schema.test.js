import test from 'node:test';
import assert from 'node:assert/strict';
import { createExecutorOutputSchema } from '../../src/domain/executor-output-schema.js';

const schema = { type: 'object', properties: { commands: { type: 'array', items: { type: 'object',
  properties: { command_id: { type: 'string' }, arguments: { type: 'array', items: { type: 'string' } } } } } } };

test('Executor schema limits command count and IDs to the task approved command set without mutating the shared contract', () => {
  const before = structuredClone(schema);
  const empty = createExecutorOutputSchema(schema, []);
  const available = createExecutorOutputSchema(schema, [{ id: 'git_status' }, { id: 'git_diff_check' }]);
  assert.equal(empty.properties.commands.maxItems, 0);
  assert.equal(available.properties.commands.maxItems, 2);
  assert.deepEqual(available.properties.commands.items.properties.command_id.enum, ['git_status', 'git_diff_check']);
  assert.deepEqual(schema, before);
  assert.equal(createExecutorOutputSchema({ ...schema, properties: { ...schema.properties,
    commands: { ...schema.properties.commands, maxItems: 1 } } }, [{ id: 'git_status' }, { id: 'git_diff_check' }])
    .properties.commands.maxItems, 1);
});

test('Executor schema rejects malformed or duplicate command identifiers and invalid command contracts', () => {
  assert.throws(() => createExecutorOutputSchema(schema, [{ id: 'bad id' }]), { code: 'EXECUTOR_SCHEMA_INVALID' });
  assert.throws(() => createExecutorOutputSchema(schema, [{ id: 'git_status' }, { id: 'git_status' }]), { code: 'EXECUTOR_SCHEMA_INVALID' });
  assert.throws(() => createExecutorOutputSchema({ type: 'object', properties: {} }, []), { code: 'EXECUTOR_SCHEMA_INVALID' });
});
