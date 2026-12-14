import { appendFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createNodePathAdapter } from './node-path-adapter.js';

export function createDiagnosticLogger({
  logDirectory,
  fileName = 'ataraxia-startup.jsonl',
  pathApi = createNodePathAdapter().pathApi,
  now = () => new Date(),
  processId = process.pid,
  createId = randomUUID,
  makeDirectory = mkdirSync,
  appendFile = appendFileSync,
}) {
  if (fileName !== 'ataraxia-startup.jsonl') {
    throw Object.assign(new TypeError('Diagnostic events must use the unified JSONL filename.'), { code: 'DIAGNOSTIC_LOG_FILENAME_UNIFIED' });
  }
  if (!pathApi || typeof pathApi.join !== 'function') throw new TypeError('Diagnostic logger requires a Node path API.');
  const logPath = pathApi.join(logDirectory, fileName);
  const loggerInstanceId = createId();
  let eventSequence = 0;

  function write(event, details = {}) {
    const record = { ...details, timestamp: now().toISOString(), event,
      process_id: processId, logger_instance_id: loggerInstanceId, event_sequence: ++eventSequence };
    makeDirectory(logDirectory, { recursive: true });
    appendFile(logPath, `${JSON.stringify(record)}\n`, { encoding: 'utf8' });
  }

  function writeError(event, error, details = {}) {
    const rawStack = typeof error?.stack === 'string' ? error.stack : '';
    const frames = rawStack.split('\n').slice(1, 33).join('\n').slice(0, 12000);
    const rawCode = error?.code;
    const causes = [];
    const seenCauses = new Set();
    let cause = error?.cause;
    while (cause && typeof cause === 'object' && causes.length < 4 && !seenCauses.has(cause)) {
      seenCauses.add(cause);
      const causeCode = cause.code;
      causes.push({
        name: typeof cause.name === 'string' ? cause.name.slice(0, 80) : 'Error',
        ...(typeof causeCode === 'string' || typeof causeCode === 'number'
          ? { code: String(causeCode).slice(0, 64) }
          : {}),
      });
      cause = cause.cause;
    }
    write(event, { ...details,
      error: {
        name: typeof error?.name === 'string' ? error.name.slice(0, 80) : 'Error',
        ...(typeof rawCode === 'string' || typeof rawCode === 'number'
          ? { code: String(rawCode).slice(0, 64) }
          : {}),
        ...(causes.length ? { causes } : {}),
        ...(frames ? { stack: frames } : {}),
      },
    });
  }

  return Object.freeze({ write, writeError, getLogPath: () => logPath });
}
