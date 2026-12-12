import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureElectronWindowsSandboxAccess, grantWindowsAppContainerAccess } from '../../src/platform/electron-windows-sandbox-access.js';

test('Windows Electron install grants AppContainer read and execute access to its runtime directory', () => {
  const calls = [];
  const result = ensureElectronWindowsSandboxAccess({
    platform: 'win32',
    electronDistPath: 'C:/app/node_modules/electron/dist',
    run: (command, args) => { calls.push({ command, args }); return { status: 0, stdout: 'Successfully processed 1 files' }; },
  });

  assert.equal(result, true);
  assert.deepEqual(calls, [
    { command: 'icacls.exe', args: ['C:/app/node_modules/electron/dist', '/grant', '*S-1-15-2-1:(OI)(CI)(RX)'] },
    { command: 'icacls.exe', args: ['C:/app/node_modules/electron/dist', '/grant', '*S-1-15-2-2:(OI)(CI)(RX)'] },
  ]);
});

test('一時smoke appとuser-dataに指定したAppContainer ACLを個別設定する', () => {
  const calls = [];
  assert.equal(grantWindowsAppContainerAccess({ platform: 'win32', directory: 'C:/temp/smoke-app', rights: 'RX',
    run: (command, args) => { calls.push([command, args]); return { status: 0 }; } }), true);
  assert.equal(grantWindowsAppContainerAccess({ platform: 'win32', directory: 'C:/temp/smoke-app/user-data', rights: 'M',
    run: (command, args) => { calls.push([command, args]); return { status: 0 }; } }), true);
  assert.deepEqual(calls, [
    ['icacls.exe', ['C:/temp/smoke-app', '/grant', '*S-1-15-2-1:(OI)(CI)(RX)']],
    ['icacls.exe', ['C:/temp/smoke-app', '/grant', '*S-1-15-2-2:(OI)(CI)(RX)']],
    ['icacls.exe', ['C:/temp/smoke-app/user-data', '/grant', '*S-1-15-2-1:(OI)(CI)(M)']],
    ['icacls.exe', ['C:/temp/smoke-app/user-data', '/grant', '*S-1-15-2-2:(OI)(CI)(M)']],
  ]);
});

test('non-Windows installs do not invoke Windows ACL tools', () => {
  let invoked = false;
  assert.equal(ensureElectronWindowsSandboxAccess({ platform: 'linux', run: () => { invoked = true; } }), false);
  assert.equal(invoked, false);
});

test('Windows Electron install fails clearly when the ACL cannot be repaired', () => {
  assert.throws(() => ensureElectronWindowsSandboxAccess({
    platform: 'win32',
    electronDistPath: 'C:/app/node_modules/electron/dist',
    run: () => ({ status: 5, stdout: 'Access is denied.' }),
  }), /icacls\.exe failed for S-1-15-2-1 with exit code 5/u);
});
