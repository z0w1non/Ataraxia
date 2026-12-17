import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsonRepairProposal } from '../../src/domain/json-repair.js';
import { createJsonRepairSeed } from '../../src/domain/json-repair-seeds.js';
import { validateJsonRepairRecord } from '../../src/domain/json-repair-records.js';
import { validateModelRequestParameters } from '../../src/application/model-settings-application.js';
import { hashBytesSha256 } from '../../src/platform/node-sha256.js';
import { readFileSync } from 'node:fs';

const createProposal = (input) => createJsonRepairProposal({ ...input, hashBytes: hashBytesSha256 });

const validateObject = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.enabled !== 'boolean') {
    throw new TypeError('Expected an object with boolean enabled.');
  }
};

test('repairs a truncated user JSON object by preserving complete fields and reporting defaults', () => {
  const proposal = createProposal({
    path: 'config.json', originalBytes: Buffer.from('{\n  "enabled": true,\n  "label": "kept",\n  "broken": {\n'),
    maximumBytes: 4096, backupPath: 'config.json.corrupt.test.bak', kind: 'object',
    seed: { enabled: false, label: '', count: 0 }, validate: validateObject,
  });
  assert.equal(proposal.repairable, true);
  assert.deepEqual(proposal.value, { enabled: true, label: 'kept', count: 0 });
  assert.deepEqual(proposal.recovered, ['enabled', 'label']);
  assert.deepEqual(proposal.defaulted, ['count']);
  assert.equal(JSON.parse(proposal.json).enabled, true);
  assert.match(proposal.original_hash, /^[a-f0-9]{64}$/u);
});

test('preserves unknown complete JSON properties and refuses ambiguous or unsafe file kinds', () => {
  const unknown = createProposal({ path: 'config.json', originalBytes: Buffer.from('{\n  "enabled": true,\n  "plugin": { "x": 1 },\n'),
    maximumBytes: 4096, backupPath: 'b', kind: 'object', seed: { enabled: false }, validate: validateObject });
  assert.equal(unknown.value.plugin.x, 1);
  const journal = createProposal({ path: 'run-changes.json', originalBytes: Buffer.from('{'),
    maximumBytes: 4096, backupPath: 'b', kind: 'journal', seed: {}, validate: () => {} });
  assert.equal(journal.repairable, false);
  const resource = createProposal({ path: 'role-contracts.json', originalBytes: Buffer.from('{'),
    maximumBytes: 4096, backupPath: 'b', kind: 'resource', seed: {}, validate: () => {} });
  assert.equal(resource.repairable, false);
});

test('rejects oversized, invalid UTF-8 and schema-invalid repair candidates', () => {
  assert.throws(() => createProposal({ path: 'config.json', originalBytes: Buffer.from('{"enabled":true}'),
    maximumBytes: 4, backupPath: 'b', kind: 'object', seed: {}, validate: () => {} }), RangeError);
  const invalidUtf8 = createProposal({ path: 'config.json', originalBytes: Buffer.from([0xff]),
    maximumBytes: 4, backupPath: 'b', kind: 'object', seed: {}, validate: () => {} });
  assert.equal(invalidUtf8.repairable, false);
  assert.match(invalidUtf8.reason, /UTF-8/u);
  const invalid = createProposal({ path: 'config.json', originalBytes: Buffer.from('{'), maximumBytes: 4096,
    backupPath: 'b', kind: 'object', seed: { enabled: 'wrong' }, validate: validateObject });
  assert.equal(invalid.repairable, false);
  assert.match(invalid.reason, /enabled/u);
});

test('restores seeded scalar fields when recovered JSON values have the wrong type', () => {
  const proposal = createProposal({
    path: 'config.json', originalBytes: Buffer.from('{\n  "limit": "many",\n  "enabled": "yes",\n'),
    maximumBytes: 4096, backupPath: 'backup.bak', kind: 'config',
    seed: { limit: 3, enabled: false }, validate: (value) => {
      if (!Number.isInteger(value.limit) || typeof value.enabled !== 'boolean') throw new TypeError('scalar type mismatch');
    },
  });
  assert.equal(proposal.repairable, true);
  assert.deepEqual(proposal.value, { limit: 3, enabled: false });
  assert.deepEqual(proposal.recovered, []);
  assert.deepEqual(proposal.defaulted, ['limit', 'enabled']);
});

test('reports nested defaulted paths when recovered values have invalid types or are missing', () => {
  const proposal = createProposal({
    path: 'config.json', originalBytes: Buffer.from('{\n  "server": {"port": "bad"},\n  "enabled": true,\n'),
    maximumBytes: 4096, backupPath: 'backup.bak', kind: 'config',
    seed: { server: { host: '127.0.0.1', port: 5001 }, enabled: false },
    validate: (value) => {
      if (typeof value.server.host !== 'string' || !Number.isInteger(value.server.port)) throw new TypeError('invalid server');
    },
  });
  assert.equal(proposal.repairable, true);
  assert.deepEqual(proposal.value.server, { host: '127.0.0.1', port: 5001 });
  assert.deepEqual(proposal.recovered, ['enabled']);
  assert.deepEqual(proposal.defaulted, ['server.host', 'server.port']);
});

test('repairs personal preset catalogs by restoring schema and retaining each valid entry and pending settings', () => {
  const text = JSON.stringify({ schema_version: 'bad', active_preset_id: 7, presets: [
    { id: 'keep', name: 'Keep', request_parameters: { temperature: 0.5 } },
    { id: 'drop', name: 7, request_parameters: [] },
  ], overrides: 'broken', pending_shared_settings: { schema_version: 1,
    request_parameters: { temperature: 0.8 } } });
  const proposal = createProposal({ path: 'model-parameter-presets.json', originalBytes: Buffer.from(text),
    maximumBytes: 4096, backupPath: 'model-parameter-presets.json.corrupt.bak', kind: 'model_parameter_presets',
    seed: createJsonRepairSeed('model_parameter_presets'),
    validate: (value) => validateJsonRepairRecord('model_parameter_presets', value, {}, {
      validateParameters: validateModelRequestParameters,
    }) });

  assert.equal(proposal.repairable, true);
  assert.deepEqual(proposal.value, { schema_version: 1, active_preset_id: '',
    presets: [{ id: 'keep', name: 'Keep', request_parameters: { temperature: 0.5 } }], overrides: [],
    pending_shared_settings: { schema_version: 1, request_parameters: { temperature: 0.8 } } });
  assert.deepEqual(JSON.parse(proposal.json), proposal.value);
});

test('JSON repair Domain requires a byte hash port and has no Node crypto or Buffer dependency', () => {
  const input = { path: 'config.json', originalBytes: new Uint8Array([123]), maximumBytes: 4096,
    backupPath: 'backup.bak', kind: 'config', seed: {}, validate: () => {} };
  assert.throws(() => createJsonRepairProposal(input), /SHA-256 port/u);
  assert.throws(() => createJsonRepairProposal({ ...input, hashBytes: () => 'bad' }), /invalid digest/u);
  const source = readFileSync(new URL('../../src/domain/json-repair.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto|\bBuffer\b/u);
});
