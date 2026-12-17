import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertJsonSchema } from '../../src/domain/json-schema-validation.js';

const supportedKeywords = new Set([
  'type', 'properties', 'required', 'additionalProperties', 'items', 'allOf', 'anyOf', 'oneOf', 'not', 'enum',
  'minLength', 'maxLength', 'pattern', 'minimum', 'maximum', 'minItems', 'maxItems',
]);

function walkSchema(schema, path) {
  assert.ok(schema && typeof schema === 'object' && !Array.isArray(schema), `${path} must be an object`);
  for (const [keyword, value] of Object.entries(schema)) {
    assert.ok(supportedKeywords.has(keyword), `${path} uses unsupported JSON Schema keyword ${keyword}`);
    if (keyword === 'properties') {
      for (const [name, child] of Object.entries(value)) walkSchema(child, `${path}.properties.${name}`);
    } else if (keyword === 'items' || keyword === 'not') walkSchema(value, `${path}.${keyword}`);
    else if (['allOf', 'anyOf', 'oneOf'].includes(keyword)) value.forEach((child, index) => walkSchema(child, `${path}.${keyword}[${index}]`));
  }
}

test('supports every JSON Schema keyword used by the existing role contract catalog', async () => {
  const source = await readFile(new URL('../../configs/role-contracts.json', import.meta.url), 'utf8');
  const contracts = JSON.parse(source);
  for (const [name, schema] of Object.entries(contracts.schemas)) walkSchema(schema, `schemas.${name}`);
});

test('role contractの全output schemaは共通resultを要求しCoreはworkflow.rolesだけを宣言する', async () => {
  const contracts = JSON.parse(await readFile(new URL('../../configs/role-contracts.json', import.meta.url), 'utf8'));
  const roles = contracts.generic_agent?.roles;
  assert.ok(Array.isArray(roles) && roles.length > 0);
  const mappedOutputSchemas = new Set();
  for (const role of roles) {
    const schema = contracts.schemas[role.output_schema_ref];
    assert.ok(schema, `${role.id} output schema exists`);
    assert.ok(schema.required.includes('result'), `${role.id} requires common result`);
    assert.equal(schema.properties.result.type, 'string', `${role.id} result is textual`);
    mappedOutputSchemas.add(role.output_schema_ref);
  }
  const declaredOutputSchemas = Object.keys(contracts.schemas).filter((name) => name.endsWith('_output')).sort();
  assert.deepEqual([...mappedOutputSchemas].sort(), declaredOutputSchemas);

  const coreOutput = contracts.schemas.agent_core_output;
  assert.deepEqual(Object.keys(coreOutput.properties).sort(), ['result', 'role_text', 'workflow']);
  assert.deepEqual(Object.keys(coreOutput.properties.workflow.properties).sort(), ['roles']);
  assert.deepEqual(Object.keys(coreOutput.properties.workflow.properties.roles.items.properties).sort(), ['display_name', 'role']);

  const promptSource = await readFile(new URL('../../data/default-user/sysprompt/core.json', import.meta.url), 'utf8');
  const corePrompt = JSON.parse(promptSource.replace(/^\uFEFF/u, '')).content;
  assert.match(corePrompt, /Do not emit stage IDs, transition fields, result keys/u);
  assert.match(corePrompt, /Return only a JSON object with `result`, `role_text`, and `workflow` containing `roles`/u);
});

test('validates nested required properties, arrays, values and rejects additional properties', () => {
  const schema = {
    type: 'object', required: ['items'], additionalProperties: false,
    properties: {
      items: { type: 'array', minItems: 1, items: {
        type: 'object', required: ['count', 'status'], additionalProperties: false,
        properties: {
          count: { type: 'integer', minimum: 1, maximum: 3 },
          status: { anyOf: [{ type: 'string', enum: ['ready'] }, { type: 'null' }] },
        },
      } },
    },
  };
  assert.doesNotThrow(() => assertJsonSchema({ items: [{ count: 2, status: 'ready' }] }, schema));
  assert.doesNotThrow(() => assertJsonSchema({ items: [{ count: 1, status: null }] }, schema));
  assert.throws(() => assertJsonSchema({ items: [{ count: 4, status: 'ready' }] }, schema), /maximum/i);
  assert.throws(() => assertJsonSchema({ items: [{ count: 2, status: 'unknown' }] }, schema), /any allowed schema/i);
  assert.throws(() => assertJsonSchema({ items: [{ count: 2, status: 'ready', extra: true }] }, schema), /additional property/i);
});

test('validates string lengths and patterns and rejects malformed schema patterns', () => {
  const schema = { type: 'string', minLength: 2, maxLength: 4, pattern: '^[A-Z]+$' };
  assert.doesNotThrow(() => assertJsonSchema('AB', schema));
  assert.throws(() => assertJsonSchema('A', schema), /shorter/i);
  assert.throws(() => assertJsonSchema('ABCDE', schema), /maxLength/i);
  assert.throws(() => assertJsonSchema('Ab', schema), /pattern/i);
  assert.throws(() => assertJsonSchema('bad\0text', { type: 'string' }), /NUL/u);
  assert.throws(() => assertJsonSchema('x', { type: 'string', pattern: '[' }), /invalid pattern/i);
});

test('validates JSON Schema composition with allOf, oneOf and not', () => {
  assert.doesNotThrow(() => assertJsonSchema({ name: 'Ari', role: 'writer' }, {
    allOf: [
      { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
      { properties: { name: { type: 'string' }, role: { enum: ['writer', 'reviewer'] } }, additionalProperties: false },
    ],
  }));
  assert.throws(() => assertJsonSchema({ role: 'writer', extra: true }, {
    allOf: [{ type: 'object' }, { additionalProperties: false }],
  }));
  assert.doesNotThrow(() => assertJsonSchema('hello', {
    oneOf: [{ type: 'string' }, { type: 'integer' }],
  }));
  assert.throws(() => assertJsonSchema('hello', {
    oneOf: [{ type: 'string' }, { type: 'string', minLength: 3 }],
  }), /exactly one/u);
  assert.doesNotThrow(() => assertJsonSchema(42, { not: { type: 'string' } }));
  assert.throws(() => assertJsonSchema('blocked', { not: { enum: ['blocked'] } }), /matches forbidden schema/u);
  assert.throws(() => assertJsonSchema('anything', { not: { type: 'unknown' } }), /schema type unknown is unsupported/u);
  assert.throws(() => assertJsonSchema('anything', { enum: [] }), /enum must be a nonempty array/u);
});

test('rejects invalid schema type and excessive schema nesting', () => {
  assert.throws(() => assertJsonSchema('value', { type: 'unknown' }), /schema type unknown is unsupported/i);
  let schema = { type: 'string' };
  for (let index = 0; index < 66; index += 1) schema = { type: 'array', items: schema };
  let value = 'leaf';
  for (let index = 0; index < 66; index += 1) value = [value];
  assert.throws(() => assertJsonSchema(value, schema), /maximum nesting/i);
});
