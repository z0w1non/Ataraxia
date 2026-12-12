import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNodeUserDataRoot } from '../../src/platform/node-user-data-path.js';

test('user data roots follow the platform application-data conventions', () => {
  assert.equal(resolveNodeUserDataRoot({ platform: 'win32', homeDirectory: 'C:\\Users\\sample',
    env: { LOCALAPPDATA: 'C:\\Users\\sample\\AppData\\Local' } }), 'C:\\Users\\sample\\AppData\\Local\\Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'win32', homeDirectory: 'C:\\Users\\sample' }),
    'C:\\Users\\sample\\AppData\\Local\\Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'darwin', homeDirectory: '/Users/sample' }),
    '/Users/sample/Library/Application Support/Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'linux', homeDirectory: '/home/sample', env: { XDG_CONFIG_HOME: '/home/sample/.config' } }),
    '/home/sample/.config/Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'linux', homeDirectory: '/home/sample' }),
    '/home/sample/.config/Ataraxia');
});

test('ignores relative platform data environment paths and uses absolute defaults', () => {
  assert.equal(resolveNodeUserDataRoot({ platform: 'win32', homeDirectory: 'C:\\Users\\sample',
    env: { LOCALAPPDATA: 'relative\\local' } }), 'C:\\Users\\sample\\AppData\\Local\\Ataraxia');
  assert.equal(resolveNodeUserDataRoot({ platform: 'linux', homeDirectory: '/home/sample',
    env: { XDG_CONFIG_HOME: 'relative/config' } }), '/home/sample/.config/Ataraxia');
});

test('user data root rejects unsupported platform and incomplete environment', () => {
  assert.throws(() => resolveNodeUserDataRoot({ platform: 'freebsd', homeDirectory: '/home/sample' }), { code: 'PLATFORM_UNSUPPORTED' });
  assert.throws(() => resolveNodeUserDataRoot({ platform: 'linux' }), /home directory/u);
});
