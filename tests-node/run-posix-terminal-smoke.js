import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createBackgroundProcessOptions } from '../src/platform/background-process-options.js';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { parsePosixProcessTerminal } from './test-infrastructure/posix-process-terminal.js';

if (!['linux', 'darwin'].includes(process.platform)) throw new Error('POSIX is required.');
const script = fileURLToPath(import.meta.url);
const mode = process.argv[2];
if (mode === '--child' || mode === '--grandchild') {
  const terminal = parsePosixProcessTerminal(execFileSync('/bin/ps', ['-o', 'tty=', '-p', String(process.pid)],
    { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }));
  const descendant = mode === '--child' ? JSON.parse(execFileSync(process.execPath, [script, '--grandchild'],
    { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] })) : null;
  console.log(JSON.stringify({ terminal, stdinTty: !!process.stdin.isTTY, descendant }));
} else {
  const start = createPlatformBackgroundSpawn({ platform: process.platform });
  const child = start(process.execPath, [script, '--child'], createBackgroundProcessOptions({
    platform: process.platform, stdio: ['ignore', 'pipe', 'pipe'],
  }));
  let stdout = '', stderr = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
  const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* 終了済み */ } }, 15000);
  let code;
  try {
    code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
  } finally { clearTimeout(timer); }
  assert.equal(code, 0, stderr);
  const result = JSON.parse(stdout);
  for (const probe of [result, result.descendant]) {
    assert.equal(probe.terminal, null, 'Background process has a controlling terminal.');
    assert.equal(probe.stdinTty, false);
  }
  console.log('POSIX background terminal smoke passed.');
}
