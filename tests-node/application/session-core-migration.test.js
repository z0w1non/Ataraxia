import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateSessionTaskForCore } from '../../src/application/session-core-migration.js';

const roles = ['core', 'reporter', 'planner'].map((id) => ({ id, display_name: `名前 ${id}`,
  system_prompt: `${id}.json`, input_schema: { type: 'object' }, output_schema: { type: 'object' } }));

function legacyTask() {
  return { name: 'session-legacy', goal: '合成課題', working_directory: 'workspace', roles: [structuredClone(roles[2])],
    workflow: { terminal_state: 'Complete', initial_stage: 'Plan', stages: [
      { id: 'Plan', role: 'planner', default_next: 'Complete', transitions: [{ next: 'Complete' }] },
    ] } };
}

test('既存タスクをCore開始形へ移行し保存・再読込後も履歴と設定を保つ', () => {
  const original = legacyTask();
  delete original.roles[0].display_name;
  const migrated = migrateSessionTaskForCore(original, roles);
  assert.equal(migrated.changed, true);
  assert.deepEqual(original.workflow.stages.map((stage) => stage.id), ['Plan']);
  assert.deepEqual(migrated.task.roles.map((role) => role.id), ['planner', 'core', 'reporter']);
  assert.equal(migrated.task.roles[0].display_name, '名前 planner');
  assert.deepEqual(migrated.task.workflow.stages[0], { id: 'Core', role: 'core', allowed_next_stages: ['Plan'],
    default_next: 'Plan', transitions: [{ next: 'Plan' }] });
  assert.deepEqual(migrated.task.workflow.stages[1], original.workflow.stages[0]);
  assert.equal(Object.hasOwn(migrated.task.workflow, 'initial_stage'), false);
  assert.equal(migrated.task.workflow.waiting_state, 'AwaitUser');
  assert.equal(migrated.task.workflow.replan_state, 'ReplanCore');
  assert.equal(migrated.task.workflow.max_core_replans_per_query, 2);
  const reloaded = JSON.parse(JSON.stringify(migrated.task));
  assert.deepEqual(migrateSessionTaskForCore(reloaded, roles), { task: reloaded, changed: false });
});

test('予約Core段階の衝突と不足したシステムロールを変更前に拒否する', () => {
  const task = legacyTask();
  task.workflow.stages.push({ id: 'Core', role: 'planner' });
  const original = structuredClone(task);
  assert.throws(() => migrateSessionTaskForCore(task, roles), /Core/u);
  assert.deepEqual(task, original);
  assert.throws(() => migrateSessionTaskForCore(legacyTask(), roles.filter((role) => role.id !== 'reporter')), /reporter/u);
});

test('既存Core段階を先頭へ移し既存の設定値を維持する', () => {
  const task = legacyTask();
  task.workflow.waiting_state = 'Wait';
  task.workflow.max_core_replans_per_query = 0;
  task.workflow.stages.push({ id: 'Core', role: 'core', default_next: 'Plan', transitions: [{ next: 'Plan' }] });
  const { task: migrated } = migrateSessionTaskForCore(task, roles);
  assert.deepEqual(migrated.workflow.stages.map((stage) => stage.id), ['Core', 'Plan']);
  assert.equal(migrated.workflow.waiting_state, 'Wait');
  assert.equal(migrated.workflow.max_core_replans_per_query, 0);
});
