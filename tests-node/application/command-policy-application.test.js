import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandPolicyApplication } from '../../src/application/command-policy-application.js';

const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 };

test('updates only the allowlist after full validation and preserves unknown harness settings', async () => {
  const settings = { workspace: { max_file_bytes: 8192 }, extension_setting: { keep: true }, allowed_commands: [] };
  const saved = [];
  const application = createCommandPolicyApplication({ settings, saveSettings: async (value) => saved.push(structuredClone(value)) });
  assert.deepEqual(await application.updateAllowedCommands([rule]), { allowed_commands: [rule] });
  assert.deepEqual(saved[0], { ...settings, allowed_commands: [rule] });
  assert.deepEqual(application.getAllowedCommands(), [rule]);
});

test('rejects invalid candidates before saving or changing active policy', async () => {
  const settings = { allowed_commands: [rule] };
  let saves = 0;
  const application = createCommandPolicyApplication({ settings, saveSettings: async () => { saves += 1; } });
  await assert.rejects(application.updateAllowedCommands([{ ...rule, arguments_regex: 'status' }]), { code: 'COMMAND_POLICY_INVALID' });
  assert.equal(saves, 0);
  assert.deepEqual(application.getAllowedCommands(), [rule]);
});

test('keeps the active policy unchanged when atomic persistence fails', async () => {
  const settings = { allowed_commands: [] };
  const application = createCommandPolicyApplication({ settings, saveSettings: async () => { throw new Error('disk unavailable'); } });
  await assert.rejects(application.updateAllowedCommands([rule]), /disk unavailable/);
  assert.deepEqual(application.getAllowedCommands(), []);
});
