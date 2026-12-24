import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { UNCONFIRMED_PROCESS_EXIT_CODE } from './owned-smoke-environment.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const allowed = new Set(['run-native-picker-smoke.js', 'run-windows-hidden-console-smoke.js',
  'run-posix-terminal-smoke.js', 'run-koboldcpp-workflow-e2e.js', 'run-whisper-local-evaluation.js']);
export function runIsolatedIntegration({ root = repositoryRoot, script, args = [],
  createEnvironment = createTestUserDataEnvironment, spawnProcess = spawnSync,
  reportCleanupError = (message) => process.stderr.write(message) } = {}) {
  if (!allowed.has(script)) throw new TypeError('統合検証スクリプトが許可されていません。');
  const isolated = createEnvironment(root);
  let status = 1, unconfirmed = false;
  try {
    let result;
    try {
      result = spawnProcess(process.execPath, [path.join(root, 'tests-node', script), ...args],
        { cwd: root, env: isolated.env, stdio: 'inherit' });
    } catch (error) {
      unconfirmed = true;
      reportCleanupError(`統合検証の起動結果を確認できませんでした ${error?.message ?? '原因不明'}\n`);
      return UNCONFIRMED_PROCESS_EXIT_CODE;
    }
    result ??= {};
    const launchFailedBeforeSpawn = result.error && !result.pid && ['ENOENT', 'EACCES', 'EPERM', 'EINVAL'].includes(result.error.code);
    unconfirmed = Boolean(result.signal || result.status === UNCONFIRMED_PROCESS_EXIT_CODE
      || (result.error && !launchFailedBeforeSpawn)
      || (!result.error && !Number.isInteger(result.status)));
    if (result.error && !unconfirmed) throw result.error;
    if (result.error) reportCleanupError(`統合検証の終了を確認できませんでした ${result.error.message}\n`);
    status = unconfirmed ? UNCONFIRMED_PROCESS_EXIT_CODE : result.status;
  } finally {
    if (unconfirmed) {
      reportCleanupError(`子プロセスの終了が未確認のためテスト領域を保持します ${isolated.root}\n`);
    } else try { isolated.cleanup(); }
    catch (error) {
      status = 1;
      reportCleanupError(`テスト領域を清掃できませんでした ${isolated.root}: ${error.message}\n`);
    }
  }
  return status;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const [script, ...args] = process.argv.slice(2);
  process.exitCode = runIsolatedIntegration({ script, args });
}
