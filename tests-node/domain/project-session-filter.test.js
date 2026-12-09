import test from 'node:test';
import assert from 'node:assert/strict';
import { matchProjectSessionFilter } from '../../src/domain/project-session-filter.js';

test('shows every session when the query is empty and trims whitespace-only queries', () => {
  assert.deepEqual(matchProjectSessionFilter('Alpha', ['First', 'Second'], ''), {
    projectMatches: false, sessionIndexes: [0, 1], visible: true,
  });
  assert.deepEqual(matchProjectSessionFilter('Alpha', ['First'], '  \t '), {
    projectMatches: false, sessionIndexes: [0], visible: true,
  });
});

test('matches project names case-insensitively and keeps all of its sessions visible', () => {
  assert.deepEqual(matchProjectSessionFilter('Alpha_Project', ['First', 'Second'], 'ALPHA'), {
    projectMatches: true, sessionIndexes: [0, 1], visible: true,
  });
});

test('matches session titles case-insensitively and excludes sibling sessions', () => {
  assert.deepEqual(matchProjectSessionFilter('Alpha_Project', ['Planning', 'Release Notes'], 'release'), {
    projectMatches: false, sessionIndexes: [1], visible: true,
  });
});

test('hides projects without a project or session title match', () => {
  assert.deepEqual(matchProjectSessionFilter('Alpha_Project', ['Planning'], 'missing'), {
    projectMatches: false, sessionIndexes: [], visible: false,
  });
});

test('rejects invalid project names, query types, and session title arrays', () => {
  assert.throws(() => matchProjectSessionFilter('', [], 'a'), /project name/i);
  assert.throws(() => matchProjectSessionFilter('Alpha', [], null), /query/i);
  assert.throws(() => matchProjectSessionFilter('Alpha', ['ok', 1], 'a'), /session title/i);
});
