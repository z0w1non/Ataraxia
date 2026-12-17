import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsonRepairSeed } from '../../src/domain/json-repair-seeds.js';

test('セッションの修復日時に暗黙の時計を使用しない', () => {
  assert.throws(() => createJsonRepairSeed('session', { identity: 'session-abc' }), /clock/i);
});

test('session metadata seed matches the session directory and task filename contract', () => {
  const value = createJsonRepairSeed('session', { identity: 'session-abc',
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
  const value = createJsonRepairSeed('task', { identity: 'session-abc.task.json' });
  assert.equal(value.name, 'session-abc');
  assert.equal(value.working_directory, 'workspace');
  assert.deepEqual(value.workflow, {
    terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    max_core_replans_per_query: 2, stages: [],
  });
  assert.deepEqual(value.roles, []);
  assert.deepEqual(value.constraints, []);
});

test('Domain seed generation accepts template values without filesystem or path modules', async () => {
  const templateSeed = { version: 1, nested: { value: true } };
  const value = createJsonRepairSeed('config', { templateSeed });
  assert.deepEqual(value, templateSeed);
  assert.notEqual(value, templateSeed);
  const source = await (await import('node:fs/promises')).readFile(new URL('../../src/domain/json-repair-seeds.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]node:(?:fs|path)/u);
});
