import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSessionSearchStatus } from '../../src/electron/session-search-status.js';

test('English session search status uses singular and plural nouns from displayed counts', () => {
  const format = (projectCount, sessionCount) => formatSessionSearchStatus({ language: 'en', projectCount, sessionCount });
  assert.equal(format(1, 1), '1 project and 1 session match.');
  assert.equal(format(1, 4), '1 project and 4 sessions match.');
  assert.equal(format(2, 1), '2 projects and 1 session match.');
  assert.equal(format(2, 4), '2 projects and 4 sessions match.');
});

test('Japanese session search status delegates to the selected-locale template', () => {
  const calls = [];
  const result = formatSessionSearchStatus({ language: 'ja', projectCount: 2, sessionCount: 5,
    formatJapanese(projectCount, sessionCount) { calls.push([projectCount, sessionCount]); return `${projectCount}件/${sessionCount}件`; } });
  assert.equal(result, '2件/5件');
  assert.deepEqual(calls, [[2, 5]]);
});

test('session search status rejects unsupported locales and invalid counts', () => {
  assert.throws(() => formatSessionSearchStatus({ language: 'fr', projectCount: 1, sessionCount: 1 }), /Unsupported session search locale/u);
  assert.throws(() => formatSessionSearchStatus({ language: 'en', projectCount: -1, sessionCount: 1 }), /non-negative integers/u);
});
