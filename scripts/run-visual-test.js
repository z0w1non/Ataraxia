import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveGuiSandboxCommand } from '../tests-node/test-infrastructure/gui-sandbox.js';
import { buildWindowsSmokeSupport } from '../tests-node/support/windows-smoke-support.js';
import { parseWindowsSessionLockState, selectVisualTestExecution } from './visual-test-policy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [name, ...args] = process.argv.slice(2);
if (args.length) throw new Error('可視テストの追加引数は指定できません。');
const policy = JSON.parse(readFileSync(new URL('./visual-test-policy.json', import.meta.url), 'utf8'));
let lockState = 'unknown';
if (policy.enabled === true && process.platform === 'win32') {
  try {
    const probe = spawnSync(buildWindowsSmokeSupport(), ['session-lock-state'], {
      encoding: 'utf8', timeout: 15_000, windowsHide: true,
    });
    if (!probe.error && probe.status === 0) lockState = parseWindowsSessionLockState(probe.stdout);
  } catch { /* 照会できない場合は Sandbox を選ぶ。 */ }
}
const execution = selectVisualTestExecution(name, policy, lockState);
const command = resolveGuiSandboxCommand(name);
const childArgs = execution === 'sandbox' ? ['scripts/run-gui-sandbox.js', name] : command;
process.stdout.write(`可視テストの実行先 ${execution === 'sandbox' ? 'Windows Sandbox' : 'ホスト'}（ロック状態 ${lockState}）\n`);
const result = spawnSync(process.execPath, childArgs, { cwd: root, stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exitCode = Number.isInteger(result.status) ? result.status : 1;
