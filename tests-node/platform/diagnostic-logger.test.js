import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createDiagnosticLogger } from '../../src/platform/diagnostic-logger.js';

test('writes timestamped diagnostic records under the supplied log directory', () => {
  const calls = [];
  const logger = createDiagnosticLogger({
    logDirectory: '/profile/logs',
    now: () => new Date('2026-12-06T00:00:00.000Z'),
    makeDirectory: (...args) => calls.push(['mkdir', ...args]),
    appendFile: (...args) => calls.push(['append', ...args]),
  });

  logger.write('application-start', { processId: 42 });

  assert.equal(logger.getLogPath(), path.join('/profile', 'logs', 'ataraxia-startup.jsonl'));
  assert.deepEqual(calls[0], ['mkdir', '/profile/logs', { recursive: true }]);
  assert.equal(calls[1][0], 'append');
  assert.equal(calls[1][1], path.join('/profile', 'logs', 'ataraxia-startup.jsonl'));
  assert.deepEqual(JSON.parse(calls[1][2]), {
    timestamp: '2026-12-06T00:00:00.000Z',
    event: 'application-start',
    processId: 42,
  });
  assert.equal(calls[1][3].encoding, 'utf8');
});

test('records an error without requiring a dialog or exposing arbitrary values', () => {
  const calls = [];
  const logger = createDiagnosticLogger({
    logDirectory: '/profile/logs',
    now: () => new Date('2026-12-06T00:00:00.000Z'),
    makeDirectory() {},
    appendFile: (...args) => calls.push(args),
  });

  const error = new Error('sensitive user request text');
  error.code = 'E_TEST';
  logger.writeError('main-process-uncaught', error);

  const record = JSON.parse(calls[0][1]);
  assert.equal(record.event, 'main-process-uncaught');
  assert.equal(record.error.code, 'E_TEST');
  assert.equal(record.error.message, undefined);
  assert.equal(record.error.stack.includes('sensitive user request text'), false);
  assert.match(record.error.stack, /diagnostic-logger\.test\.js/);
  assert.equal(Object.hasOwn(record, 'dialog'), false);
});
