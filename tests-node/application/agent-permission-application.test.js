import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';
import { AGENT_PERMISSION_OPERATIONS, evaluateAgentPermission } from '../../src/domain/agent-permission.js';

const request = { operation: 'file.edit', project: 'p', session: 's', requestId: 'r', target: { path: 'a.txt' } };

test('invalidation during confirmation audit cannot resurrect a pending approval', async () => {
  let resume, started;
  const ready = new Promise(resolve => { started = resolve; });
  const wait = new Promise(resolve => { resume = resolve; });
  const app = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: [{ operation: 'file.edit', decision: 'confirm' }] }],
    now: () => 100, createId: () => 'id',
    hashText: text => createHash('sha256').update(text).digest('hex'),
    audit: async event => { if (event.phase === 'confirmation-required') { started(); await wait; } },
  });
  const checking = app.preflight(request);
  await ready;
  app.invalidate();
  resume();
  await assert.rejects(checking, { code: 'AGENT_PERMISSION_REVOKED' });
  assert.deepEqual(app.listApprovals().pending, []);
});

test('dismissal during approval audit cannot grant a dismissed request', async () => {
  let resume, started, sequence = 0;
  const ready = new Promise(resolve => { started = resolve; });
  const wait = new Promise(resolve => { resume = resolve; });
  const app = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: [{ operation: 'file.edit', decision: 'confirm' }] }],
    now: () => 100, createId: () => String(++sequence),
    hashText: text => createHash('sha256').update(text).digest('hex'),
    audit: async event => { if (event.phase === 'granted') { started(); await wait; } },
  });
  await assert.rejects(app.preflight(request), { code: 'AGENT_PERMISSION_CONFIRM' });
  const id = app.listApprovals().pending[0].id;
  const approving = app.approvePending(id, { scope: 'session', expiresAt: 200 });
  await ready;
  await app.dismissPending(id);
  resume();
  await assert.rejects(approving, { code: 'AGENT_PERMISSION_REVOKED' });
  assert.deepEqual(app.listApprovals().grants, []);
});
function fixture() {
  let policy = [{ rules: [{ operation: 'file.edit', decision: 'confirm' }] }], time = 100, sequence = 0;
  const events = [];
  const app = createAgentPermissionApplication({
    loadPolicies: async () => structuredClone(policy), now: () => time, createId: () => String(++sequence),
    hashText: (text) => createHash('sha256').update(text).digest('hex'), audit: async (event) => events.push(event),
  });
  return { app, events, setPolicy: (value) => { policy = value; }, setTime: (value) => { time = value; } };
}

test('明示許可を要求した操作は許可済み方針でも承認まで実行しない', async () => {
  const { app, setPolicy } = fixture();
  setPolicy([{ rules: [{ operation: 'file.edit', decision: 'allow' }] }]);
  const explicit = { ...request, requireExplicitConfirmation: true };
  let effects = 0;
  await assert.rejects(app.run(explicit, async () => { effects++; }), { code: 'AGENT_PERMISSION_CONFIRM' });
  assert.equal(effects, 0);
  const pending = app.listApprovals().pending[0];
  await assert.rejects(app.approvePending(pending.id, { scope: 'session', expiresAt: 200 }), { code: 'AGENT_PERMISSION_DENIED' });
  await app.approvePending(pending.id, { scope: 'request', expiresAt: 200 });
  await app.run(explicit, async () => { effects++; });
  assert.equal(effects, 1);
  setPolicy([{ rules: [{ operation: 'file.edit', decision: 'deny' }] }]);
  await assert.rejects(app.run(explicit, async () => { effects++; }), { code: 'AGENT_PERMISSION_DENIED' });
  assert.equal(effects, 1);
});

test('approval is bound to target, session, request and policy revision', async () => {
  const f = fixture();
  await assert.rejects(f.app.run(request, async () => assert.fail()), { code: 'AGENT_PERMISSION_CONFIRM' });
  const grant = await f.app.grant(request, { scope: 'once', expiresAt: 200 });
  for (const other of [{ ...request, session: 'other' }, { ...request, requestId: 'other' },
    { ...request, target: { path: 'b.txt' } }]) {
    await assert.rejects(f.app.run(other, async () => assert.fail(), { grant }), { code: 'AGENT_PERMISSION_CONFIRM' });
  }
  f.setPolicy([{ rules: [{ operation: 'file.edit', decision: 'confirm', locked: true }] }]);
  await assert.rejects(f.app.run(request, async () => assert.fail(), { grant }), { code: 'AGENT_PERMISSION_CONFIRM' });
});

test('one-use approvals expire and cannot override deny', async () => {
  const f = fixture();
  const grant = await f.app.grant(request, { scope: 'once', expiresAt: 200 });
  assert.equal(await f.app.run(request, async () => 42, { grant }), 42);
  await assert.rejects(f.app.run(request, async () => assert.fail(), { grant }), { code: 'AGENT_PERMISSION_CONFIRM' });
  const expired = await f.app.grant(request, { scope: 'session', expiresAt: 150 });
  f.setTime(150);
  await assert.rejects(f.app.run(request, async () => assert.fail(), { grant: expired }), { code: 'AGENT_PERMISSION_CONFIRM' });
  f.setPolicy([{ rules: [{ operation: 'file.edit', decision: 'deny' }] }]);
  await assert.rejects(f.app.run(request, async () => assert.fail(), { grant: expired }), { code: 'AGENT_PERMISSION_DENIED' });
  await assert.rejects(f.app.grant(request, { scope: 'session', expiresAt: 300 }), { code: 'AGENT_PERMISSION_DENIED' });
  assert.ok(f.events.every((event) => !JSON.stringify(event).includes('a.txt')));
});

test('revocation aborts running work and prevents future use', async () => {
  const f = fixture();
  const grant = await f.app.grant(request, { scope: 'session', expiresAt: 200 });
  let started;
  const ready = new Promise((resolve) => { started = resolve; });
  const running = f.app.run(request, (signal) => new Promise((resolve, reject) => {
    started();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }), { grant });
  await ready;
  f.app.revoke(grant);
  await assert.rejects(running, { code: 'AGENT_PERMISSION_REVOKED' });
  await assert.rejects(f.app.run(request, async () => assert.fail(), { grant }), { code: 'AGENT_PERMISSION_CONFIRM' });
});

test('policy invalidation aborts already allowed work', async () => {
  const f = fixture();
  f.setPolicy([{ rules: [{ operation: 'file.edit', decision: 'allow' }] }]);
  let started;
  const ready = new Promise((resolve) => { started = resolve; });
  const running = f.app.run(request, (signal) => new Promise((resolve, reject) => {
    started();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  await ready;
  f.app.invalidate();
  await assert.rejects(running, { code: 'AGENT_PERMISSION_REVOKED' });
});

test('search filtering honors path-specific search and read restrictions', async () => {
  const f = fixture();
  f.setPolicy([{ rules: [
    { operation: 'file.search', decision: 'allow' }, { operation: 'file.read', decision: 'allow' },
    { operation: 'file.search', decision: 'deny', pathPrefix: 'private' },
    { operation: 'file.read', decision: 'deny', pathPrefix: 'secret' },
  ] }]);
  assert.deepEqual(await f.app.readablePaths(request, ['public/a', 'private/a', 'secret/a']), ['public/a']);
});

test('every registered operation denies execution before side effects under a deny policy', async () => {
  const targets = {
    'command.run': { commandId: 'test', arguments: ['--check'] },
    'process.start': { id: 'test', owner: 'workspace' }, 'process.stop': { id: 'test', owner: 'workspace' },
    'network.fetch': { endpoint: 'https://example.invalid/', dataType: 'document' },
    'network.send': { endpoint: 'https://example.invalid/', dataType: 'document', payloadHash: 'a'.repeat(64) },
    'api.call': { endpoint: 'https://example.invalid/', server: 'test', tool: 'read', payloadHash: 'a'.repeat(64) },
    'mcp.invoke': { server: 'test', tool: 'read', payloadHash: 'a'.repeat(64) },
  };
  for (const operation of AGENT_PERMISSION_OPERATIONS) {
    const target = targets[operation] ?? (operation.startsWith('file.')
      ? { path: 'a.txt', ...(operation === 'file.move' ? { destination: 'b.txt' } : {}) } : { id: 'test' });
    const input = { ...request, operation, target };
    const allow = [{ rules: [{ operation, decision: 'allow' }] }];
    assert.equal(evaluateAgentPermission(input, allow).decision, operation === 'permissions.change' ? 'deny' : 'allow', operation);
    const f = fixture();
    f.setPolicy([{ rules: [{ operation, decision: 'deny' }] }]);
    let effects = 0;
    await assert.rejects(f.app.run(input, async () => { effects++; }), { code: 'AGENT_PERMISSION_DENIED' }, operation);
    assert.equal(effects, 0, operation);
    assert.ok(f.events.some((event) => event.phase === 'denied'), operation);
  }
});

test('compound operations deny before dispatch or consuming an earlier approval', async () => {
  const f = fixture();
  f.setPolicy([{ rules: [{ operation: 'file.edit', decision: 'confirm' }, { operation: 'file.delete', decision: 'deny' }] }]);
  const grant = await f.app.grant(request, { scope: 'once', expiresAt: 200 });
  const deletion = { ...request, operation: 'file.delete', target: { path: 'b.txt' } };
  await assert.rejects(f.app.runAll([request, deletion], async () => assert.fail('dispatched')), { code: 'AGENT_PERMISSION_DENIED' });
  assert.equal(await f.app.run(request, async () => 'still valid', { grant }), 'still valid');
});

test('compound operations bind one context and snapshot targets before asynchronous checks', async () => {
  const f = fixture();
  f.setPolicy([{ rules: [{ operation: 'file.edit', decision: 'allow' }] }]);
  await assert.rejects(f.app.runAll([request, { ...request, session: 'other' }], async () => assert.fail()),
    { code: 'AGENT_PERMISSION_DENIED' });
  const inputs = [structuredClone(request), { ...request, target: { path: 'b.txt' } }];
  const running = f.app.runAll(inputs, async () => 'done');
  inputs[1].target.path = 'changed.txt';
  assert.equal(await running, 'done');
  assert.ok(!f.events.some(event => JSON.stringify(event).includes('changed.txt')));
});

test('compound operations propagate revocation during execution', async () => {
  const f = fixture();
  f.setPolicy([{ rules: [{ operation: 'file.edit', decision: 'confirm' }, { operation: 'file.read', decision: 'allow' }] }]);
  const grant = await f.app.grant(request, { scope: 'session', expiresAt: 200 });
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const running = f.app.runAll([{ ...request, operation: 'file.read' }, request], signal => new Promise((resolve, reject) => {
    started();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  await ready;
  f.app.revoke(grant);
  await assert.rejects(running, { code: 'AGENT_PERMISSION_REVOKED' });
});

test('compound operations recheck earlier permissions before dispatch', async () => {
  let reads = 0;
  const app = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: [
      { operation: 'file.edit', decision: ++reads >= 5 ? 'deny' : 'allow' },
      { operation: 'file.read', decision: 'allow' },
    ] }],
    now: () => 100, createId: () => 'id',
    hashText: text => createHash('sha256').update(text).digest('hex'), audit: async () => {},
  });
  await assert.rejects(app.runAll([request, { ...request, operation: 'file.read' }], async () => assert.fail('dispatched')),
    error => ['AGENT_PERMISSION_REVOKED', 'AGENT_PERMISSION_DENIED'].includes(error.code));
});

test('compound operations list all required confirmations without executing', async () => {
  const f = fixture();
  const other = { ...request, target: { path: 'b.txt' } };
  await assert.rejects(f.app.runAll([request, other], async () => assert.fail()), { code: 'AGENT_PERMISSION_CONFIRM' });
  assert.deepEqual(f.app.listApprovals().pending.map(item => item.target.path).sort(), ['a.txt', 'b.txt']);
});

test('compound operations stop when an approval expires during execution', async () => {
  const app = createAgentPermissionApplication({
    loadPolicies: async () => [{ rules: [
      { operation: 'file.edit', decision: 'confirm' }, { operation: 'file.read', decision: 'allow' },
    ] }],
    now: Date.now, createId: () => 'approval',
    hashText: text => createHash('sha256').update(text).digest('hex'), audit: async () => {},
  });
  const grant = await app.grant(request, { scope: 'session', expiresAt: Date.now() + 100 });
  assert.ok(grant);
  let watchdog;
  try {
    await assert.rejects(app.runAll([{ ...request, operation: 'file.read' }, request], signal =>
      new Promise((resolve, reject) => {
        watchdog = setTimeout(() => reject(new Error('approval did not expire')), 2000);
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      })), { code: 'AGENT_PERMISSION_REVOKED' });
  } finally { clearTimeout(watchdog); }
});
