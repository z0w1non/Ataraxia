import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveElectronConfigPath, resolveElectronInstanceLockPath, resolveElectronConfiguredPath } from '../../src/electron/config-path.js';

test('配布版は利用者データの設定を既定とし、明示パスを優先する', () => {
  const options = { userDataRoot: 'C:\\Users\\sample\\Ataraxia', executablePath: 'D:\\Apps\\Ataraxia.exe',
    packaged: true, platform: 'win32', cwd: 'C:\\work' };
  assert.equal(resolveElectronConfigPath(options), 'C:\\Users\\sample\\Ataraxia\\config.json');
  assert.equal(resolveElectronConfigPath({ ...options, argv: ['--config', 'other.json'] }), 'C:\\work\\other.json');
});

test('uses the user-data config as the default and resolves the legacy ConfigPath argument', () => {
  const userDataRoot = 'C:\\Users\\sample\\AppData\\Local\\Ataraxia';
  assert.equal(resolveElectronConfigPath({ argv: ['Ataraxia.exe'], userDataRoot, platform: 'win32', cwd: 'C:\\app' }),
    path.win32.join(userDataRoot, 'config.json'));
  assert.equal(resolveElectronConfigPath({ argv: ['Ataraxia.exe', '-ConfigPath', '..\\settings\\team.json'],
    userDataRoot, platform: 'win32', cwd: 'C:\\app\\bin' }), 'C:\\app\\settings\\team.json');
});

test('accepts explicit config switches with either separated or equals values', () => {
  const options = { userDataRoot: '/home/sample/.local/share/Ataraxia', platform: 'linux', cwd: '/opt/ataraxia' };
  assert.equal(resolveElectronConfigPath({ ...options, argv: ['electron', '.', '--ataraxia-config', '../team/config.json'] }),
    '/opt/team/config.json');
  assert.equal(resolveElectronConfigPath({ ...options, argv: ['electron', '.', '--config=/srv/work/ataraxia.json'] }),
    '/srv/work/ataraxia.json');
});

test('rejects missing and ambiguous config path arguments', () => {
  const options = { userDataRoot: '/home/sample/Ataraxia', platform: 'linux', cwd: '/home/sample' };
  assert.throws(() => resolveElectronConfigPath({ ...options, argv: ['electron', '.', '--config'] }), /requires a path/u);
  assert.throws(() => resolveElectronConfigPath({ ...options, argv: ['electron', '.', '--config', 'a.json', '-ConfigPath', 'b.json'] }),
    /only one config path/u);
});

test('uses config path identity, case-insensitive on Windows and case-sensitive on POSIX', () => {
  const root = 'C:\\Users\\sample\\AppData\\Local\\Ataraxia';
  const upperWindows = resolveElectronInstanceLockPath({ configPath: 'C:\\Settings\\Team.json', userDataRoot: root, platform: 'win32' });
  const lowerWindows = resolveElectronInstanceLockPath({ configPath: 'c:\\settings\\team.JSON', userDataRoot: root, platform: 'win32' });
  assert.equal(upperWindows, lowerWindows);
  assert.notEqual(upperWindows, resolveElectronInstanceLockPath({ configPath: 'C:\\Settings\\Other.json', userDataRoot: root, platform: 'win32' }));
  const posixA = resolveElectronInstanceLockPath({ configPath: '/home/sample/Team.json', userDataRoot: '/home/sample/data', platform: 'linux' });
  const posixB = resolveElectronInstanceLockPath({ configPath: '/home/sample/team.json', userDataRoot: '/home/sample/data', platform: 'linux' });
  assert.notEqual(posixA, posixB);
});

test('resolves companion setting files relative to the selected config and rejects paths outside that root', () => {
  assert.equal(resolveElectronConfiguredPath('/srv/ataraxia/configs', 'runtime/model.json', 'fallback.json', 'linux'),
    '/srv/ataraxia/configs/runtime/model.json');
  assert.equal(resolveElectronConfiguredPath('/srv/ataraxia/configs', '', 'harness.json', 'linux'),
    '/srv/ataraxia/configs/harness.json');
  assert.equal(resolveElectronConfiguredPath('/srv/ataraxia/configs', '/etc/ataraxia/custom-harness.json', 'fallback.json', 'linux'),
    '/etc/ataraxia/custom-harness.json');
  assert.throws(() => resolveElectronConfiguredPath('/srv/ataraxia/configs', '../outside.json', 'fallback.json', 'linux'),
    /stay under its configuration directory/u);
});

test('rejects unsupported platforms for configuration and instance path resolution', () => {
  assert.throws(() => resolveElectronConfigPath({ argv: [], userDataRoot: '/data', cwd: '/app', platform: 'freebsd' }),
    /Unsupported platform/u);
  assert.throws(() => resolveElectronInstanceLockPath({ configPath: '/data/config.json', userDataRoot: '/data', platform: 'freebsd' }),
    /Unsupported platform/u);
  assert.throws(() => resolveElectronConfiguredPath('/data', 'settings.json', 'fallback.json', 'freebsd'),
    /Unsupported platform/u);
});

test('rejects a relative user-data root for the instance lock path', () => {
  assert.throws(() => resolveElectronInstanceLockPath({ configPath: '/data/config.json',
    userDataRoot: 'relative/user-data', platform: 'linux' }), /absolute config path and a user-data root/u);
});
