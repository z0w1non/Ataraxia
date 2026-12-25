import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createAuthorizedConfigurationChange } from '../../src/application/authorized-configuration-change.js';
import { createAgentPermissionApplication } from '../../src/application/agent-permission-application.js';
import { createDefaultAgentPermissionSettings } from '../../src/application/agent-permission-store.js';

function setup() {
  const policy = createDefaultAgentPermissionSettings().application, effects = [];
  const hashText = value => createHash('sha256').update(value).digest('hex');
  const permissions = createAgentPermissionApplication({ loadPolicies: () => [policy], now: Date.now,
    createId: randomUUID, hashText, audit: async () => {} });
  const changes = { apply: async value => effects.push(value), list: async () => [], restore: async () => {} };
  const app = createAuthorizedConfigurationChange({ permissions, changes, hashText, createId: randomUUID,
    now: Date.now, verifyContext: context => context?.project === 'p' && context?.session === 's' });
  return { app, policy, effects, permissions };
}
const context = { project: 'p', session: 's' };
const proposals = [{ path: 'gui.theme', current: 'light', value: 'dark', reason: 'test' }];

test('reviewed changes use a one-time permission and leave no grants', async () => {
  const { app, effects, permissions } = setup();
  await app.applyReviewed(proposals, context);
  assert.deepEqual(effects, [proposals]);
  assert.deepEqual(permissions.listApprovals().grants, []);
});

test('denied or invalid context prevents every change and grant', async () => {
  const { app, policy, effects, permissions } = setup();
  policy.rules.find(rule => rule.operation === 'settings.change').decision = 'deny';
  await assert.rejects(app.applyReviewed(proposals, context));
  await assert.rejects(app.applyReviewed(proposals, { project: 'p', session: 'other' }));
  assert.deepEqual(effects, []);
  assert.deepEqual(permissions.listApprovals().grants, []);
});
