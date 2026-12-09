import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionTaskTemplate } from '../../src/application/session-task-template.js';

function roleContract(id, input, output) {
  return {
    id,
    system_prompt: `Instruction for ${id}`,
    purpose: `Purpose for ${id}`,
    input_schema_ref: input,
    output_schema_ref: output,
    message_structure: { roles: ['system', 'user'] },
  };
}

test('creates a portable task shape with relative workspace location and resolved role schemas', () => {
  const roleContracts = {
    schemas: {
      input: { type: 'object', properties: { request: { type: 'string' } } },
      output: { type: 'object', required: ['result'], properties: { result: { type: 'string' } } },
    },
    generic_agent: { roles: [roleContract('core', 'input', 'output'), roleContract('reporter', 'input', 'output')] },
  };

  const task = createSessionTaskTemplate({
    sessionId: 'session-20261206-070000-1234abcd',
    workspaceDirectory: 'workspace',
    roleContracts,
    locale: { gui_role_core: '設計', gui_role_reporter: '報告' },
  });

  assert.deepEqual(Object.keys(task), [
    'name', 'goal', 'context', 'constraints', 'working_directory', 'approved_command_ids',
    'approved_command_policy_hashes', 'workflow', 'roles',
  ]);
  assert.equal(task.name, 'session-20261206-070000-1234abcd');
  assert.equal(task.working_directory, 'workspace');
  assert.equal(task.working_directory.includes(':'), false);
  assert.deepEqual(task.workflow, {
    terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    max_core_replans_per_query: 2,
    stages: [{
      id: 'Core', role: 'core', allowed_next_stages: ['Core'], default_next: 'Core',
      transitions: [{ next: 'Core' }],
    }],
  });
  assert.deepEqual(task.roles.map((role) => role.id), ['core', 'reporter']);
  assert.equal(task.roles[0].display_name, '設計');
  assert.deepEqual(task.roles[1].input_schema, roleContracts.schemas.input);
  assert.deepEqual(task.roles[1].output_schema, roleContracts.schemas.output);
  task.roles[0].input_schema.properties.request.type = 'number';
  assert.equal(roleContracts.schemas.input.properties.request.type, 'string');
});

test('falls back to the role ID when a localized role name is missing', () => {
  const roleContracts = {
    schemas: { io: { type: 'object' } },
    generic_agent: { roles: [roleContract('core', 'io', 'io')] },
  };

  const task = createSessionTaskTemplate({
    sessionId: 'session-example', workspaceDirectory: 'workspace', roleContracts, locale: {},
  });

  assert.equal(task.roles[0].display_name, 'core');
});

test('rejects incomplete role contracts before producing a task template', () => {
  assert.throws(() => createSessionTaskTemplate({
    sessionId: 'session-example', workspaceDirectory: 'workspace', roleContracts: {}, locale: {},
  }), /role contracts/i);

  assert.throws(() => createSessionTaskTemplate({
    sessionId: 'session-example', workspaceDirectory: 'workspace',
    roleContracts: { schemas: {}, generic_agent: { roles: [roleContract('core', 'missing', 'missing')] } },
    locale: {},
  }), /schema/i);

  assert.throws(() => createSessionTaskTemplate({
    sessionId: 'session-example', workspaceDirectory: '../outside',
    roleContracts: { schemas: {}, generic_agent: { roles: [roleContract('core', 'missing', 'missing')] } },
    locale: {},
  }), /workspace/i);
});
