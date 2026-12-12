import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createLogDirectoryOpener } from '../../src/electron/log-directory-opener.js';

test('opens the preselected log directory after creating it on the active platform', async () => {
  for (const [pathApi, directory] of [[path.win32, 'C:\\Users\\sample\\AppData\\Local\\Ataraxia\\logs'],
    [path.posix, '/home/sample/.config/ataraxia/logs']]) {
    const calls = [];
    const open = createLogDirectoryOpener({ directory, pathApi,
      makeDirectory: async (...args) => calls.push(['mkdir', ...args]),
      openPath: async (...args) => { calls.push(['open', ...args]); return ''; },
    });
    assert.equal(await open(), '');
    assert.deepEqual(calls, [
      ['mkdir', directory, { recursive: true }],
      ['open', directory],
    ]);
  }
});

test('validates the log directory through the injected Node Path Adapter', () => {
  const calls = [];
  const open = createLogDirectoryOpener({ directory: '/home/sample/logs',
    pathApi: { isAbsolute(value) { calls.push(value); return true; } },
    makeDirectory: async () => {}, openPath: async () => '' });
  assert.equal(typeof open, 'function');
  assert.deepEqual(calls, ['/home/sample/logs']);
});

test('rejects nonabsolute paths and propagates platform open errors', async () => {
  assert.throws(() => createLogDirectoryOpener({ directory: 'relative/logs',
    makeDirectory: async () => {}, openPath: async () => '' }), /absolute log directory/u);
  const failure = 'The operating system could not open the folder.';
  const open = createLogDirectoryOpener({ directory: '/home/sample/logs', pathApi: path.posix,
    makeDirectory: async () => {}, openPath: async () => failure });
  assert.equal(await open(), failure);
});
