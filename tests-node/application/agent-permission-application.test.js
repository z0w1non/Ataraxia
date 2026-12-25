import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';
import { AGENT_PERMISSION_OPERATIONS, evaluateAgentPermission } from '../../src/domain/agent-permission.js';

const request = { operation: 'file.edit', project: 'p', session: 's', requestId: 'r', target: { path: 'a.txt' } };
function fixture() {
  let policy = [{ rules: [{ operation: 'file.edit', decision: 'confirm' }] }], time = 100, sequence = 0;
  const events = [];
  const app = createAgentPermissionApplication({
    loadPolicies: async () => structuredClone(policy), now: () => time, createId: () => String(++sequence),
    hashText: (text) => createHash('sha256').update(text).digest('hex'), audit: async (event) => events.push(event),
  });
  return { app, events, setPolicy: (value) => { policy = value; }, setTime: (value) => { time = value; } };
}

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
