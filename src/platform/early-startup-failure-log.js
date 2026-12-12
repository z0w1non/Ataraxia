import { appendFileSync, mkdirSync } from 'node:fs';
import { createNodePathAdapter } from './node-path-adapter.js';

export function writeEarlyStartupFailure({ platform, localAppData, electronUserDataPath, userDataRoot, error,
  now = () => new Date(), makeDirectory = mkdirSync, appendFile = appendFileSync } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)
      || typeof now !== 'function' || typeof makeDirectory !== 'function' || typeof appendFile !== 'function') return null;
  const paths = createNodePathAdapter({ platform }).pathApi;
  const root = typeof userDataRoot === 'string' && paths.isAbsolute(userDataRoot)
    ? userDataRoot
    : platform === 'win32' && typeof localAppData === 'string' && paths.isAbsolute(localAppData)
      ? paths.join(localAppData, 'Ataraxia') : electronUserDataPath;
  if (typeof root !== 'string' || !paths.isAbsolute(root)) return null;
  const logDirectory = paths.join(root, 'logs');
  const logPath = paths.join(logDirectory, 'ataraxia-startup.jsonl');
  try {
    const rawStack = typeof error?.stack === 'string' ? error.stack : '';
    const frames = rawStack.split('\n').slice(1, 33).join('\n').slice(0, 12_000);
    const rawCode = error?.code;
    const record = {
      timestamp: now().toISOString(),
      event: 'application-bootstrap-failed',
      error: {
        name: typeof error?.name === 'string' ? error.name.slice(0, 80) : 'Error',
        ...(typeof rawCode === 'string' || typeof rawCode === 'number' ? { code: String(rawCode).slice(0, 64) } : {}),
        ...(frames ? { stack: frames } : {}),
      },
    };
    makeDirectory(logDirectory, { recursive: true });
    appendFile(logPath, `${JSON.stringify(record)}\n`, { encoding: 'utf8' });
    return logPath;
  } catch {
    return null;
  }
}
