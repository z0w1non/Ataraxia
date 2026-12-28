import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSessionTaskTemplate } from '../../src/application/session-task-template.js';
import { assertCoreWorkflowMatchesRequest, getRequiredCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';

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
    'name', 'goal', 'request_media_paths', 'request_reference_paths', 'request_reference_hashes',
    'context', 'constraints', 'working_directory', 'approved_command_ids',
    'approved_command_policy_hashes', 'workflow', 'roles',
  ]);
  assert.deepEqual(task.request_media_paths, []);
  assert.deepEqual(task.request_reference_paths, []);
  assert.deepEqual(task.request_reference_hashes, {});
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
    schemas: { io: { type: 'object', required: ['result'], properties: { result: { type: 'string' } } } },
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

test('開始段階のCoreロールがない契約から実行不能なタスクを生成しない', () => {
  const roleContracts = {
    schemas: { io: { type: 'object', required: ['result'], properties: { result: { type: 'string' } } } },
    generic_agent: { roles: [roleContract('reporter', 'io', 'io')] },
  };
  assert.throws(() => createSessionTaskTemplate({
    sessionId: 'session-example', workspaceDirectory: 'workspace', roleContracts, locale: {},
  }), /core/i);
});

test('結果を必須の文字列として宣言しないロール出力をタスク生成前に拒否する', () => {
  for (const output of [
    { type: 'object' },
    { type: 'object', properties: { result: { type: 'string' } }, required: [] },
    { type: 'object', properties: { result: { type: 'number' } }, required: ['result'] },
  ]) {
    assert.throws(() => createSessionTaskTemplate({
      sessionId: 'session-example', workspaceDirectory: 'workspace',
      roleContracts: { schemas: { input: { type: 'object' }, output },
        generic_agent: { roles: [roleContract('core', 'input', 'output')] } }, locale: {},
    }), /result/u);
  }
});

test('実際の全ロール契約から必須の結果スキーマを持つタスクを生成する', async () => {
  const text = await readConfigurationSection('role_contracts');
  const roleContracts = JSON.parse(text.replace(/^\uFEFF/u, ''));
  const task = createSessionTaskTemplate({ sessionId: 'session-contract', workspaceDirectory: 'workspace', roleContracts, locale: {} });
  assert.deepEqual(task.roles.map((role) => role.id), roleContracts.generic_agent.roles.map((role) => role.id));
  for (const role of task.roles) {
    assert.equal(role.output_schema.properties.result.type, 'string', role.id);
    assert.ok(role.output_schema.required.includes('result'), role.id);
  }
});

test('候補ロールは明示選択時だけ新規タスクに追加され、全候補が結果契約を満たす', async () => {
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  const candidates = contracts.candidate_roles;
  const ids = Object.keys(candidates.purposes);
  assert.equal(ids.length, 32);
  const create = roleContracts => createSessionTaskTemplate({
    sessionId: 'session-candidates', workspaceDirectory: 'workspace', roleContracts, locale: {},
  });
  const baseline = create(contracts);
  assert.deepEqual(baseline.roles.map(role => role.id), contracts.generic_agent.roles.map(role => role.id));
  candidates.enabled = ids;
  const task = create(contracts);
  for (const id of ids) {
    const role = task.roles.find(item => item.id === id);
    assert.equal(role.purpose, candidates.purposes[id]);
    assert.equal(role.system_prompt, `agent_${id}`);
    assert.equal(role.output_schema.properties.result.type, 'string');
    assert.ok(role.output_schema.required.includes('result'));
  }
  assert.equal(baseline.roles.some(role => ids.includes(role.id)), false);
  for (const enabled of [['unknown'], [ids[0], ids[0]], ['core'], ['../unsafe']]) {
    candidates.enabled = enabled;
    assert.throws(() => create(contracts), /candidate role selection/i);
  }
});

test('読取専用の代替契約は明示選択したロールだけへ渡し実行権限の代替を拒否する', async () => {
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  const create = () => createSessionTaskTemplate({ sessionId: 'session-substitutes', workspaceDirectory: 'workspace',
    roleContracts: contracts, locale: {} });
  assert.equal(create().roles.some(role => role.id === 'analyst'), false);
  contracts.candidate_roles.enabled = ['analyst', 'critic'];
  const task = create();
  assert.deepEqual(task.roles.find(role => role.id === 'analyst').substitutes_for, ['researcher']);
  assert.deepEqual(task.roles.find(role => role.id === 'critic').substitutes_for, ['reviewer']);
  assert.deepEqual(task.approved_command_ids, []);
  contracts.candidate_roles.substitutes_for.analyst = ['executor'];
  assert.throws(create, /substitutions/u);
});

test('媒体ロールは汎用候補と独立して選択でき実行権限を付与しない', async () => {
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  const ids = ['media_planner', 'prompt_designer', 'media_generator', 'media_editor',
    'media_reviewer', 'storyboard_designer', 'audio_director'];
  assert.deepEqual(contracts.candidate_roles.enabled, []);
  contracts.candidate_roles.enabled = ['media_generator'];
  const create = () => createSessionTaskTemplate({ sessionId: 'session-media', workspaceDirectory: 'workspace',
    roleContracts: contracts, locale: {} });
  const simple = create();
  assert.deepEqual(simple.roles.filter(role => ids.includes(role.id)).map(role => role.id), ['media_generator']);
  assert.deepEqual(simple.approved_command_ids, []);
  contracts.candidate_roles.enabled = ids;
  const complex = create();
  assert.deepEqual(complex.roles.filter(role => ids.includes(role.id)).map(role => role.id), ids);
  assert.deepEqual(complex.approved_command_ids, []);
  assert.equal(complex.workflow.stages.length, 1);
  assert.deepEqual(complex.roles.find(role => role.id === 'media_generator').after_if_selected,
    ['media_planner', 'storyboard_designer', 'prompt_designer', 'audio_director']);
  assert.equal(simple.roles.find(role => role.id === 'media_generator').after_if_selected, undefined);
  contracts.candidate_roles.after_if_selected.media_planner = ['media_generator'];
  assert.throws(create, /cycle/u);
});

test('媒体の計画と評価は順序を保って対応する役割だけを置換する', async () => {
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  contracts.candidate_roles.enabled = ['media_planner', 'media_reviewer'];
  const task = createSessionTaskTemplate({ sessionId: 'session-media-routing', workspaceDirectory: 'workspace',
    roleContracts: contracts, locale: {} });
  const ids = task.roles.map(role => role.id);
  const design = (...roles) => ({ workflow: { roles: roles.map(role => ({ role })) } });
  for (const [goal, role] of [
    ['画像の指定寸法は1024x1024、実測は512x512です。内容の一致は未検証です。評価してください。', 'media_reviewer'],
    ['画像と音声から字幕付き動画を作る計画を立ててください。', 'media_planner']
  ]) {
    assert.deepEqual(getRequiredCoreWorkflowRoles(goal, task.roles), [role === 'media_reviewer' ? 'reviewer' : 'planner']);
    assert.equal(assertCoreWorkflowMatchesRequest(goal, design(role), ids, task.roles), true);
  }
  const combined = 'Plan and implement the migration.';
  assert.deepEqual(getRequiredCoreWorkflowRoles(combined, task.roles), ['planner', 'executor']);
  assert.equal(assertCoreWorkflowMatchesRequest(combined, design('media_planner', 'executor'), ids, task.roles), true);
  assert.throws(() => assertCoreWorkflowMatchesRequest(combined, design('executor', 'media_planner'), ids, task.roles));
  const verified = 'Plan and implement the migration and verify it.';
  assert.equal(assertCoreWorkflowMatchesRequest(verified, design('media_planner', 'executor', 'verifier'), ids, task.roles), true);
  assert.throws(() => assertCoreWorkflowMatchesRequest(verified, design('media_planner', 'executor', 'media_reviewer'), ids, task.roles));
});
