import test from 'node:test';
import assert from 'node:assert/strict';
import { writeEarlyStartupFailure } from '../../src/platform/early-startup-failure-log.js';

test('writes bounded bootstrap failure details beneath the Windows local application data root', () => {
  const calls = [];
  const error = Object.assign(new Error('private input must not be logged'), { code: 'ERR_MODULE_NOT_FOUND' });
  const result = writeEarlyStartupFailure({ platform: 'win32', localAppData: 'C:\\Users\\Example\\AppData\\Local', error,
    now: () => new Date('2026-12-11T00:00:00.000Z'),
    makeDirectory: (...args) => calls.push(['mkdir', ...args]),
    appendFile: (...args) => calls.push(['append', ...args]),
  });
  assert.equal(result, 'C:\\Users\\Example\\AppData\\Local\\Ataraxia\\logs\\ataraxia-startup.jsonl');
  assert.deepEqual(calls.map(([kind]) => kind), ['mkdir', 'append']);
  const record = JSON.parse(calls[1][2].trim());
  assert.equal(record.event, 'application-bootstrap-failed');
  assert.equal(record.timestamp, '2026-12-11T00:00:00.000Z');
  assert.equal(record.error.code, 'ERR_MODULE_NOT_FOUND');
  assert.match(record.error.stack, /TestContext/u);
  assert.equal(Object.hasOwn(record.error, 'message'), false);
});

test('uses the platform user-data fallback outside Windows and returns null if logging fails', () => {
  const calls = [];
  const result = writeEarlyStartupFailure({ platform: 'linux', electronUserDataPath: '/home/example/.config/Ataraxia',
    userDataRoot: '', error: new TypeError('bootstrap failed'), now: () => new Date('2026-12-11T00:00:00.000Z'),
    makeDirectory: (...args) => calls.push(['mkdir', ...args]), appendFile: (...args) => calls.push(['append', ...args]) });
  assert.equal(result, '/home/example/.config/Ataraxia/logs/ataraxia-startup.jsonl');
  assert.equal(calls[1][1], result);
  assert.equal(writeEarlyStartupFailure({ platform: 'linux', electronUserDataPath: '/data', error: new Error('failure'),
    makeDirectory: () => { throw new Error('denied'); }, appendFile: () => {} }), null);
  assert.equal(writeEarlyStartupFailure({ platform: 'freebsd', electronUserDataPath: '/data', error: new Error('failure') }), null);
});
