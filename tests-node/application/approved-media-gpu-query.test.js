import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createPolicyApprovedMediaGpuQuery } from '../../src/composition/approved-media-gpu-query.js';
import { getCommandPolicyFingerprint } from '../../src/domain/command-policy.js';
import { nvidiaCapacityQueryArguments } from '../../src/platform/electron-media-gpu-inventory.js';

const hashText = value => createHash('sha256').update(value).digest('hex');

function fixture() {
  const executable = resolve('nvidia-smi.exe');
  const rule = { id: 'gpu', executable, arguments_regex: '^--query-gpu=uuid,name,memory\\.total,memory\\.free --format=csv,noheader,nounits$', timeout_seconds: 30 };
  const settings = { allowed_commands: [rule] };
  const task = { approved_command_ids: ['gpu'], approved_command_policy_hashes: { gpu: getCommandPolicyFingerprint(rule, hashText) } };
  const events = [];
  let denied = false;
  const ports = { executable, workingDirectory: resolve('.'), commandId: 'gpu', hashText,
    getContext: async () => ({ project: 'p', session: 's', requestId: 'r', task }),
    getCommandSettings: async () => settings, testCommandRegex: async (pattern, text) => new RegExp(pattern).test(text),
    agentPermissions: { async runAll(requests, execute) {
      events.push(requests.map(request => request.operation));
      if (denied) throw new Error('denied');
      return execute(new AbortController().signal);
    } },
    processRunner: { async run(command, directory, { signal }) {
      events.push('run');
      assert.equal(command.executable, executable);
      assert.equal(command.timeout_seconds, 5);
      assert.deepEqual(command.arguments, nvidiaCapacityQueryArguments);
      assert.equal(directory, resolve('.'));
      assert.ok(signal instanceof AbortSignal);
      return { exit_code: 0, timed_out: false, stdout: 'GPU-123, A, 1, 1' };
    } },
  };
  return { ports, events, settings, task, deny: () => { denied = true; } };
}

test('GPU query uses current task approval and permissions before the fixed command', async () => {
  const { ports, events } = fixture();
  const query = createPolicyApprovedMediaGpuQuery(ports);
  assert.equal(await query([...nvidiaCapacityQueryArguments]), 'GPU-123, A, 1, 1');
  assert.deepEqual(events, [['command.run', 'process.start'], 'run']);
  await assert.rejects(query(['--other']), TypeError);
  assert.equal(events.length, 2);
});

test('GPU query fails closed for stale approval, changed executable and denied permission', async () => {
  const stale = fixture();
  stale.settings.allowed_commands[0].timeout_seconds = 20;
  await assert.rejects(createPolicyApprovedMediaGpuQuery(stale.ports)([...nvidiaCapacityQueryArguments]), { code: 'COMMAND_APPROVAL_STALE' });
  assert.deepEqual(stale.events, []);
  const changed = fixture();
  changed.settings.allowed_commands[0].executable = resolve('other.exe');
  changed.task.approved_command_policy_hashes.gpu = getCommandPolicyFingerprint(changed.settings.allowed_commands[0], hashText);
  await assert.rejects(createPolicyApprovedMediaGpuQuery(changed.ports)([...nvidiaCapacityQueryArguments]), { code: 'COMMAND_NOT_APPROVED' });
  assert.deepEqual(changed.events, []);
  const denied = fixture();
  denied.deny();
  await assert.rejects(createPolicyApprovedMediaGpuQuery(denied.ports)([...nvidiaCapacityQueryArguments]), /denied/u);
  assert.deepEqual(denied.events, [['command.run', 'process.start']]);
});
