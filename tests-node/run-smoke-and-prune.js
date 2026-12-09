import { spawn } from 'node:child_process';
import { lstat, mkdir, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');

await mkdir(evidenceDirectory, { recursive: true });
const evidenceRootInfo = await lstat(evidenceDirectory);
if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) throw new TypeError('Evidence root must be a real directory.');
const allowedScripts = new Set([
  'run-command-runner-smoke.js', 'run-executor-process-smoke.js', 'run-mcp-stdio-smoke.js',
  'run-mcp-http-loopback-smoke.js', 'run-mcp-oauth-loopback-smoke.js', 'run-web-research-loopback-smoke.js',
  'run-audio-transcription-loopback-smoke.js', 'run-prompt-autocomplete-loopback-smoke.js',
  'run-electron-runtime-smoke.js', 'run-electron-gui-smoke.js',
  'run-packaged-electron-smoke.js',
  'run-koboldcpp-process-smoke.js', 'run-workspace-embedding-loopback-smoke.js',
]);
const scriptName = process.argv[2];
if (!allowedScripts.has(scriptName)) throw new TypeError('Smoke script is not in the explicit allowlist.');

function run(executable, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd: repositoryRoot, shell: false, windowsHide: true, stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code: code ?? 1, signal }));
  });
}

const result = await run(process.execPath, [path.join(repositoryRoot, 'tests-node', scriptName), ...process.argv.slice(3)]);
const pruneArgs = [path.join(repositoryRoot, 'tests-node', 'prune-evidence.js'), '--apply'];
const pruneResult = await run(process.execPath, pruneArgs);
if (pruneResult.code !== 0) process.stderr.write(`Evidence pruning failed with exit code ${pruneResult.code}.\n`);
if (process.env.ATARAXIA_KEEP_TEST_EVIDENCE !== '1') {
  try { await rmdir(evidenceDirectory); }
  catch (error) { if (error?.code !== 'ENOTEMPTY' && error?.code !== 'ENOENT') throw error; }
}
if (result.signal) process.stderr.write(`Smoke child terminated by signal ${result.signal}.\n`);
process.exitCode = result.code !== 0 ? result.code : pruneResult.code;
