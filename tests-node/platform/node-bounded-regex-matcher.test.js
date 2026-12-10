import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodeBoundedRegexMatcher } from '../../src/platform/node-bounded-regex-matcher.js';

test('matches supported patterns under a bounded Node regex execution port', () => {
  const match = createNodeBoundedRegexMatcher({ timeoutMs: 50 });
  assert.equal(match('/alpha/i', 'ALPHA'), true);
  assert.equal(match('/^line/m', 'first\nline'), true);
  assert.throws(() => match('/alpha/g', 'alpha'), { code: 'KNOWLEDGE_NOTE_REGEX_INVALID' });
  assert.throws(() => match('/(/', 'alpha'), { code: 'KNOWLEDGE_NOTE_REGEX_INVALID' });
});

test('stops catastrophic regular expressions within the configured execution budget', () => {
  const match = createNodeBoundedRegexMatcher({ timeoutMs: 5 });
  assert.throws(() => match('/(a+)+$/', `${'a'.repeat(100_000)}!`), { code: 'KNOWLEDGE_REGEX_TIMEOUT' });
});
