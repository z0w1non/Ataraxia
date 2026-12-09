import os from 'node:os';
import path from 'node:path';
import { collectDiagnosticBundle } from '../src/platform/diagnostic-bundle.js';

function defaultLogDirectory() {
  if (process.platform === 'win32') {
    const root = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(root, 'Ataraxia', 'logs');
  }
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Ataraxia', 'logs');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Ataraxia', 'logs');
}

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new TypeError(`${name} requires a value.`);
  return value;
}

try {
  const output = await collectDiagnosticBundle({
    logDirectory: option('--log-directory', defaultLogDirectory()),
    outputPath: option('--output', undefined),
    sinceDays: Number(option('--since-days', '14')),
  });
  process.stdout.write(`${output}\n`);
} catch (error) {
  process.stderr.write(`診断ログを回収できませんでした: ${error.message}\n`);
  process.exitCode = 1;
}
