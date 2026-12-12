import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodeCommandRegexMatcher } from '../../src/platform/node-command-regex-matcher.js';

test('matches command arguments in a bounded Node worker', async () => {
  const testRegex = createNodeCommandRegexMatcher({ timeoutMs: 500 });
  assert.equal(await testRegex('^status(?: --short)?$', 'status --short'), true);
  assert.equal(await testRegex('^status$', 'status; whoami'), false);
});

test('terminates pathological allowlist regex evaluation at the configured deadline', async () => {
  const testRegex = createNodeCommandRegexMatcher({ timeoutMs: 25 });
  await assert.rejects(testRegex('^(a+)+$', `${'a'.repeat(100_000)}!`), { code: 'COMMAND_POLICY_REGEX_TIMEOUT' });
});

test('bounds regex timeout configuration', () => {
  assert.throws(() => createNodeCommandRegexMatcher({ timeoutMs: 0 }), RangeError);
  assert.throws(() => createNodeCommandRegexMatcher({ timeoutMs: 1001 }), RangeError);
});
