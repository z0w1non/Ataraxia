import test from 'node:test';
import assert from 'node:assert/strict';
import { requestElectronSingleInstanceLock } from '../../src/electron/single-instance-lock.js';

test('requests the Electron instance lock during ordinary startup', () => {
  const calls = [];
  let userDataPath = '/home/sample/ataraxia-data';
  const result = requestElectronSingleInstanceLock({ app: {
    getPath: () => userDataPath,
    setPath: (_name, value) => { userDataPath = value; calls.push(['setPath', value]); },
    requestSingleInstanceLock: () => { calls.push('lock'); return true; },
    quit: () => calls.push('quit'),
  }, configPath: '/home/sample/configs/team.json', platform: 'linux',
  createDirectory: (directory, options) => calls.push(['mkdir', directory, options]) });
  assert.equal(result.acquired, true);
  assert.equal(result.skipped, false);
  assert.match(result.lockUserDataRoot, /^\/home\/sample\/ataraxia-data\/\.instances\/[a-f0-9]{64}$/u);
  assert.equal(userDataPath, result.lockUserDataRoot);
  assert.deepEqual(calls.map((call) => Array.isArray(call) ? call[0] : call), ['mkdir', 'setPath', 'lock']);
});

test('quits the secondary process when Electron denies the instance lock', () => {
  const calls = [];
  const result = requestElectronSingleInstanceLock({ app: {
    getPath: () => '/home/sample/ataraxia-data',
    setPath: (_name, value) => calls.push(['setPath', value]),
    requestSingleInstanceLock: () => { calls.push('lock'); return false; },
    quit: () => calls.push('quit'),
  }, configPath: '/home/sample/configs/team.json', platform: 'linux', createDirectory: () => {} });
  assert.equal(result.acquired, false);
  assert.equal(result.skipped, false);
  assert.deepEqual(calls.map((call) => Array.isArray(call) ? call[0] : call), ['setPath', 'lock', 'quit']);
});

test('does not lock or quit when running a diagnostic-only command', () => {
  const result = requestElectronSingleInstanceLock({ diagnosticMode: true, app: {
    requestSingleInstanceLock: () => assert.fail('diagnostics do not acquire the GUI lock'),
    quit: () => assert.fail('diagnostics remain independently executable'),
  } });
  assert.deepEqual(result, { acquired: false, skipped: true });
});
