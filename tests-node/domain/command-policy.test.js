import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import {
  createTaskCommandApprovals,
  getCommandPolicyFingerprint,
  getTaskApprovedCommandIds,
  resolveAllowlistedCommand,
  resolveAllowedCommand,
  validateCommandPolicy,
} from '../../src/domain/command-policy.js';

const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status(?: --short)?$', timeout_seconds: 30 };
const settings = { allowed_commands: [rule] };
const testRegex = (pattern, input) => new RegExp(pattern).test(input);
const fingerprint = (value) => getCommandPolicyFingerprint(value, hashUtf8Sha256);

test('command policy fingerprint delegates canonical serialization to the injected SHA-256 port', async () => {
  assert.equal(fingerprint(rule), '4e5980a1af0431f21276077e92672270bc919c9277f0d4109c2270aff020acca',
    'Existing task approval fingerprints must retain their stored SHA-256 value.');
  const calls = [];
  const hashText = (value) => { calls.push(value); return 'a'.repeat(64); };
  assert.equal(getCommandPolicyFingerprint(rule, hashText), 'a'.repeat(64));
  assert.deepEqual(calls, [JSON.stringify({ id: rule.id, executable: rule.executable,
    arguments_regex: rule.arguments_regex, timeout_seconds: rule.timeout_seconds })]);
  assert.throws(() => getCommandPolicyFingerprint(rule), /SHA-256 port/u);
  assert.throws(() => getCommandPolicyFingerprint(rule, () => 'invalid'), /invalid digest/u);
  const source = await readFile(new URL('../../src/domain/command-policy.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto/u);
});

test('validates allowlist structure and rejects duplicate IDs, unanchored patterns, and invalid timeouts', () => {
  assert.deepEqual(validateCommandPolicy(settings).allowed_commands, [rule]);
  assert.throws(() => validateCommandPolicy({ allowed_commands: [rule, rule] }), { code: 'COMMAND_POLICY_INVALID' });
  assert.throws(() => validateCommandPolicy({ allowed_commands: [{ ...rule, arguments_regex: 'status' }] }), { code: 'COMMAND_POLICY_INVALID' });
  assert.throws(() => validateCommandPolicy({ allowed_commands: [{ ...rule, timeout_seconds: 3601 }] }), { code: 'COMMAND_POLICY_INVALID' });
});

test('command policy Domain has no worker runtime dependency and requires an injected matcher', async () => {
  const source = await readFile(new URL('../../src/domain/command-policy.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:worker_threads/u);
  await assert.rejects(resolveAllowlistedCommand(settings, {
    command_id: 'git_status', arguments: ['status'],
  }), /matcher/i);
});

test('default project test command runs the Node suite without a PowerShell dependency', async () => {
  const configuration = JSON.parse(await readConfigurationSection('agent_harness'));
  const rule = validateCommandPolicy(configuration).allowed_commands.find(({ id }) => id === 'run_project_tests');
  assert.deepEqual(rule, { id: 'run_project_tests', executable: 'node',
    arguments_regex: '^tests-node/run-test-and-prune\\.js$', timeout_seconds: 120 });
  assert.deepEqual(await resolveAllowlistedCommand(configuration, {
    command_id: 'run_project_tests', arguments: ['tests-node/run-test-and-prune.js'],
  }, testRegex), { id: 'run_project_tests', executable: 'node', arguments: ['tests-node/run-test-and-prune.js'], timeout_seconds: 120 });
  assert.equal(configuration.allowed_commands.some(({ executable }) => /^(?:pwsh|powershell(?:\.exe)?)$/iu.test(executable)), false);
});

test('approves only current policy IDs and binds each approval to its canonical fingerprint', async () => {
  let saved;
  const updated = await createTaskCommandApprovals({ settings, task: { name: 'session-a', approved_command_ids: ['old'] },
    commandIds: ['git_status'], hashText: hashUtf8Sha256, saveTask: async (value) => { saved = value; } });
  assert.deepEqual(saved.approved_command_ids, ['git_status']);
  assert.equal(saved.approved_command_policy_hashes.git_status, fingerprint(rule));
  assert.deepEqual(updated, saved);
  assert.deepEqual(getTaskApprovedCommandIds(settings, saved, hashUtf8Sha256), ['git_status']);
});

test('rejects invalid or stale approvals without saving a candidate task', async () => {
  let saves = 0;
  const saveTask = async () => { saves += 1; };
  await assert.rejects(createTaskCommandApprovals({ settings, task: {}, commandIds: ['missing'], hashText: hashUtf8Sha256, saveTask }), { code: 'COMMAND_APPROVAL_INVALID' });
  await assert.rejects(createTaskCommandApprovals({ settings, task: {}, commandIds: ['git_status', 'git_status'], hashText: hashUtf8Sha256, saveTask }), { code: 'COMMAND_APPROVAL_INVALID' });
  await assert.rejects(createTaskCommandApprovals({ settings, task: {}, commandIds: ['git_status'],
    hashText: () => { throw new Error('hash unavailable'); }, saveTask }), /hash unavailable/u);
  assert.throws(() => getTaskApprovedCommandIds(settings, { approved_command_ids: ['git_status'], approved_command_policy_hashes: { git_status: '0'.repeat(64) } }, hashUtf8Sha256), { code: 'COMMAND_APPROVAL_STALE' });
  assert.equal(saves, 0);
});

test('resolves only bounded string arguments matching the approved command policy', async () => {
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: { git_status: fingerprint(rule) } };
  const resolved = await resolveAllowedCommand(settings, task, { command_id: 'git_status', arguments: ['status', '--short'] }, testRegex, hashUtf8Sha256);
  assert.deepEqual(resolved, { id: 'git_status', executable: 'git', arguments: ['status', '--short'], timeout_seconds: 30 });
  await assert.rejects(resolveAllowedCommand(settings, task, { command_id: 'git_status', arguments: ['status; whoami'] }, testRegex, hashUtf8Sha256), { code: 'COMMAND_NOT_ALLOWLISTED' });
  await assert.rejects(resolveAllowedCommand(settings, task, { command_id: 'git_status', arguments: ['status', 2] }, testRegex, hashUtf8Sha256), { code: 'COMMAND_ARGUMENT_INVALID' });
  await assert.rejects(resolveAllowedCommand(settings, { approved_command_ids: [], approved_command_policy_hashes: {} }, { command_id: 'git_status', arguments: ['status'] }, testRegex, hashUtf8Sha256), { code: 'COMMAND_NOT_APPROVED' });
});

test('resolves a configured allowlisted command without treating server configuration as task approval', async () => {
  const resolved = await resolveAllowlistedCommand(settings, { command_id: 'git_status', arguments: ['status', '--short'] }, testRegex);
  assert.deepEqual(resolved, { id: 'git_status', executable: 'git', arguments: ['status', '--short'], timeout_seconds: 30 });
  await assert.rejects(resolveAllowlistedCommand(settings, { command_id: 'missing', arguments: [] }, testRegex), { code: 'COMMAND_NOT_ALLOWLISTED' });
  await assert.rejects(resolveAllowlistedCommand(settings, { command_id: 'git_status', arguments: ['status; whoami'] }, testRegex), { code: 'COMMAND_NOT_ALLOWLISTED' });
});
