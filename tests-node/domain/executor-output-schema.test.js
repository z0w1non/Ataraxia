import test from 'node:test';
import assert from 'node:assert/strict';
import { createExecutorOutputSchema } from '../../src/domain/executor-output-schema.js';
import { assertJsonSchema } from '../../src/domain/json-schema-validation.js';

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

test('explicit create artifacts accept required structured sections without requiring a file diff', () => {
  const artifactSchema = { type: 'object', required: ['result', 'role_text', 'file_changes', 'commands'],
    properties: { result: { type: 'string' }, role_text: { type: 'string' }, file_changes: { type: 'array' },
      commands: schema.properties.commands }, additionalProperties: false };
  const result = createExecutorOutputSchema(artifactSchema, [], {
    paths: ['brief.md'], pathActions: [{ path: 'brief.md', action: 'create' }], headings: ['Scope', 'Risks'],
  });
  assert.ok(result.properties.artifact_sections);
  assert.deepEqual(result.properties.artifact_sections.required, ['Scope', 'Risks']);
  assert.ok(!result.required.includes('file_changes'));
  assert.equal(result.additionalProperties, false);
  assertJsonSchema({ result: 'prepared', role_text: '作成しました', commands: [], artifact_sections: {
    Scope: '- Known scope', Risks: '- Unknown risk',
  } }, result);
  assert.throws(() => assertJsonSchema({ result: 'prepared', role_text: '作成しました', commands: [],
    artifact_sections: { Scope: '- Known scope' } }, result));
});

test('明示された複数の成果物は変更数とパスと操作をスキーマで制約する', () => {
  const artifactSchema = { type: 'object', required: ['file_changes', 'commands'], properties: {
    commands: schema.properties.commands, file_changes: { type: 'array', items: { type: 'object', properties: {
      path: { type: 'string' }, action: { type: 'string', enum: ['create', 'modify', 'delete'] },
    } } },
  } };
  const result = createExecutorOutputSchema(artifactSchema, [], { paths: ['source.py', 'test_source.py'],
    pathActions: [{ path: 'source.py', action: 'modify' }, { path: 'test_source.py', action: 'create' }] });
  const changes = result.properties.file_changes;
  assert.equal(changes.minItems, 2);
  assert.equal(changes.maxItems, 2);
  assert.deepEqual(changes.items.properties.path.enum, ['source.py', 'test_source.py']);
  assert.deepEqual(changes.items.properties.action.enum, ['modify', 'create']);
  assert.equal(artifactSchema.properties.file_changes.minItems, undefined);
});

test('変更基準ハッシュは提示済みの作業領域と新規空ファイルの値に限定する', () => {
  const artifactSchema = { ...schema, properties: { ...schema.properties, file_changes: { type: 'array', items: {
    type: 'object', properties: { path: { type: 'string' }, action: { type: 'string' }, base_hash: { type: 'string' } },
  } } } };
  const hash = 'a'.repeat(64);
  const result = createExecutorOutputSchema(artifactSchema, [], { paths: ['source.py', 'test.py'], pathActions: [
    { path: 'source.py', action: 'modify' }, { path: 'test.py', action: 'create' },
  ] }, [{ path: 'source.py', sha256: hash, content_available: true }]);
  const variants = result.properties.file_changes.items.anyOf;
  assert.deepEqual(variants.map((item) => item.properties.base_hash.enum[0]),
    [hash, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855']);
  assert.doesNotThrow(() => assertJsonSchema({ path: 'source.py', action: 'modify', base_hash: hash }, result.properties.file_changes.items));
  assert.throws(() => assertJsonSchema({ path: 'source.py', action: 'modify', base_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' }, result.properties.file_changes.items));
});
