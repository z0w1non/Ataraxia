import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateJsonRepairRecord } from '../../src/domain/json-repair-records.js';
import { validateModelRequestParameters } from '../../src/application/model-settings-application.js';

test('checks session metadata identity, timestamps, status, priority, and canonical tags', () => {
  const metadata = { schema_version: 1, artifact_type: 'session', id: 'session-a', title: 'A',
    title_generated: false, title_source: 'manual', created_at: '2026-12-11T00:00:00.000Z',
    updated_at: '2026-12-11T00:00:00.000Z', task_file: 'session-a.task.json', pinned: false,
    archived: false, unread: false, tags: ['work'], status: 'todo', priority: 'high' };
  const identity = { expectedSessionId: 'session-a' };
  assert.equal(validateJsonRepairRecord('session', metadata, identity), true);
  assert.equal(validateJsonRepairRecord('session', { ...metadata, status: 'unknown' }, identity), false);
  assert.equal(validateJsonRepairRecord('session', { ...metadata, tags: ['x', 'X'] }, identity), false);
  assert.equal(validateJsonRepairRecord('session', { ...metadata, updated_at: 'not-a-date' }, identity), false);
});

test('rejects malformed workflow history, task approvals, project settings, and parameter presets', async () => {
  const identity = { expectedTaskName: 'session-a' };
  const task = { name: 'session-a', goal: '', context: '', constraints: [], working_directory: 'workspace',
    approved_command_ids: [], approved_command_policy_hashes: {}, roles: [], workflow: { terminal_state: 'Complete', stages: [] } };
  assert.equal(validateJsonRepairRecord('task', task, identity), true);
  assert.equal(validateJsonRepairRecord('task', { ...task, approved_command_ids: ['bad id'] }, identity), false);
  const state = { cycle: 0, phase: 'Core', history: [], results: {} };
  assert.equal(validateJsonRepairRecord('state', state), true);
  assert.equal(validateJsonRepairRecord('state', { ...state, history: [{ cycle: -1 }] }), false);
  assert.equal(validateJsonRepairRecord('state', { ...state, history: [{ timestamp: '2026-12-11T00:00:00Z',
    cycle: 0, phase: 'Core', role: 'core', status: 'complete', result: { summary: 'ok' }, files_changed: [], commands_run: [] }] }), true);
  assert.equal(validateJsonRepairRecord('project', { schema_version: 1, artifact_type: 'project', common_prompt: '' }), true);
  assert.equal(validateJsonRepairRecord('project', { schema_version: 1, artifact_type: 'project', core_workflow_enabled: 'yes' }), false);
  const catalog = { schema_version: 1, active_preset_id: '', presets: [], overrides: [] };
  assert.equal(validateJsonRepairRecord('model_parameter_presets', catalog, {}, { validateParameters: validateModelRequestParameters }), true);
  assert.equal(validateJsonRepairRecord('model_parameter_presets', { ...catalog, presets: [{ id: '', name: '', request_parameters: {} }] }, {},
    { validateParameters: validateModelRequestParameters }), false);
});

test('Electron routes record repairs through the structured validator', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  const application = await readFile(path.join(root, 'src/application/json-repair-document-validator.js'), 'utf8');
  assert.match(main, /import \{ createJsonRepairDocumentValidator \} from '\.\.\/application\/json-repair-document-validator\.js';/u);
  assert.match(application, /validateJsonRepairRecord\(kind, value, recordIdentity, \{ validateParameters \}\)/u);
});
