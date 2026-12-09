import path from 'node:path';
import { appendFileSync, mkdirSync } from 'node:fs';

export function createDiagnosticLogger({
  logDirectory,
  now = () => new Date(),
  makeDirectory = mkdirSync,
  appendFile = appendFileSync,
}) {
  const logPath = path.join(logDirectory, 'ataraxia-startup.jsonl');

  function write(event, details = {}) {
    const record = { timestamp: now().toISOString(), event, ...details };
    makeDirectory(logDirectory, { recursive: true });
    appendFile(logPath, `${JSON.stringify(record)}\n`, { encoding: 'utf8' });
  }

  function writeError(event, error) {
    const rawStack = typeof error?.stack === 'string' ? error.stack : '';
    const frames = rawStack.split('\n').slice(1, 33).join('\n').slice(0, 12000);
    const rawCode = error?.code;
    write(event, {
      error: {
        name: typeof error?.name === 'string' ? error.name.slice(0, 80) : 'Error',
        ...(typeof rawCode === 'string' || typeof rawCode === 'number'
          ? { code: String(rawCode).slice(0, 64) }
          : {}),
        ...(frames ? { stack: frames } : {}),
      },
    });
  }

  return Object.freeze({ write, writeError, getLogPath: () => logPath });
}
