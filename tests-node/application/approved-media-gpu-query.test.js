import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createPolicyApprovedMediaGpuQuery, createSessionMediaCapacityObservation } from '../../src/composition/approved-media-gpu-query.js';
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

test('session diagnostics use stored task approval and retain the request across confirmation retries', async () => {
  const { ports, task, events } = fixture();
  let id = 0, denied = true;
  const requests = [];
  const permissions = { async runAll(input, execute) {
    requests.push(input[0].requestId);
    if (denied) throw new Error('confirmation required');
    return execute(new AbortController().signal);
  } };
  const observe = createSessionMediaCapacityObservation({ ...ports,
    getGPUInfo: async () => ({ gpuDevice: [{ deviceString: 'A' }] }), getTask: async () => task,
    getCommandSettings: async () => ports.getCommandSettings(), resolveWorkspace: async () => resolve('.'),
    agentPermissions: permissions, createId: () => 'request-' + ++id });
  const identity = { projectName: 'Project', sessionId: 'session-test' };
  const paths = { destination: resolve('.'), temporary: resolve('.') };
  assert.equal((await observe(identity, paths)).gpus[0].free_bytes, null);
  assert.deepEqual(events, []);
  denied = false;
  const result = await observe(identity, paths);
  assert.equal(result.gpus[0].free_bytes, 1024 * 1024);
  assert.deepEqual(requests, ['request-1', 'request-1']);
  assert.deepEqual(events, ['run']);
  task.approved_command_ids = [];
  await observe(identity, paths);
  assert.deepEqual(events, ['run']);
  await assert.rejects(observe({ ...identity, projectName: '../bad' }, paths), TypeError);
});

test('GPU query rechecks the task after permission confirmation', async () => {
  const { ports, task, events } = fixture();
  const query = createPolicyApprovedMediaGpuQuery({ ...ports, agentPermissions: { async runAll(_requests, execute) {
    task.approved_command_ids = [];
    return execute(new AbortController().signal);
  } } });
  await assert.rejects(query([...nvidiaCapacityQueryArguments]), { code: 'COMMAND_NOT_APPROVED' });
  assert.deepEqual(events, []);
});

test('concurrent session diagnostics share one approved GPU query', async () => {
  const { ports, task, events } = fixture();
  let start, release;
  const started = new Promise(resolve => { start = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const run = ports.processRunner.run;
  const observe = createSessionMediaCapacityObservation({ ...ports,
    getGPUInfo: async () => ({ gpuDevice: [{ deviceString: 'A' }] }), getTask: async () => task,
    resolveWorkspace: async () => resolve('.'), createId: () => 'shared-request',
    processRunner: { async run(...args) { start(); await gate; return run(...args); } } });
  const identity = { projectName: 'Project', sessionId: 'session-test' };
  const paths = { destination: resolve('.'), temporary: resolve('.') };
  const first = observe(identity, paths);
  await started;
  const second = observe(identity, paths);
  await new Promise(resolve => setImmediate(resolve));
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.gpus[0].free_bytes, 1024 * 1024);
  assert.equal(b.gpus[0].free_bytes, 1024 * 1024);
  assert.deepEqual(events, [['command.run', 'process.start'], 'run']);
});

test('session GPU confirmation cannot execute after the diagnostic request expires', async () => {
  const { ports, task, events } = fixture();
  let time = 0, sequence = 0;
  const requests = [];
  const observe = createSessionMediaCapacityObservation({ ...ports,
    getGPUInfo: async () => ({ gpuDevice: [{ deviceString: 'A' }] }), getTask: async () => task,
    resolveWorkspace: async () => resolve('.'), createId: () => 'request-' + ++sequence,
    now: () => time, agentPermissions: { async runAll(input, execute) {
      requests.push(input[0].requestId);
      if (requests.length === 1) time = 120_000;
      return execute(new AbortController().signal);
    } } });
  const identity = { projectName: 'Project', sessionId: 'session-test' };
  const paths = { destination: resolve('.'), temporary: resolve('.') };
  assert.equal((await observe(identity, paths)).gpus[0].free_bytes, null);
  assert.deepEqual(events, []);
  assert.equal((await observe(identity, paths)).gpus[0].free_bytes, 1024 * 1024);
  assert.deepEqual(requests, ['request-1', 'request-2']);
  assert.deepEqual(events, ['run']);
});

test('GPU query rechecks the request after asynchronous policy resolution', async () => {
  const { ports, task, events } = fixture();
  let reads = 0;
  const query = createPolicyApprovedMediaGpuQuery({ ...ports, getContext: async () => ({
    project: 'p', session: 's', requestId: ++reads < 3 ? 'r' : 'new-request', task
  }) });
  await assert.rejects(query([...nvidiaCapacityQueryArguments]), { code: 'COMMAND_APPROVAL_STALE' });
  assert.deepEqual(events, [['command.run', 'process.start']]);
});
