import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveGuiSandboxCommand } from '../tests-node/test-infrastructure/gui-sandbox.js';
import { selectVisualTestExecution } from './visual-test-policy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [name, ...args] = process.argv.slice(2);
if (args.length) throw new Error('可視テストの追加引数は指定できません。');
const policy = JSON.parse(readFileSync(new URL('./visual-test-policy.json', import.meta.url), 'utf8'));
const execution = selectVisualTestExecution(name, policy);
const command = resolveGuiSandboxCommand(name);
const childArgs = execution === 'sandbox' ? ['scripts/run-gui-sandbox.js', name] : command;
process.stdout.write(`可視テストの実行先 ${execution === 'sandbox' ? 'Windows Sandbox' : 'ホスト'}\n`);
const result = spawnSync(process.execPath, childArgs, { cwd: root, stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exitCode = Number.isInteger(result.status) ? result.status : 1;
