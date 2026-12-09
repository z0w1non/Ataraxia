import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsonRepairSeed } from '../../src/domain/json-repair-seeds.js';

test('session metadata seed matches the session directory and task filename contract', () => {
  const value = createJsonRepairSeed('session', '/data/projects/P/sessions/session-abc/session.json', {
    now: () => new Date('2026-12-07T00:00:00.000Z'),
  });
  assert.deepEqual(value, {
    schema_version: 1, artifact_type: 'session', id: 'session-abc', title: 'session-abc',
    title_generated: false, title_source: 'recovered', created_at: '2026-12-07T00:00:00.000Z',
    updated_at: '2026-12-07T00:00:00.000Z', task_file: 'session-abc.task.json',
    pinned: false, archived: false, unread: false, tags: [], status: '', priority: '',
  });
});

test('task seed contains the relative workspace and workflow structure expected by execution', () => {
  const value = createJsonRepairSeed('task', '/data/projects/P/sessions/session-abc.task.json');
  assert.equal(value.name, 'session-abc');
  assert.equal(value.working_directory, 'workspace');
  assert.deepEqual(value.workflow, {
    terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    max_core_replans_per_query: 2, stages: [],
  });
  assert.deepEqual(value.roles, []);
  assert.deepEqual(value.constraints, []);
});
