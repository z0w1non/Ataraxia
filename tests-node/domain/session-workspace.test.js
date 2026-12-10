import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { normalizeLegacySessionWorkspace } from '../../src/domain/session-workspace.js';

test('accepts the current relative contract and relocatable legacy Windows and POSIX paths', () => {
  const sessionId = 'session-20261210-010203-a1b2c3d4';
  assert.equal(normalizeLegacySessionWorkspace(path.win32.join('F:\\old-root', 'projects', 'Renamed', 'sessions', sessionId, 'workspace'), sessionId), 'workspace');
  assert.equal(normalizeLegacySessionWorkspace(path.posix.join('/old-root', 'projects', 'Renamed', 'sessions', sessionId, 'workspace'), sessionId), 'workspace');
});

test('rejects unrelated absolute paths, traversal and malformed legacy paths', () => {
  const sessionId = 'session-a';
  for (const value of ['../outside', 'C:\\outside', '/outside', 'C:\\projects\\x\\sessions\\session-b\\workspace', '/projects/x/sessions/session-a/task.json', 'C:\\projects\\x\\sessions\\session-a\\workspace\0escape']) {
    assert.equal(normalizeLegacySessionWorkspace(value, sessionId), null, value);
  }
});
