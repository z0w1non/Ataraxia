import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');

await mkdir(evidenceDirectory, { recursive: true });
const evidenceRootInfo = await lstat(evidenceDirectory);
if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) throw new TypeError('Evidence root must be a real directory.');

function run(executable, args) {
  return new Promise((resolve) => {
    const child = spawn(executable, args, { cwd: repositoryRoot, shell: false, windowsHide: true, stdio: 'inherit' });
    let settled = false;
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      process.stderr.write(`Could not start ${path.basename(executable)}: ${error.message}\n`);
      resolve(1);
    });
    child.once('close', (code, signal) => {
      if (settled) return;
      settled = true;
      if (signal) process.stderr.write(`Child process terminated by signal ${signal}.\n`);
      resolve(code ?? 1);
    });
  });
}

const startedAt = new Date();
const evidenceId = `${startedAt.toISOString().replaceAll(':', '-')}-${randomUUID()}`;
const evidencePath = path.join(evidenceDirectory, `node-test-${evidenceId}.txt`);
const outputLimit = 16 * 1024 * 1024;
const stdoutChunks = [];
const stderrChunks = [];
let capturedBytes = 0;
let outputTruncated = false;
let testExitCode = 1;
let testSignal = null;
let spawnErrorCode = null;

function capture(stream, chunks, destination) {
  stream.on('data', (chunk) => {
    destination.write(chunk);
    const remaining = outputLimit - capturedBytes;
    if (remaining > 0) {
      const captured = chunk.subarray(0, remaining);
      chunks.push(captured);
      capturedBytes += captured.length;
    }
    if (chunk.length > remaining) outputTruncated = true;
  });
}

try {
  const child = spawn(process.execPath, ['--test', 'tests-node/**/*.test.js'], {
    cwd: repositoryRoot, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  capture(child.stdout, stdoutChunks, process.stdout);
  capture(child.stderr, stderrChunks, process.stderr);
  await new Promise((resolve) => {
    let settled = false;
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      spawnErrorCode = typeof error?.code === 'string' ? error.code : 'SPAWN_FAILED';
      resolve();
    });
    child.once('close', (code, signal) => {
      if (settled) return;
      settled = true;
      testExitCode = code ?? 1;
      testSignal = signal;
      resolve();
    });
  });
} catch (error) {
  spawnErrorCode = typeof error?.code === 'string' ? error.code : 'SPAWN_FAILED';
  process.stderr.write(`Could not start Node.js test suite (${spawnErrorCode}).\n`);
}

const stdout = Buffer.concat(stdoutChunks);
const stderr = Buffer.concat(stderrChunks);
const metadata = Buffer.from(`\n# Ataraxia test evidence\n# started_at: ${startedAt.toISOString()}\n# node: ${process.version}\n# exit_code: ${testExitCode}\n# signal: ${testSignal ?? 'none'}\n# spawn_error: ${spawnErrorCode ?? 'none'}\n# output_truncated: ${outputTruncated}\n# stderr_bytes: ${stderr.length}\n`, 'utf8');
let evidenceExitCode = 0;
try {
  await writeFile(evidencePath, Buffer.concat([stdout, metadata, stderr]), { flag: 'wx' });
} catch (error) {
  evidenceExitCode = 1;
  process.stderr.write(`Could not persist Node.js test evidence (${typeof error?.code === 'string' ? error.code : 'WRITE_FAILED'}).\n`);
}
const pruneArgs = [path.join(repositoryRoot, 'tests-node', 'prune-evidence.js'), '--apply'];
const pruneExitCode = await run(process.execPath, pruneArgs);
if (pruneExitCode !== 0) process.stderr.write(`Evidence pruning failed with exit code ${pruneExitCode}.\n`);
if (process.env.ATARAXIA_KEEP_TEST_EVIDENCE !== '1') {
  try { await rmdir(evidenceDirectory); }
  catch (error) { if (error?.code !== 'ENOTEMPTY' && error?.code !== 'ENOENT') throw error; }
}
process.exitCode = testExitCode !== 0 ? testExitCode : evidenceExitCode !== 0 ? evidenceExitCode : pruneExitCode;
