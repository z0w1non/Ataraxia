import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createDiagnosticLogger } from '../../src/platform/diagnostic-logger.js';

test('writes timestamped diagnostic records under the supplied log directory', () => {
  const calls = [];
  const pathCalls = [];
  const pathApi = { join: (...parts) => { pathCalls.push(parts); return `injected:${parts.join('|')}`; } };
  const logger = createDiagnosticLogger({
    logDirectory: '/profile/logs',
    pathApi,
    now: () => new Date('2026-12-06T00:00:00.000Z'),
    makeDirectory: (...args) => calls.push(['mkdir', ...args]),
    appendFile: (...args) => calls.push(['append', ...args]),
  });

  logger.write('application-start', { processId: 42 });

  assert.equal(logger.getLogPath(), 'injected:/profile/logs|ataraxia-startup.jsonl');
  assert.deepEqual(pathCalls, [['/profile/logs', 'ataraxia-startup.jsonl']]);
  assert.deepEqual(calls[0], ['mkdir', '/profile/logs', { recursive: true }]);
  assert.equal(calls[1][0], 'append');
  assert.equal(calls[1][1], 'injected:/profile/logs|ataraxia-startup.jsonl');
  assert.deepEqual(JSON.parse(calls[1][2]), {
    timestamp: '2026-12-06T00:00:00.000Z',
    event: 'application-start',
    processId: 42,
  });
  assert.equal(calls[1][3].encoding, 'utf8');
});

test('supports a validated distinct JSONL filename for workflow diagnostics', () => {
  const calls = [];
  const logger = createDiagnosticLogger({ logDirectory: '/profile/logs', fileName: 'gui-workflow-debug.jsonl',
    makeDirectory() {}, appendFile: (...args) => calls.push(args) });
  logger.write('workflow-run-started', { workflow_run_id: 'run-a' });
  assert.equal(logger.getLogPath(), path.join('/profile', 'logs', 'gui-workflow-debug.jsonl'));
  assert.equal(calls[0][0], path.join('/profile', 'logs', 'gui-workflow-debug.jsonl'));
  assert.equal(JSON.parse(calls[0][1]).event, 'workflow-run-started');
  for (const fileName of ['', '.', '..', 'nested/workflow.jsonl', 'nested\\workflow.jsonl']) {
    assert.throws(() => createDiagnosticLogger({ logDirectory: '/profile/logs', fileName }), { code: 'DIAGNOSTIC_LOG_FILENAME_INVALID' });
  }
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

test('records bounded cause codes without recording cause messages', () => {
  const calls = [];
  const logger = createDiagnosticLogger({ logDirectory: '/profile/logs', makeDirectory() {},
    appendFile: (...args) => calls.push(args) });
  const cause = Object.assign(new Error('sensitive URL and request body'), { code: 'ECONNRESET' });
  const error = new TypeError('fetch failed', { cause });
  logger.writeError('request-failed', error);
  const record = JSON.parse(calls[0][1]);
  assert.deepEqual(record.error.causes, [{ name: 'Error', code: 'ECONNRESET' }]);
  assert.equal(JSON.stringify(record).includes('sensitive URL'), false);
});
