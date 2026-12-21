import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const allowed = new Set(['run-native-picker-smoke.js', 'run-windows-hidden-console-smoke.js',
  'run-posix-terminal-smoke.js', 'run-koboldcpp-workflow-e2e.js', 'run-whisper-local-evaluation.js']);
const [script, ...args] = process.argv.slice(2);
if (!allowed.has(script)) throw new TypeError('統合検証スクリプトが許可されていません。');
const isolated = createTestUserDataEnvironment(root);
try {
  const result = spawnSync(process.execPath, [path.join(root, 'tests-node', script), ...args],
    { cwd: root, env: isolated.env, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  try { isolated.cleanup(); }
  catch (error) {
    process.exitCode = 1;
    process.stderr.write(`テスト領域を清掃できませんでした ${isolated.root}: ${error.message}\n`);
  }
}
