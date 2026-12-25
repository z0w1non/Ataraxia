import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAgentPermission } from '../../src/domain/agent-permission.js';

const request = { operation: 'file.edit', project: 'p', session: 's', target: { path: 'src/example.js' } };
const rule = (decision, extra = {}) => ({ operation: 'file.edit', decision, ...extra });
const layer = (...rules) => ({ rules });

test('the nearest matching setting is bounded by every upper lock', () => {
  const policies = [layer(rule('confirm', { locked: true })), layer(rule('allow')), layer(rule('deny'))];
  assert.equal(evaluateAgentPermission(request, policies).decision, 'deny');
  assert.equal(evaluateAgentPermission(request, policies.slice(0, 2)).decision, 'confirm');
  assert.equal(evaluateAgentPermission(request, [layer(rule('deny')), layer(rule('allow'))]).decision, 'allow');
});

test('overlapping rules choose the strictest decision at the same level', () => {
  const policies = [layer(rule('allow')), layer(rule('allow'), rule('deny', { pathPrefix: 'src', extension: '.js' }))];
  assert.equal(evaluateAgentPermission(request, policies).decision, 'deny');
  assert.equal(evaluateAgentPermission({ ...request, target: { path: 'src-other/example.js' } }, policies).decision, 'allow');
});

test('unknown operations, malformed policies and unsafe paths fail closed', () => {
  for (const candidate of [
    { ...request, operation: 'unknown' },
    { ...request, target: { path: '../secret' } },
    { ...request, target: { path: 'C:\\secret' } },
    { ...request, target: { path: '/secret' } },
  ]) assert.equal(evaluateAgentPermission(candidate, [layer(rule('allow'))]).decision, 'deny');
  assert.equal(evaluateAgentPermission(request, [layer(rule('allow')), { rules: 'bad' }]).decision, 'deny');
  assert.equal(evaluateAgentPermission(request, [layer(rule('allow', { unexpected: true }))]).decision, 'deny');
  assert.equal(evaluateAgentPermission(request, []).decision, 'deny');
});

test('move requires permission on both source and destination', () => {
  const move = { ...request, operation: 'file.move', target: { path: 'src/a.js', destination: 'private/a.js' } };
  const policies = [layer({ operation: 'file.move', decision: 'allow' }),
    layer({ operation: 'file.move', decision: 'deny', pathPrefix: 'private' })];
  assert.equal(evaluateAgentPermission(move, policies).decision, 'deny');
});
