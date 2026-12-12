import os from 'node:os';
import { collectDiagnosticBundle } from '../src/platform/diagnostic-bundle.js';
import { resolveDiagnosticLogDirectory } from '../src/platform/diagnostic-log-directory.js';

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new TypeError(`${name} requires a value.`);
  return value;
}

try {
  const output = await collectDiagnosticBundle({
    logDirectory: option('--log-directory', resolveDiagnosticLogDirectory({
      platform: process.platform, env: process.env, homeDirectory: os.homedir(),
    })),
    outputPath: option('--output', undefined),
    sinceDays: Number(option('--since-days', '14')),
  });
  process.stdout.write(`${output}\n`);
} catch (error) {
  process.stderr.write(`診断ログを回収できませんでした: ${error.message}\n`);
  process.exitCode = 1;
}
