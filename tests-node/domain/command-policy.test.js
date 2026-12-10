import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  createTaskCommandApprovals,
  getTaskApprovedCommandIds,
  resolveAllowlistedCommand,
  resolveAllowedCommand,
  validateCommandPolicy,
} from '../../src/domain/command-policy.js';

const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status(?: --short)?$', timeout_seconds: 30 };
const settings = { allowed_commands: [rule] };
const fingerprint = (value) => createHash('sha256').update(JSON.stringify({
  id: value.id, executable: value.executable, arguments_regex: value.arguments_regex, timeout_seconds: value.timeout_seconds,
})).digest('hex');

test('validates allowlist structure and rejects duplicate IDs, unanchored patterns, and invalid timeouts', () => {
  assert.deepEqual(validateCommandPolicy(settings).allowed_commands, [rule]);
  assert.throws(() => validateCommandPolicy({ allowed_commands: [rule, rule] }), { code: 'COMMAND_POLICY_INVALID' });
  assert.throws(() => validateCommandPolicy({ allowed_commands: [{ ...rule, arguments_regex: 'status' }] }), { code: 'COMMAND_POLICY_INVALID' });
  assert.throws(() => validateCommandPolicy({ allowed_commands: [{ ...rule, timeout_seconds: 3601 }] }), { code: 'COMMAND_POLICY_INVALID' });
});

test('default project test command runs the Node suite without a PowerShell dependency', async () => {
  const configuration = JSON.parse(await readFile(new URL('../../configs/agent-harness.json', import.meta.url), 'utf8'));
  const rule = validateCommandPolicy(configuration).allowed_commands.find(({ id }) => id === 'run_project_tests');
  assert.deepEqual(rule, { id: 'run_project_tests', executable: 'node',
    arguments_regex: '^tests-node/run-test-and-prune\\.js$', timeout_seconds: 120 });
  assert.deepEqual(await resolveAllowlistedCommand(configuration, {
    command_id: 'run_project_tests', arguments: ['tests-node/run-test-and-prune.js'],
  }), { id: 'run_project_tests', executable: 'node', arguments: ['tests-node/run-test-and-prune.js'], timeout_seconds: 120 });
  assert.equal(configuration.allowed_commands.some(({ executable }) => /^(?:pwsh|powershell(?:\.exe)?)$/iu.test(executable)), false);
});

test('approves only current policy IDs and binds each approval to its canonical fingerprint', async () => {
  let saved;
  const updated = await createTaskCommandApprovals({ settings, task: { name: 'session-a', approved_command_ids: ['old'] },
    commandIds: ['git_status'], saveTask: async (value) => { saved = value; } });
  assert.deepEqual(saved.approved_command_ids, ['git_status']);
  assert.equal(saved.approved_command_policy_hashes.git_status, fingerprint(rule));
  assert.deepEqual(updated, saved);
  assert.deepEqual(getTaskApprovedCommandIds(settings, saved), ['git_status']);
});

test('rejects invalid or stale approvals without saving a candidate task', async () => {
  let saves = 0;
  const saveTask = async () => { saves += 1; };
  await assert.rejects(createTaskCommandApprovals({ settings, task: {}, commandIds: ['missing'], saveTask }), { code: 'COMMAND_APPROVAL_INVALID' });
  await assert.rejects(createTaskCommandApprovals({ settings, task: {}, commandIds: ['git_status', 'git_status'], saveTask }), { code: 'COMMAND_APPROVAL_INVALID' });
  assert.throws(() => getTaskApprovedCommandIds(settings, { approved_command_ids: ['git_status'], approved_command_policy_hashes: { git_status: '0'.repeat(64) } }), { code: 'COMMAND_APPROVAL_STALE' });
  assert.equal(saves, 0);
});

test('resolves only bounded string arguments matching the approved command policy', async () => {
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: { git_status: fingerprint(rule) } };
  const resolved = await resolveAllowedCommand(settings, task, { command_id: 'git_status', arguments: ['status', '--short'] });
  assert.deepEqual(resolved, { id: 'git_status', executable: 'git', arguments: ['status', '--short'], timeout_seconds: 30 });
  await assert.rejects(resolveAllowedCommand(settings, task, { command_id: 'git_status', arguments: ['status; whoami'] }), { code: 'COMMAND_NOT_ALLOWLISTED' });
  await assert.rejects(resolveAllowedCommand(settings, task, { command_id: 'git_status', arguments: ['status', 2] }), { code: 'COMMAND_ARGUMENT_INVALID' });
  await assert.rejects(resolveAllowedCommand(settings, { approved_command_ids: [], approved_command_policy_hashes: {} }, { command_id: 'git_status', arguments: ['status'] }), { code: 'COMMAND_NOT_APPROVED' });
});

test('resolves a configured allowlisted command without treating server configuration as task approval', async () => {
  const resolved = await resolveAllowlistedCommand(settings, { command_id: 'git_status', arguments: ['status', '--short'] });
  assert.deepEqual(resolved, { id: 'git_status', executable: 'git', arguments: ['status', '--short'], timeout_seconds: 30 });
  await assert.rejects(resolveAllowlistedCommand(settings, { command_id: 'missing', arguments: [] }), { code: 'COMMAND_NOT_ALLOWLISTED' });
  await assert.rejects(resolveAllowlistedCommand(settings, { command_id: 'git_status', arguments: ['status; whoami'] }), { code: 'COMMAND_NOT_ALLOWLISTED' });
});
